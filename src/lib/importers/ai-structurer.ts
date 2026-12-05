import { extractMarkdownSummary } from "@/lib/content-helpers";
import { getAiConfig } from "@/lib/ai";
import {
  computeContentHash,
  normalizeMathDelimiters,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "@/lib/markdown";
import { extractJsonArray, splitTextIntoChunks } from "@/lib/question-ai";
import { parseQuestionMarkdown } from "@/lib/questions";
import type { ImportTargetKind, StagedImportItem } from "./types";

/**
 * Uses the configured DeepSeek/OpenAI-compatible API to transform unstructured
 * STEM text (extracted from PDF, DOCX, or raw notes) into normalized Markdown items.
 * Automatically chunks long documents so large question banks aren't truncated.
 */
export async function structureUnstructuredTextWithAi(params: {
  filename: string;
  rawText: string;
  targetKind: ImportTargetKind;
  defaultSubject: string;
}): Promise<StagedImportItem[]> {
  const { apiKey, baseUrl, model } = getAiConfig();
  if (!apiKey) {
    throw new Error("未配置 AI_API_KEY，无法对非结构化 PDF/DOCX/TXT 执行 AI 清洗。");
  }

  const chunks = splitTextIntoChunks(params.rawText, 9500);
  const isQuestion = params.targetKind === "question";

  const systemPrompt = isQuestion
    ? [
        "你是理工科题库结构化清洗助手。请把用户提供的原始试卷/题目文本拆分并清洗为标准 JSON 数组。",
        "每个元素必须包含字段：title (简短标题), questionType (single_choice|multiple_choice|true_false|fill_blank|calculation|proof|algorithm|composite), subject, difficulty (easy|medium|hard), tags (字符串数组), stemMd (题干，数学公式用 $...$ 与 $$...$$), options (可选 [{key, text}]), answer (可选), solutionsMd (解析与推导), rubric (主观题可选 [{step, score}]), pitfallsMd (易错点)。",
        "只输出合法 JSON 数组，不要包裹额外解释文字。JSON 字符串内的 LaTeX 反斜杠务必双写（\\\\）。",
      ].join("\n")
    : [
        "你是理工科知识库整理助手。请把用户提供的原始讲义/笔记文本整理为结构化 Markdown 笔记数组（JSON 格式）。",
        "每个元素必须包含字段：title, subject, chapter, difficulty (easy|medium|hard), tags (字符串数组), contentMd (规范 Markdown，数学公式使用 $...$ 与 $$...$$，流程图可使用 ```mermaid)。",
        "只输出合法 JSON 数组，不要包裹额外解释文字。",
      ].join("\n");

  const parsedArr: Array<Record<string, unknown>> = [];

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const chunkText = chunks[chunkIdx];
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `默认学科：${params.defaultSubject}\n文件名：${params.filename}${chunks.length > 1 ? `（第 ${chunkIdx + 1}/${chunks.length} 段）` : ""}\n\n原始内容：\n${chunkText}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`AI 结构化清洗失败 (${response.status}): ${errText}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content?.trim() || "";
    if (!content) continue;
    const chunkItems = extractJsonArray(content) as Array<Record<string, unknown>>;
    for (const item of chunkItems) {
      if (item && typeof item === "object") {
        parsedArr.push(item);
      }
    }
  }

  if (parsedArr.length === 0) {
    throw new Error("AI 未能从文本中提取出有效条目");
  }

  return parsedArr.map((item, idx) => {
    const tags = Array.isArray(item.tags)
      ? item.tags.map((t) => String(t).trim()).filter(Boolean)
      : [];
    const difficulty =
      item.difficulty === "easy" || item.difficulty === "hard" ? item.difficulty : "medium";
    const subject = String(item.subject ?? params.defaultSubject).trim() || params.defaultSubject;

    if (isQuestion) {
      const stemMd = normalizeMathDelimiters(String(item.stemMd ?? "").trim());
      const title = String(item.title ?? "").trim() || extractMarkdownSummary(stemMd, 36);
      const solutionsMd = normalizeMathDelimiters(String(item.solutionsMd ?? "").trim());
      const pitfallsMd = normalizeMathDelimiters(String(item.pitfallsMd ?? "").trim());
      const qType = String(item.questionType ?? "calculation");

      const bodyParts = [stemMd];
      if (solutionsMd) bodyParts.push(`<!-- solution: 参考解析 -->\n\n${solutionsMd}`);
      if (pitfallsMd) bodyParts.push(`<!-- pitfalls -->\n\n${pitfallsMd}`);

      const meta: Record<string, unknown> = {
        title,
        type: qType,
        subject,
        source: `${params.filename} (AI清洗)`,
        difficulty,
        tags,
      };
      if (Array.isArray(item.options)) meta.options = item.options;
      if (Array.isArray(item.rubric)) meta.rubric = item.rubric;
      if (item.answer !== undefined && item.answer !== null) meta.answer = item.answer;

      const rawMd = serializeMarkdownDocument(
        meta as Parameters<typeof serializeMarkdownDocument>[0],
        bodyParts.join("\n\n"),
      );
      const parsedQ = parseQuestionMarkdown(rawMd);

      return {
        uid: `aiq-${Date.now().toString(36)}-${idx}`,
        targetKind: "question",
        sourceFile: params.filename,
        title,
        subject: parsedQ.subject,
        stage: "强化",
        chapter: "",
        difficulty: parsedQ.difficulty,
        tags: parsedQ.tags,
        questionType: parsedQ.questionType,
        rawMd,
        contentHash: computeContentHash(rawMd),
      };
    }

    const title = String(item.title ?? `${params.filename}-${idx + 1}`).trim();
    const contentMd = String(item.contentMd ?? "").trim();
    const chapter = String(item.chapter ?? "").trim();
    const rawMd = serializeMarkdownDocument(
      {
        title,
        type: "note",
        subject,
        stage: "强化",
        chapter,
        difficulty,
        tags,
      },
      contentMd,
    );
    const parsedDoc = parseMarkdownDocument(rawMd);

    return {
      uid: `ain-${Date.now().toString(36)}-${idx}`,
      targetKind: "article",
      sourceFile: params.filename,
      title: parsedDoc.metadata.title,
      subject,
      stage: "强化",
      chapter,
      difficulty,
      tags,
      rawMd,
      contentHash: computeContentHash(rawMd),
    };
  });
}
