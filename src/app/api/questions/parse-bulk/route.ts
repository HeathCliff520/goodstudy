import { NextRequest, NextResponse } from "next/server";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { structureUnstructuredTextWithAi } from "@/lib/importers/ai-structurer";
import {
  type AiQuestionDraft,
  annotateDraftDuplicates,
  normalizeRawAiQuestionItems,
} from "@/lib/question-ai";
import {
  buildQuestionMarkdown,
  hasUnbalancedMath,
  parseQuestionMarkdown,
  splitBulkMarkdownChunks,
} from "@/lib/questions";

function tryParseJsonArrayOrLines(rawText: string): Array<Record<string, unknown>> | null {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("[")) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) {
        return arr.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
      }
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith("{")) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 0 && lines.every((l) => l.startsWith("{"))) {
      try {
        return lines.map((l) => JSON.parse(l) as Record<string, unknown>);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const body = (await request.json()) as {
      rawText?: string;
      defaultSubject?: string;
      defaultSource?: string;
      useAi?: boolean;
    };

    const rawText = (body.rawText ?? "").trim();
    if (!rawText) {
      return NextResponse.json({ error: "请粘贴或导入题目文本内容" }, { status: 400 });
    }

    const defaultSubject = body.defaultSubject?.trim() || "高等数学";
    const defaultSource = body.defaultSource?.trim() || "批量文本导入";
    const useAi = Boolean(body.useAi);

    let drafts: AiQuestionDraft[] = [];

    // 1. JSON / JSONL deterministic fast path
    const jsonItems = tryParseJsonArrayOrLines(rawText);
    if (jsonItems && jsonItems.length > 0) {
      const normalized = jsonItems.map((rec) => ({
        questionType: rec.questionType ?? rec.type ?? "single_choice",
        subject: rec.subject ?? defaultSubject,
        source: rec.source ?? defaultSource,
        difficulty: rec.difficulty ?? "medium",
        tags: Array.isArray(rec.tags)
          ? rec.tags
          : typeof rec.tags === "string"
            ? rec.tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean)
            : [],
        stemMd: rec.stemMd ?? rec.stem ?? rec.question ?? "",
        options: rec.optionsJson ?? rec.options ?? rec.choices ?? null,
        answer: rec.answerJson ?? rec.answer ?? null,
        solutionsMd: rec.solutionsMd ?? rec.solution ?? rec.explanation ?? "",
        rubric: rec.rubricJson ?? rec.rubric ?? null,
        pitfallsMd: rec.pitfallsMd ?? rec.pitfalls ?? "",
        knowledgePoint: rec.relatedPoint ?? rec.knowledgePoint ?? "",
      }));
      drafts = normalizeRawAiQuestionItems(normalized, {
        subject: defaultSubject,
        source: defaultSource,
      });
    } else if (useAi) {
      // 2. AI chunked structuring for messy/unstructured raw exam dumps
      const staged = await structureUnstructuredTextWithAi({
        filename: defaultSource,
        rawText,
        targetKind: "question",
        defaultSubject,
      });

      drafts = staged.map((item, idx) => {
        const parsed = parseQuestionMarkdown(item.rawMd);
        const warnings: string[] = [];
        if (hasUnbalancedMath(parsed.stemMd) || hasUnbalancedMath(parsed.solutionsMd)) {
          warnings.push("检测到 LaTeX 定界符 $ 可能未闭合，请检查公式渲染");
        }
        return {
          uid: `parse-${Date.now().toString(36)}-${idx}`,
          questionType: parsed.questionType,
          subject: parsed.subject || defaultSubject,
          difficulty: parsed.difficulty,
          source: parsed.source || defaultSource,
          tags: parsed.tags,
          relatedPoint: parsed.relatedPoint,
          knowledgePoint: parsed.relatedPoint || extractMarkdownSummary(parsed.stemMd, 20),
          stemMd: parsed.stemMd,
          optionsJson: parsed.optionsJson,
          answerJson: parsed.answerJson,
          solutionsMd: parsed.solutionsMd,
          rubricJson: parsed.rubricJson,
          pitfallsMd: parsed.pitfallsMd,
          rawMd: item.rawMd,
          contentHash: item.contentHash,
          warnings,
          isDuplicate: false,
        };
      });
    } else {
      // 3. Deterministic Markdown multi-chunk splitting (=== / ---next--- / multiple frontmatters)
      const chunks = splitBulkMarkdownChunks(rawText);
      drafts = chunks
        .map((chunk, idx) => {
          const parsed = parseQuestionMarkdown(chunk);
          if (!parsed.stemMd.trim()) return null;
          const rawMd = buildQuestionMarkdown({
            ...parsed,
            subject: parsed.subject || defaultSubject,
            source: parsed.source || defaultSource,
          });
          const warnings: string[] = [];
          if (hasUnbalancedMath(parsed.stemMd) || hasUnbalancedMath(parsed.solutionsMd)) {
            warnings.push("检测到 LaTeX 定界符 $ 可能未闭合，请检查公式渲染");
          }
          return {
            uid: `md-${Date.now().toString(36)}-${idx}`,
            questionType: parsed.questionType,
            subject: parsed.subject || defaultSubject,
            difficulty: parsed.difficulty,
            source: parsed.source || defaultSource,
            tags: parsed.tags,
            relatedPoint: parsed.relatedPoint,
            knowledgePoint: parsed.relatedPoint,
            stemMd: parsed.stemMd,
            optionsJson: parsed.optionsJson,
            answerJson: parsed.answerJson,
            solutionsMd: parsed.solutionsMd,
            rubricJson: parsed.rubricJson,
            pitfallsMd: parsed.pitfallsMd,
            rawMd,
            contentHash: "",
            warnings,
            isDuplicate: false,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const { computeContentHash } = await import("@/lib/markdown");
      for (const d of drafts) {
        d.contentHash = computeContentHash(d.rawMd);
      }
    }

    if (drafts.length === 0) {
      return NextResponse.json(
        { error: "未拆出有效题目。如果是杂乱纯文本试卷，建议勾选「AI 智能拆题清洗」。" },
        { status: 400 },
      );
    }

    await annotateDraftDuplicates(drafts);

    return NextResponse.json({
      drafts,
      totalCount: drafts.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "批量解析失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
