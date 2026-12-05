import { and, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { questions, studyRecords } from "@/db/schema";
import { getAiConfig } from "@/lib/ai";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  annotateDraftDuplicates,
  buildQuestionGenerationSystemPrompt,
  extractJsonArray,
  normalizeRawAiQuestionItems,
  verifyDraftsWithReasoner,
} from "@/lib/question-ai";
import {
  DERIVATION_TYPES,
  type DerivationType,
  getQuestionTypeLabel,
  QUESTION_TYPES,
  type QuestionType,
} from "@/lib/questions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const VALID_TYPES = new Set<string>(QUESTION_TYPES.map((t) => t.value));
const VALID_DERIVATIONS = new Set<string>(DERIVATION_TYPES.map((d) => d.value));

const DERIVATION_GUIDANCE: Record<string, string> = {
  variant:
    "构造【同核变式题】：保留原题核心定理/考察方法，更换函数构造、参数数值、边界方向或设问形式，彻底杜绝背题。",
  harder:
    "构造【压轴进阶题】：在原题基础上增加隐含前置条件、引入跨章节知识串联或提高推导深度，面向清北冲刺高区分度。",
  prerequisite:
    "构造【前置铺垫小题】：将原题中容易卡壳的核心定理条件、基本公式或关键中间结论拆解为更基础的小题，帮助循序渐进掌握。",
  reverse:
    "构造【逆向/反例辨析题】：从原题结论反推成立条件，或构造看似成立实则缺少某个条件的反例陷阱题，专治概念不清与边界遗漏。",
  multi_step:
    "构造【关联综合拓展题】：将原题的思路延展到相邻情景、多小问递进结构或替代方法应用，拓宽解题迁移能力。",
  custom: "按用户指定方向进行延伸命题。",
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    await ensureQuestionSchemaExtensions();
    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json({ error: "无效的题目 ID" }, { status: 400 });
    }

    const { apiKey, baseUrl, model: defaultModel } = getAiConfig();
    if (!apiKey) {
      return NextResponse.json(
        { error: "服务端未配置 AI_API_KEY，请在 .env 中配置后重启服务。" },
        { status: 500 },
      );
    }

    const body = (await request.json()) as {
      derivationType?: string;
      count?: number;
      difficulty?: "easy" | "medium" | "hard" | "auto";
      questionTypes?: QuestionType[];
      customInstruction?: string;
      useReasoner?: boolean;
      verifyWithReasoner?: boolean;
    };

    const db = getDb();
    const [[sourceQ], [record], existingChildren] = await Promise.all([
      db.select().from(questions).where(eq(questions.id, questionId)).limit(1),
      db
        .select()
        .from(studyRecords)
        .where(
          and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questionId)),
        )
        .limit(1),
      db
        .select({
          id: questions.id,
          questionType: questions.questionType,
          difficulty: questions.difficulty,
          derivationType: questions.derivationType,
          stemMd: questions.stemMd,
        })
        .from(questions)
        .where(eq(questions.parentQuestionId, questionId))
        .orderBy(desc(questions.updatedAt))
        .limit(20),
    ]);

    if (!sourceQ) {
      return NextResponse.json({ error: "原题不存在" }, { status: 404 });
    }

    const rawDeriv = body.derivationType?.trim() || "variant";
    const derivationType: DerivationType = VALID_DERIVATIONS.has(rawDeriv)
      ? (rawDeriv as DerivationType)
      : "variant";

    const requestedCount = Number(body.count ?? 3);
    const count = Math.min(Math.max(1, Math.floor(Number.isFinite(requestedCount) ? requestedCount : 3)), 8);

    const targetDifficulty: "easy" | "medium" | "hard" =
      body.difficulty === "easy" || body.difficulty === "medium" || body.difficulty === "hard"
        ? body.difficulty
        : derivationType === "harder"
          ? "hard"
          : derivationType === "prerequisite"
            ? "easy"
            : (sourceQ.difficulty as "easy" | "medium" | "hard") || "medium";

    const requestedTypes = Array.isArray(body.questionTypes)
      ? body.questionTypes.filter((t): t is QuestionType => VALID_TYPES.has(t))
      : [];
    const allowedTypes: QuestionType[] =
      requestedTypes.length > 0
        ? requestedTypes
        : derivationType === "prerequisite"
          ? ["single_choice", "true_false", "fill_blank"]
          : derivationType === "harder"
            ? ["calculation", "proof", "algorithm", "single_choice"]
            : ["single_choice", "fill_blank", "calculation"];

    const existingBlock =
      existingChildren.length > 0
        ? [
            `该母题下已衍生出 ${existingChildren.length} 道子题（请务必避开以下已衍生角度，提供全新切入点或变形）：`,
            ...existingChildren.map(
              (c, i) =>
                `${i + 1}. [${c.derivationType || "衍生"}/${c.questionType}/${c.difficulty}] ${extractMarkdownSummary(c.stemMd, 90)}`,
            ),
          ].join("\n")
        : "该母题尚未衍生过子题。";

    const userNoteBlock =
      record && (record.mistakeReason || record.notesMd)
        ? `用户做此母题时的复盘记录：错因=${record.mistakeReason || "无"}；个人批注=${record.notesMd || "无"}`
        : "";

    const systemPrompt = buildQuestionGenerationSystemPrompt(allowedTypes);

    const userPrompt = [
      `任务：以给定的【母题】为起点，向后延伸命制 ${count} 道高质量关联题目。`,
      `学科：${sourceQ.subject}`,
      `延伸模式：${derivationType} — ${DERIVATION_GUIDANCE[derivationType] || ""}`,
      `目标难度：${targetDifficulty}`,
      `允许题型：${allowedTypes.join("、")}`,
      body.customInstruction?.trim()
        ? `用户自定义延伸要求：${body.customInstruction.trim()}`
        : "",
      "",
      "--- 母题详情 ---",
      `题型：${getQuestionTypeLabel(sourceQ.questionType)} | 难度：${sourceQ.difficulty} | 标签：${sourceQ.tags.join("、") || "无"}`,
      `题干：\n${sourceQ.stemMd}`,
      sourceQ.optionsJson ? `选项：${JSON.stringify(sourceQ.optionsJson)}` : "",
      sourceQ.answerJson !== null && sourceQ.answerJson !== undefined
        ? `标准答案：${JSON.stringify(sourceQ.answerJson)}`
        : "",
      sourceQ.solutionsMd ? `参考解析：\n${sourceQ.solutionsMd}` : "",
      sourceQ.pitfallsMd ? `易错点：\n${sourceQ.pitfallsMd}` : "",
      userNoteBlock,
      "",
      existingBlock,
    ]
      .filter(Boolean)
      .join("\n");

    const chosenModel =
      body.useReasoner || derivationType === "harder" ? "deepseek-reasoner" : defaultModel;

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
        { error: `AI 衍生出题失败 (${upstream.status}): ${errText || upstream.statusText}` },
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
    const derivLabel =
      DERIVATION_TYPES.find((d) => d.value === derivationType)?.label ?? "延伸";

    const drafts = normalizeRawAiQuestionItems(rawItems, {
      subject: sourceQ.subject,
      source: `${derivLabel} · 源自 #${sourceQ.id}`,
      difficulty: targetDifficulty,
      allowedTypes,
      relatedArticleSlug: sourceQ.relatedArticleSlugs[0],
      relatedPoint: sourceQ.relatedPoint,
      parentQuestionId: sourceQ.id,
      derivationType,
      extraTags: sourceQ.tags.slice(0, 3),
    });

    if (drafts.length === 0) {
      return NextResponse.json({ error: "未能解析出有效的衍生题目，请重试" }, { status: 502 });
    }

    await annotateDraftDuplicates(drafts);

    if (body.verifyWithReasoner) {
      await verifyDraftsWithReasoner(drafts);
    }

    return NextResponse.json({
      drafts,
      modelUsed: chosenModel,
      existingChildrenCount: existingChildren.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "题目衍生失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
