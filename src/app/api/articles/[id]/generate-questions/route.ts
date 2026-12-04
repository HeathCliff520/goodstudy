import { and, desc, eq, inArray, sql } from "drizzle-orm";
import matter from "gray-matter";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  articles,
  courses,
  type QuestionOption,
  questions,
  type RubricStep,
  studyRecords,
} from "@/db/schema";
import { getAiConfig } from "@/lib/ai";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { computeContentHash, normalizeMathDelimiters } from "@/lib/markdown";
import { isObjectiveQuestion, QUESTION_TYPES, type QuestionType } from "@/lib/questions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export type GenerationStagePreset =
  | "round1_concept"
  | "round2_trap"
  | "round3_hard"
  | "mistake_variant"
  | "custom";

export interface GeneratedQuestionDraft {
  uid: string;
  questionType: QuestionType;
  subject: string;
  difficulty: "easy" | "medium" | "hard";
  source: string;
  tags: string[];
  relatedPoint: string;
  knowledgePoint: string;
  stemMd: string;
  optionsJson: QuestionOption[] | null;
  answerJson: unknown;
  solutionsMd: string;
  rubricJson: RubricStep[] | null;
  pitfallsMd: string;
  rawMd: string;
  contentHash: string;
  warnings: string[];
  isDuplicate: boolean;
}

const VALID_TYPES = new Set<string>(QUESTION_TYPES.map((t) => t.value));

const PRESET_CONFIG: Record<
  Exclude<GenerationStagePreset, "custom">,
  {
    label: string;
    defaultCount: number;
    defaultDifficulty: "easy" | "medium" | "hard";
    allowedTypes: QuestionType[];
    guidance: string;
  }
> = {
  round1_concept: {
    label: "一轮·概念检验",
    defaultCount: 2,
    defaultDifficulty: "easy",
    allowedTypes: ["single_choice", "true_false", "fill_blank"],
    guidance:
      "面向一轮基础复习：重点检验该知识点的核心定义、充要条件、基本定理与直接公式应用，避免偏难怪题，帮助快速确认概念是否真正理解。",
  },
  round2_trap: {
    label: "二轮·变形与坑点",
    defaultCount: 2,
    defaultDifficulty: "medium",
    allowedTypes: ["single_choice", "multiple_choice", "fill_blank", "calculation", "algorithm"],
    guidance:
      "面向二轮强化复习：重点考察该知识点的常见变形、隐含条件（如连续/可导/边界/阶数匹配/复杂度退化）与反例陷阱，题干具区分度。",
  },
  round3_hard: {
    label: "三轮·压轴综合/证明",
    defaultCount: 1,
    defaultDifficulty: "hard",
    allowedTypes: ["calculation", "proof", "algorithm", "composite"],
    guidance:
      "面向三轮清北冲刺：命制高水准主观计算、数学证明、算法设计或综合大题，须具备完整严谨的踩点评分清单（rubric）与一题多解/高阶思路提示。",
  },
  mistake_variant: {
    label: "错题变式巩固",
    defaultCount: 2,
    defaultDifficulty: "medium",
    allowedTypes: ["single_choice", "multiple_choice", "fill_blank", "calculation", "proof", "algorithm"],
    guidance:
      "面向错题巩固：紧密结合用户在该知识点下曾做错的题目与错因标签，构造“核心考点相同、条件或设问角度变换”的精准变式题，专治反复踩坑。",
  },
};

