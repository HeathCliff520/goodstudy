import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { questions } from "@/db/schema";
import { getAiConfig } from "@/lib/ai";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  type AiQuestionDraft,
  annotateDraftDuplicates,
  buildQuestionGenerationSystemPrompt,
  extractJsonArray,
  normalizeRawAiQuestionItems,
  verifyDraftsWithReasoner,
} from "@/lib/question-ai";
import { QUESTION_TYPES, type QuestionType } from "@/lib/questions";

const VALID_TYPES = new Set<string>(QUESTION_TYPES.map((t) => t.value));

export async function POST(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const { apiKey, baseUrl, model: defaultModel } = getAiConfig();
    if (!apiKey) {
      return NextResponse.json(
        { error: "服务端未配置 AI_API_KEY，请在 .env 中配置后重启服务。" },
        { status: 500 },
      );
    }

    const body = (await request.json()) as {
      subject?: string;
      topicPrompt?: string;
      source?: string;
      count?: number;
      difficulty?: "easy" | "medium" | "hard" | "mixed";
      questionTypes?: QuestionType[];
      useReasoner?: boolean;
      verifyWithReasoner?: boolean;
    };

    const topicPrompt = (body.topicPrompt || "").trim();
    if (!topicPrompt) {
      return NextResponse.json({ error: "请输入命题主题、考纲知识点或参考素材" }, { status: 400 });
    }

    const subject = (body.subject || "高等数学").trim() || "高等数学";
    const source = (body.source || "").trim() || `AI 批量命题 · ${subject}`;
    const totalCount = Math.min(Math.max(1, Math.floor(Number(body.count ?? 6))), 20);
    const difficulty = body.difficulty ?? "medium";
    const requestedTypes = Array.isArray(body.questionTypes)
      ? body.questionTypes.filter((t): t is QuestionType => VALID_TYPES.has(t))
      : [];
    const allowedTypes: QuestionType[] =
      requestedTypes.length > 0
        ? requestedTypes
        : ["single_choice", "fill_blank", "calculation"];

    const db = getDb();
    const existingSamples = await db
      .select({
        questionType: questions.questionType,
        stemMd: questions.stemMd,
      })
      .from(questions)
      .where(eq(questions.subject, subject))
      .orderBy(desc(questions.updatedAt))
      .limit(15);

    const dedupLines =
      existingSamples.length > 0
        ? [
            `该学科现有部分题目（请避免与这些题目雷同）：`,
            ...existingSamples.map(
              (s, i) => `${i + 1}. [${s.questionType}] ${extractMarkdownSummary(s.stemMd, 70)}`,
            ),
          ].join("\n")
        : "";

    const systemPrompt = buildQuestionGenerationSystemPrompt(allowedTypes);
    const chosenModel = body.useReasoner ? "deepseek-reasoner" : defaultModel;

    // Split large requests into reliable sub-batches of at most 5 questions
    const batchSizes: number[] = [];
    let remain = totalCount;
    while (remain > 0) {
      const n = Math.min(5, remain);
      batchSizes.push(n);
      remain -= n;
    }

    const allDrafts: AiQuestionDraft[] = [];

    for (let bIdx = 0; bIdx < batchSizes.length; bIdx++) {
      const batchCount = batchSizes[bIdx];
      const alreadyGeneratedStems =
        allDrafts.length > 0
          ? `本轮前几批已生成以下题目，请勿重复：\n${allDrafts
              .map((d, i) => `${i + 1}. ${extractMarkdownSummary(d.stemMd, 65)}`)
              .join("\n")}`
          : "";

      const userPrompt = [
        `学科：${subject}`,
        `命题数量：本批次严格生成 ${batchCount} 道互不重复的高质量题目（第 ${bIdx + 1}/${batchSizes.length} 批）`,
        `允许题型：${allowedTypes.join("、")}`,
        `难度要求：${
          difficulty === "mixed"
            ? "阶梯分布（兼顾基础、中等强化与少量压轴拔高）"
            : difficulty
        }`,
        "",
        `命题考纲 / 专题 / 素材要求：\n${topicPrompt.slice(0, 6000)}`,
        dedupLines ? `\n${dedupLines}` : "",
        alreadyGeneratedStems ? `\n${alreadyGeneratedStems}` : "",
      ]
        .filter(Boolean)
        .join("\n");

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
        throw new Error(`AI 批量命题失败 (${upstream.status}): ${errText || upstream.statusText}`);
      }

      const aiJson = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = aiJson.choices?.[0]?.message?.content?.trim() || "";
      if (!rawContent) continue;

      const rawItems = extractJsonArray(rawContent);
      const batchDrafts = normalizeRawAiQuestionItems(rawItems, {
        subject,
        source,
        difficulty: difficulty === "mixed" ? "medium" : difficulty,
        allowedTypes,
      });
      allDrafts.push(...batchDrafts);
    }

    if (allDrafts.length === 0) {
      return NextResponse.json({ error: "AI 未能生成有效题目，请重试" }, { status: 502 });
    }

    await annotateDraftDuplicates(allDrafts);

    if (body.verifyWithReasoner) {
      await verifyDraftsWithReasoner(allDrafts);
    }

    return NextResponse.json({
      drafts: allDrafts,
      modelUsed: chosenModel,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI 批量造题失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
