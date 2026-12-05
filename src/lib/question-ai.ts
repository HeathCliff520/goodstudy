import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { type QuestionOption, questions, type RubricStep } from "@/db/schema";
import { getAiConfig } from "@/lib/ai";
import { computeContentHash, normalizeMathDelimiters } from "@/lib/markdown";
import {
  buildQuestionMarkdown,
  hasUnbalancedMath,
  isObjectiveQuestion,
  QUESTION_TYPES,
  type QuestionType,
} from "@/lib/questions";

const VALID_TYPES = new Set<string>(QUESTION_TYPES.map((t) => t.value));

export interface AiQuestionDraft {
  uid: string;
  questionType: QuestionType;
  subject: string;
  difficulty: "easy" | "medium" | "hard";
  source: string;
  tags: string[];
  relatedPoint: string;
  knowledgePoint: string;
  parentQuestionId?: number | null;
  derivationType?: string;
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

export function extractJsonArray(rawText: string): unknown[] {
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
    const repaired = slice.replace(/\\(?!["\\/bfnrtu])/g, "\\\\");
    const parsed = JSON.parse(repaired);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return (parsed as { items: unknown[] }).items;
    }
    throw new Error("AI 返回格式解析失败，请重试");
  }
}

export function splitTextIntoChunks(rawText: string, maxChars = 9500): string[] {
  const text = rawText.trim();
  if (text.length <= maxChars) return [text];

  const chunks: string[] = [];
  let offset = 0;

  while (offset < text.length) {
    if (offset + maxChars >= text.length) {
      chunks.push(text.slice(offset).trim());
      break;
    }

    const window = text.slice(offset, offset + maxChars);
    // Prefer splitting at double newline or numbered question start near the end of window
    const minCut = Math.floor(maxChars * 0.55);
    const numMatch = [...window.matchAll(/\n(?=\d+[.、)\s])/g)]
      .map((m) => m.index ?? -1)
      .filter((idx) => idx >= minCut)
      .pop();

    const paraIdx = window.lastIndexOf("\n\n");
    const lineIdx = window.lastIndexOf("\n");

    let cut = maxChars;
    if (numMatch && numMatch >= minCut) {
      cut = numMatch;
    } else if (paraIdx >= minCut) {
      cut = paraIdx;
    } else if (lineIdx >= minCut) {
      cut = lineIdx;
    }

    const part = text.slice(offset, offset + cut).trim();
    if (part) chunks.push(part);
    offset += cut;
  }

  return chunks;
}

export function normalizeRawAiQuestionItems(
  rawItems: unknown[],
  defaults: {
    subject: string;
    source: string;
    difficulty?: "easy" | "medium" | "hard";
    allowedTypes?: QuestionType[];
    relatedArticleSlug?: string;
    relatedPoint?: string;
    parentQuestionId?: number | null;
    derivationType?: string;
    extraTags?: string[];
  },
): AiQuestionDraft[] {
  const fallbackType = defaults.allowedTypes?.[0] ?? "single_choice";
  const fallbackDiff = defaults.difficulty ?? "medium";
  const drafts: AiQuestionDraft[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const rec = rawItems[idx] as Record<string, unknown>;
    if (!rec || typeof rec !== "object") continue;

    const rawType = typeof rec.questionType === "string" ? rec.questionType.trim() : fallbackType;
    const questionType: QuestionType = VALID_TYPES.has(rawType)
      ? (rawType as QuestionType)
      : fallbackType;

    const itemDifficulty: "easy" | "medium" | "hard" =
      rec.difficulty === "easy" || rec.difficulty === "hard" || rec.difficulty === "medium"
        ? rec.difficulty
        : fallbackDiff;

    const stemMd = normalizeMathDelimiters(String(rec.stemMd ?? "").trim());
    if (!stemMd) continue;

    const solutionsMd = normalizeMathDelimiters(String(rec.solutionsMd ?? "").trim());
    const pitfallsMd = normalizeMathDelimiters(String(rec.pitfallsMd ?? "").trim());
    const knowledgePoint = String(rec.knowledgePoint ?? defaults.relatedPoint ?? "").trim();
    const subject =
      typeof rec.subject === "string" && rec.subject.trim() ? rec.subject.trim() : defaults.subject;
    const source =
      typeof rec.source === "string" && rec.source.trim() ? rec.source.trim() : defaults.source;

    const tagsSet = new Set<string>(
      Array.isArray(rec.tags) ? rec.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    );
    for (const t of defaults.extraTags ?? []) {
      if (t && t.length <= 24) tagsSet.add(t);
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

    const effectivePoint = defaults.relatedPoint || knowledgePoint;
    const rawMd = buildQuestionMarkdown({
      parentQuestionId: defaults.parentQuestionId,
      derivationType: defaults.derivationType,
      questionType,
      subject,
      source,
      difficulty: itemDifficulty,
      tags,
      relatedArticleSlugs: defaults.relatedArticleSlug ? [defaults.relatedArticleSlug] : undefined,
      relatedPoint: effectivePoint,
      optionsJson,
      answerJson,
      rubricJson,
      stemMd,
      solutionsMd,
      pitfallsMd,
    });

    drafts.push({
      uid: `gen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${idx}`,
      questionType,
      subject,
      difficulty: itemDifficulty,
      source,
      tags,
      relatedPoint: effectivePoint,
      knowledgePoint,
      parentQuestionId: defaults.parentQuestionId ?? null,
      derivationType: defaults.derivationType ?? "",
      stemMd,
      optionsJson,
      answerJson,
      solutionsMd,
      rubricJson,
      pitfallsMd,
      rawMd,
      contentHash: computeContentHash(rawMd),
      warnings,
      isDuplicate: false,
    });
  }

  return drafts;
}

export async function annotateDraftDuplicates(drafts: AiQuestionDraft[]): Promise<void> {
  if (drafts.length === 0) return;
  const db = getDb();
  const hashes = drafts.map((d) => d.contentHash);
  const existing = await db
    .select({ contentHash: questions.contentHash })
    .from(questions)
    .where(inArray(questions.contentHash, hashes));
  const existingSet = new Set(existing.map((e) => e.contentHash));

  for (const draft of drafts) {
    if (existingSet.has(draft.contentHash)) {
      draft.isDuplicate = true;
      if (!draft.warnings.includes("题库中已存在完全相同的题目")) {
        draft.warnings.push("题库中已存在完全相同的题目");
      }
    }
  }
}

export async function verifyDraftsWithReasoner(drafts: AiQuestionDraft[]): Promise<void> {
  if (drafts.length === 0) return;
  const { apiKey, baseUrl } = getAiConfig();
  if (!apiKey) return;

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

    if (!auditRes.ok) return;
    const auditJson = (await auditRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const auditText = auditJson.choices?.[0]?.message?.content?.trim() || "";
    if (!auditText) return;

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
  } catch {
    // Verification pass is best-effort; do not block generated drafts
  }
}

export function buildQuestionGenerationSystemPrompt(allowedTypes: QuestionType[]): string {
  return [
    "你是 GoodStudy 理工科考研（面向冲击清北研究生的高水准数学、408 计算机及理工专业课）严格命题专家。",
    "请精准命制指定数量与题型的高质量题目，并**只输出合法 JSON 数组**（不要任何开场白、总结或 Markdown 代码块以外的解释）。",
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
}