function extractJsonArray(rawText: string): unknown[] {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();

  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  const slice =
    firstBracket !== -1 && lastBracket > firstBracket
      ? cleaned.slice(firstBracket, lastBracket + 1)
      : cleaned;

  try {
    const parsed = JSON.parse(slice);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return (parsed as { items: unknown[] }).items;
    }
    throw new Error("返回结果不是 JSON 数组");
  } catch {
    // Recover from unescaped LaTeX backslashes inside JSON strings
    const repaired = slice.replace(/\\(?!["\\/bfnrtu])/g, "\\\\");
    const parsed = JSON.parse(repaired);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return (parsed as { items: unknown[] }).items;
    }
    throw new Error("AI 返回格式解析失败，请重试");
  }
}

function hasUnbalancedMath(text: string): boolean {
  const withoutCode = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, "");
  const withoutBlocks = withoutCode.replace(/\$\$[\s\S]*?\$\$/g, "");
  // Remaining $$ means unclosed display math
  if (withoutBlocks.includes("$$")) return true;
  const singles = withoutBlocks.match(/(?<!\\)\$/g);
  return Boolean(singles && singles.length % 2 !== 0);
}

function buildQuestionMarkdown(params: {
  questionType: QuestionType;
  subject: string;
  source: string;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  relatedArticleSlug: string;
  relatedPoint: string;
  optionsJson: QuestionOption[] | null;
  answerJson: unknown;
  rubricJson: RubricStep[] | null;
  stemMd: string;
  solutionsMd: string;
  pitfallsMd: string;
}): string {
  const meta: Record<string, unknown> = {
    type: params.questionType,
    subject: params.subject,
    source: params.source,
    difficulty: params.difficulty,
    tags: params.tags,
    related_notes: [params.relatedArticleSlug],
  };

  if (params.relatedPoint) {
    meta.related_point = params.relatedPoint;
  }
  if (params.optionsJson && params.optionsJson.length > 0) {
    meta.options = params.optionsJson;
  }
  if (params.answerJson !== null && params.answerJson !== undefined && params.answerJson !== "") {
    meta.answer = params.answerJson;
  }
  if (params.rubricJson && params.rubricJson.length > 0) {
    meta.rubric = params.rubricJson;
  }

  const bodyParts = [params.stemMd.trim()];
  if (params.solutionsMd.trim()) {
    const sol = params.solutionsMd.trim();
    if (/<!--\s*(?:solution|explanation)/i.test(sol)) {
      bodyParts.push(sol);
    } else {
      bodyParts.push(`<!-- solution: 参考解析 -->\n\n${sol}`);
    }
  }
  if (params.pitfallsMd.trim()) {
    bodyParts.push(`<!-- pitfalls -->\n\n${params.pitfallsMd.trim()}`);
  }

  return matter.stringify(bodyParts.join("\n\n"), meta).trim();
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "无效的笔记 ID" }, { status: 400 });
    }

    const { apiKey, baseUrl, model: defaultModel } = getAiConfig();
    if (!apiKey) {
      return NextResponse.json(
        { error: "服务端未配置 AI_API_KEY，请在 .env 中配置后重启服务。" },
        { status: 500 },
      );
    }

    const body = (await request.json()) as {
      pointTitle?: string;
      pointPath?: string;
      sectionMd?: string;
      selectedText?: string;
      stagePreset?: GenerationStagePreset;
      count?: number;
      difficulty?: "easy" | "medium" | "hard";
      questionTypes?: QuestionType[];
      customInstruction?: string;
      useReasoner?: boolean;
      verifyWithReasoner?: boolean;
    };

    const db = getDb();
    const [article] = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        courseId: articles.courseId,
        chapter: articles.chapter,
        title: articles.title,
        contentMd: articles.contentMd,
        frontmatter: articles.frontmatter,
        tags: articles.tags,
        difficulty: articles.difficulty,
        courseSubject: courses.subject,
        courseTitle: courses.title,
      })
      .from(articles)
      .leftJoin(courses, eq(articles.courseId, courses.id))
      .where(eq(articles.id, articleId))
      .limit(1);

    if (!article) {
      return NextResponse.json({ error: "笔记不存在" }, { status: 404 });
    }

    const subject =
      article.courseSubject ||
      (typeof article.frontmatter?.subject === "string" && article.frontmatter.subject.trim()
        ? article.frontmatter.subject.trim()
        : "高等数学");

    const pointTitle = (body.pointTitle || "").trim();
    const pointPath = (body.pointPath || pointTitle).trim();
    const selectedText = (body.selectedText || "").trim();
    const sectionMd = (body.sectionMd || "").trim();

    const preset: GenerationStagePreset = body.stagePreset ?? "round1_concept";
    const presetMeta = preset !== "custom" ? PRESET_CONFIG[preset] : null;

    const requestedCount = Number(body.count ?? presetMeta?.defaultCount ?? 2);
    const count = Math.min(Math.max(1, Math.floor(Number.isFinite(requestedCount) ? requestedCount : 2)), 5);

    const difficulty: "easy" | "medium" | "hard" =
      body.difficulty === "easy" || body.difficulty === "medium" || body.difficulty === "hard"
        ? body.difficulty
        : (presetMeta?.defaultDifficulty ?? "medium");

    const requestedTypes = Array.isArray(body.questionTypes)
      ? body.questionTypes.filter((t): t is QuestionType => VALID_TYPES.has(t))
      : [];
    const allowedTypes: QuestionType[] =
      requestedTypes.length > 0
        ? requestedTypes
        : (presetMeta?.allowedTypes ?? ["single_choice", "fill_blank", "calculation"]);

    // Fetch existing questions on this article (and prioritize those matching this point or mistakes)
    const existingRows = await db
      .select({
        id: questions.id,
        questionType: questions.questionType,
        difficulty: questions.difficulty,
        stemMd: questions.stemMd,
        relatedPoint: questions.relatedPoint,
        contentHash: questions.contentHash,
        wrongCount: studyRecords.wrongCount,
        mistakeReason: studyRecords.mistakeReason,
        isCorrect: studyRecords.isCorrect,
      })
      .from(questions)
      .leftJoin(
        studyRecords,
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questions.id)),
      )
      .where(sql`${article.slug} = any(${questions.relatedArticleSlugs})`)
      .orderBy(desc(questions.updatedAt))
      .limit(50);

    const existingOnPoint = pointTitle
      ? existingRows.filter(
          (r) =>
            r.relatedPoint.trim().toLowerCase() === pointTitle.toLowerCase() ||
            r.relatedPoint.trim().toLowerCase() === pointPath.toLowerCase(),
        )
      : existingRows;

    const existingForPrompt = (existingOnPoint.length > 0 ? existingOnPoint : existingRows).slice(0, 12);
    const mistakeRows = existingForPrompt.filter(
      (r) => (r.wrongCount ?? 0) > 0 || r.isCorrect === false,
    );

    const focusMaterial = selectedText
      ? `【用户划选的重点片段（本题组必须直接紧扣此片段命题）】：\n${selectedText.slice(0, 2500)}\n\n【所在小节完整背景】：\n${(sectionMd || article.contentMd).slice(0, 3500)}`
      : sectionMd
        ? `【目标知识点小节内容】：\n${sectionMd.slice(0, 4500)}`
        : `【笔记正文】：\n${article.contentMd.slice(0, 6000)}`;

    const dedupBlock =
      existingForPrompt.length > 0
        ? [
            `当前该知识点/笔记下已有 ${existingForPrompt.length} 道题目（请严格避免重复相同题干与考法，转向尚未考察的角度、逆向设问、反例陷阱或更高阶变形）：`,
            ...existingForPrompt.map(
              (q, i) =>
                `${i + 1}. [${q.questionType}/${q.difficulty}${q.wrongCount ? `/错${q.wrongCount}次` : ""}${q.mistakeReason ? `/${q.mistakeReason}` : ""}] ${extractMarkdownSummary(q.stemMd, 90)}`,
            ),
          ].join("\n")
        : "当前该知识点下暂无已有题目，请优先覆盖最核心的概念、定理条件或典型方法。";

    const mistakeBlock =
      mistakeRows.length > 0
        ? [
            "用户在此处出现过以下错题，请重点针对暴露出的薄弱环节与错因设计变式巩固：",
            ...mistakeRows.slice(0, 5).map(
              (m, i) =>
                `${i + 1}. 错因=${m.mistakeReason || "未知"}，错${m.wrongCount ?? 1}次：${extractMarkdownSummary(m.stemMd, 100)}`,
            ),
          ].join("\n")
        : "";

    const systemPrompt = [
      "你是 GoodStudy 理工科考研（面向冲击清北研究生的高水准数学、408 计算机及理工专业课）严格命题专家。",
      "请根据用户提供的笔记知识点或划选文本，精准命制指定数量与题型的高质量题目，并**只输出合法 JSON 数组**（不要任何开场白、总结或 Markdown 代码块以外的解释）。",
      "",
      "JSON 数组每个元素必须包含以下字段：",
      '- "questionType": 仅限 ' + allowedTypes.join(" | "),
      '- "difficulty": "easy" | "medium" | "hard"',
      '- "knowledgePoint": 简短具体的子考点名称（10~20字）',
      '- "tags": 字符串数组（2~4 个精准考点标签）',
      '- "stemMd": 题干 Markdown（所有数学公式统一使用 $...$ 与 $$...$$；JSON 字符串内所有反斜杠必须双写如 \\\\frac、\\\\sin、\\\\tan、\\\\beta、\\\\rightarrow）',
      '- "options": 客观选择题必填数组 [{"key":"A","text":"..."},{"key":"B","text":"..."},{"key":"C","text":"..."},{"key":"D","text":"..."}]；判断题为 [{"key":"T","text":"正确"},{"key":"F","text":"错误"}]；填空/主观题填 null',
      '- "answer": 单选填 "A"~"D"，判断填 "T"|"F"，多选填字符串数组如 ["A","C"]，填空填精准简短标准答案字符串，主观大题填 null',
      '- "solutionsMd": 严谨详细的参考解析 Markdown（可含多解法、复杂度分析或几何直观）',
      '- "rubric": 主观题（calculation/proof/algorithm/composite）必填评分步骤数组 [{"step":"关键得分步骤","score":4}, ...]；客观题填 null',
      '- "pitfallsMd": 1~2 条易错点、隐含条件或反例提醒（Markdown 列表）',
      "",
      "严谨性铁律：",
      "1. 数学计算与逻辑推导必须自行验算无误，严禁出现选项全错、多解冲突或 answer 与解析结论矛盾。",
      "2. 严格确保 JSON 合法可解析，所有 LaTeX 反斜杠务必双写（\\\\）。",
    ].join("\n");

    const userPrompt = [
      `学科：${subject}`,
      `所属笔记：${article.title}${article.chapter ? `（章节：${article.chapter}）` : ""}`,
      pointPath ? `目标知识点路径：${pointPath}` : "",
      `命题任务：生成 ${count} 道题`,
      `允许题型：${allowedTypes.join("、")}`,
      `目标难度：${difficulty}`,
      presetMeta ? `阶段策略：${presetMeta.label} — ${presetMeta.guidance}` : "",
      body.customInstruction?.trim() ? `用户补充要求：${body.customInstruction.trim()}` : "",
      "",
      focusMaterial,
      "",
      dedupBlock,
      mistakeBlock ? `\n${mistakeBlock}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const chosenModel =
      body.useReasoner || preset === "round3_hard" ? "deepseek-reasoner" : defaultModel;

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "");
      return NextResponse.json(
        { error: `AI 命题请求失败 (${upstream.status}): ${errText || upstream.statusText}` },
        { status: 502 },
      );
    }

    const aiJson = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = aiJson.choices?.[0]?.message?.content?.trim() || "";
    if (!rawContent) {
      return NextResponse.json({ error: "AI 返回内容为空，请重试" }, { status: 502 });
    }

    const rawItems = extractJsonArray(rawContent);
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "AI 未生成有效题目，请重试" }, { status: 502 });
    }

    const sourceLabel = selectedText
      ? `笔记选区命题 · ${article.title}${pointTitle ? ` / ${pointTitle}` : ""}`
      : pointTitle
        ? `笔记逐点命题 · ${article.title} / ${pointTitle}`
        : `笔记自动命题 · ${article.title}`;

    const drafts: GeneratedQuestionDraft[] = [];

    for (let idx = 0; idx < rawItems.length; idx++) {
      const rec = rawItems[idx] as Record<string, unknown>;
      if (!rec || typeof rec !== "object") continue;

      const rawType = typeof rec.questionType === "string" ? rec.questionType.trim() : allowedTypes[0];
      const questionType: QuestionType = VALID_TYPES.has(rawType)
        ? (rawType as QuestionType)
        : allowedTypes[0];

      const itemDifficulty: "easy" | "medium" | "hard" =
        rec.difficulty === "easy" || rec.difficulty === "hard" || rec.difficulty === "medium"
          ? rec.difficulty
          : difficulty;

      const stemMd = normalizeMathDelimiters(String(rec.stemMd ?? "").trim());
      if (!stemMd) continue;

      const solutionsMd = normalizeMathDelimiters(String(rec.solutionsMd ?? "").trim());
      const pitfallsMd = normalizeMathDelimiters(String(rec.pitfallsMd ?? "").trim());
      const knowledgePoint = String(rec.knowledgePoint ?? pointTitle ?? "").trim();

      const tagsSet = new Set<string>(
        Array.isArray(rec.tags)
          ? rec.tags.map((t) => String(t).trim()).filter(Boolean)
          : [],
      );
      if (pointTitle && pointTitle.length <= 24) {
        tagsSet.add(pointTitle);
      }
      const tags = Array.from(tagsSet).slice(0, 6);

      const optionsJson: QuestionOption[] | null = Array.isArray(rec.options)
        ? rec.options
            .map((opt) => {
              if (!opt || typeof opt !== "object") return null;
              const o = opt as Record<string, unknown>;
              const key = String(o.key ?? "").trim().toUpperCase();
              const text = normalizeMathDelimiters(String(o.text ?? "").trim());
              return key && text ? { key, text } : null;
            })
            .filter((x): x is QuestionOption => Boolean(x))
        : questionType === "true_false"
          ? [
              { key: "T", text: "正确" },
              { key: "F", text: "错误" },
            ]
          : null;

      const rubricJson: RubricStep[] | null = Array.isArray(rec.rubric)
        ? rec.rubric
            .map((item) => {
              if (!item || typeof item !== "object") return null;
              const r = item as Record<string, unknown>;
              const step = normalizeMathDelimiters(String(r.step ?? "").trim());
              const score = Number(r.score ?? 2) || 2;
              return step ? { step, score } : null;
            })
            .filter((x): x is RubricStep => Boolean(x))
        : null;

      const answerJson = rec.answer ?? null;

      // Deterministic quality checks
      const warnings: string[] = [];
      const objective = isObjectiveQuestion(questionType);

      if (questionType === "single_choice" || questionType === "true_false") {
        if (!optionsJson || optionsJson.length < 2) {
          warnings.push("缺少完整选项列表，建议补充后再入库");
        } else {
          const keys = new Set(optionsJson.map((o) => o.key.toUpperCase()));
          const ansStr = String(answerJson ?? "").trim().toUpperCase();
          if (!ansStr || !keys.has(ansStr)) {
            warnings.push(`标准答案 "${ansStr || "空"}" 不在选项 key 中，请核对`);
          }
        }
      } else if (questionType === "multiple_choice") {
        const keys = new Set((optionsJson ?? []).map((o) => o.key.toUpperCase()));
        const ansArr = Array.isArray(answerJson)
          ? answerJson.map((a) => String(a).trim().toUpperCase())
          : [];
        if (ansArr.length < 2 || ansArr.some((k) => !keys.has(k))) {
          warnings.push("多选题答案数量或选项 key 存在异常，请核对");
        }
      } else if (questionType === "fill_blank") {
        if (!answerJson || !String(answerJson).trim()) {
          warnings.push("填空题缺少标准答案，请补充");
        }
      } else if (!objective && (!rubricJson || rubricJson.length === 0)) {
        warnings.push("主观题未生成踩点评分清单（rubric），建议补充");
      }

      if (hasUnbalancedMath(stemMd) || hasUnbalancedMath(solutionsMd)) {
        warnings.push("检测到 LaTeX 定界符 $ 可能未闭合，请检查公式渲染");
      }

      const effectivePoint = pointTitle || knowledgePoint;
      const rawMd = buildQuestionMarkdown({
        questionType,
        subject,
        source: sourceLabel,
        difficulty: itemDifficulty,
        tags,
        relatedArticleSlug: article.slug,
        relatedPoint: effectivePoint,
        optionsJson,
        answerJson,
        rubricJson,
        stemMd,
        solutionsMd,
        pitfallsMd,
      });

      const contentHash = computeContentHash(rawMd);

      drafts.push({
        uid: `gen-${Date.now().toString(36)}-${idx}`,
        questionType,
        subject,
        difficulty: itemDifficulty,
        source: sourceLabel,
        tags,
        relatedPoint: effectivePoint,
        knowledgePoint,
        stemMd,
        optionsJson,
        answerJson,
        solutionsMd,
        rubricJson,
        pitfallsMd,
        rawMd,
        contentHash,
        warnings,
        isDuplicate: false,
      });
    }

    if (drafts.length === 0) {
      return NextResponse.json({ error: "未能提取出有效题目，请重试" }, { status: 502 });
    }

    // Check DB contentHash duplication
    const hashList = drafts.map((d) => d.contentHash);
    const existingHashes = await db
      .select({ contentHash: questions.contentHash })
      .from(questions)
      .where(inArray(questions.contentHash, hashList));
    const existingHashSet = new Set(existingHashes.map((h) => h.contentHash));

    for (const draft of drafts) {
      if (existingHashSet.has(draft.contentHash)) {
        draft.isDuplicate = true;
        draft.warnings.push("题库中已存在完全相同的题目");
      }
    }

    // Optional second-pass verification with DeepSeek-R1
    if (body.verifyWithReasoner && drafts.length > 0) {
      try {
        const auditRes = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "deepseek-reasoner",
            stream: false,
            messages: [
              {
                role: "system",
                content:
                  '你是严格的理工科审题专家。请逐题验算题目条件、数学推导、边界情况与标准答案是否完全一致。只输出 JSON 数组，每项格式：{"index":0,"ok":true,"issue":""}；若无问题 issue 为空字符串，若有计算错误/答案矛盾/条件缺失则 ok 为 false 并在 issue 中简明指出。',
              },
              {
                role: "user",
                content: JSON.stringify(
                  drafts.map((d, index) => ({
                    index,
                    questionType: d.questionType,
                    stemMd: d.stemMd,
                    options: d.optionsJson,
                    answer: d.answerJson,
                    solutionsMd: d.solutionsMd,
                  })),
                ),
              },
            ],
          }),
        });

        if (auditRes.ok) {
          const auditJson = (await auditRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const auditText = auditJson.choices?.[0]?.message?.content?.trim() || "";
          if (auditText) {
            const verdicts = extractJsonArray(auditText) as Array<{
              index?: number;
              ok?: boolean;
              issue?: string;
            }>;
            for (const v of verdicts) {
              const idx = Number(v.index);
              if (Number.isInteger(idx) && drafts[idx] && v.ok === false && v.issue?.trim()) {
                drafts[idx].warnings.push(`R1 验算提醒：${v.issue.trim()}`);
              }
            }
          }
        }
      } catch {
        // Verification pass is best-effort; do not block generated drafts
      }
    }

    return NextResponse.json({
      drafts,
      modelUsed: chosenModel,
      existingCountOnPoint: existingOnPoint.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动出题失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
