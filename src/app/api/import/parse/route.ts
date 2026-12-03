import { inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, questions } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  convertLatexToMarkdown,
  convertTabularToStaged,
  extractDocumentRawText,
  extractTabularPreview,
  guessTabularMapping,
  parseJsonToStaged,
  parseMarkdownFileToStaged,
  parseZipToStaged,
} from "@/lib/importers/adapters";
import { structureUnstructuredTextWithAi } from "@/lib/importers/ai-structurer";
import type {
  ImportTargetKind,
  StagedImportItem,
  TabularColumnMapping,
} from "@/lib/importers/types";
import { computeContentHash, parseMarkdownDocument, serializeMarkdownDocument } from "@/lib/markdown";
import {
  normalizeFullMarkdownDocument,
  normalizeMarkdownBody,
  normalizeSubjectAlias,
} from "@/lib/markdown-normalizer";

async function annotateDuplicates(items: StagedImportItem[]): Promise<StagedImportItem[]> {
  if (items.length === 0) return items;

  const db = getDb();
  const articleTitles = items.filter((i) => i.targetKind === "article").map((i) => i.title);
  const articleHashes = items.filter((i) => i.targetKind === "article").map((i) => i.contentHash);
  const questionHashes = items.filter((i) => i.targetKind === "question").map((i) => i.contentHash);

  const existingArticles =
    articleTitles.length > 0 || articleHashes.length > 0
      ? await db
          .select({ id: articles.id, title: articles.title, contentHash: articles.contentHash })
          .from(articles)
          .where(
            articleHashes.length > 0
              ? inArray(articles.contentHash, articleHashes)
              : inArray(articles.title, articleTitles),
          )
      : [];

  const existingTitleArticles =
    articleTitles.length > 0
      ? await db
          .select({ id: articles.id, title: articles.title, contentHash: articles.contentHash })
          .from(articles)
          .where(inArray(articles.title, articleTitles))
      : [];

  const existingQuestions =
    questionHashes.length > 0
      ? await db
          .select({ id: questions.id, contentHash: questions.contentHash })
          .from(questions)
          .where(inArray(questions.contentHash, questionHashes))
      : [];

  const artByHash = new Map(existingArticles.map((a) => [a.contentHash, a.id]));
  const artByTitle = new Map(existingTitleArticles.map((a) => [a.title, a.id]));
  const qByHash = new Map(existingQuestions.map((q) => [q.contentHash, q.id]));

  return items.map((item) => {
    if (item.targetKind === "article") {
      const hashId = artByHash.get(item.contentHash);
      if (hashId) {
        return { ...item, duplicateStatus: "same", existingId: hashId };
      }
      const titleId = artByTitle.get(item.title);
      if (titleId) {
        return { ...item, duplicateStatus: "conflict", existingId: titleId };
      }
      return { ...item, duplicateStatus: "new" };
    }

    const qId = qByHash.get(item.contentHash);
    return {
      ...item,
      duplicateStatus: qId ? "same" : "new",
      existingId: qId,
    };
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);
    const pastedText = String(formData.get("rawText") ?? "").trim();
    const targetKind =
      formData.get("targetKind") === "article" ? "article" : ("question" as ImportTargetKind);
    const defaultSubject = String(formData.get("defaultSubject") ?? "高等数学").trim() || "高等数学";
    const useAi = formData.get("useAi") === "true";
    const tabularMappingRaw = formData.get("tabularMappingJson");

    const stagedItems: StagedImportItem[] = [];

    if (files.length === 0 && pastedText) {
      if (useAi) {
        const aiItems = await structureUnstructuredTextWithAi({
          filename: "剪贴板文本",
          rawText: pastedText,
          targetKind,
          defaultSubject,
        });
        stagedItems.push(...aiItems);
      } else {
        stagedItems.push(parseMarkdownFileToStaged("pasted.md", pastedText, defaultSubject));
      }
    }

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      if (lower.endsWith(".zip")) {
        const zipItems = await parseZipToStaged(buffer, defaultSubject);
        stagedItems.push(...zipItems);
      } else if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".mdx")) {
        stagedItems.push(parseMarkdownFileToStaged(file.name, buffer.toString("utf-8"), defaultSubject));
      } else if (lower.endsWith(".tex")) {
        stagedItems.push(convertLatexToMarkdown(file.name, buffer.toString("utf-8")));
      } else if (lower.endsWith(".json") || lower.endsWith(".jsonl")) {
        stagedItems.push(...parseJsonToStaged(file.name, buffer.toString("utf-8"), defaultSubject));
      } else if (
        lower.endsWith(".csv") ||
        lower.endsWith(".tsv") ||
        lower.endsWith(".xlsx") ||
        lower.endsWith(".xls") ||
        (lower.endsWith(".txt") && buffer.toString("utf-8").includes("\t"))
      ) {
        const preview = extractTabularPreview(file.name, buffer);
        if (typeof tabularMappingRaw === "string" && tabularMappingRaw.trim()) {
          const mapping = JSON.parse(tabularMappingRaw) as TabularColumnMapping;
          stagedItems.push(...convertTabularToStaged(preview, mapping));
        } else if (files.length === 1) {
          return NextResponse.json({
            kind: "tabular_preview",
            preview: {
              filename: preview.filename,
              headers: preview.headers,
              totalRows: preview.rows.length,
              sampleRows: preview.rows.slice(0, 5),
            },
            suggestedMapping: {
              ...guessTabularMapping(preview.headers),
              targetKind,
              subjectFallback: defaultSubject,
            },
          });
        } else {
          const autoMapping = guessTabularMapping(preview.headers);
          autoMapping.targetKind = targetKind;
          autoMapping.subjectFallback = defaultSubject;
          stagedItems.push(...convertTabularToStaged(preview, autoMapping));
        }
      } else if (lower.endsWith(".docx") || lower.endsWith(".pdf") || lower.endsWith(".txt")) {
        const extracted = await extractDocumentRawText(file.name, buffer);
        if (!extracted) {
          throw new Error(`未能从 ${file.name} 中提取到有效文本（若是纯图片扫描 PDF，请先 OCR 或截图贴给 AI）。`);
        }

        if (useAi) {
          const aiItems = await structureUnstructuredTextWithAi({
            filename: file.name,
            rawText: extracted,
            targetKind,
            defaultSubject,
          });
          stagedItems.push(...aiItems);
        } else {
          const fallbackTitle = file.name.replace(/\.[^.]+$/, "");
          const rawMd = serializeMarkdownDocument(
            {
              title: fallbackTitle,
              type: targetKind === "question" ? "question" : "note",
              subject: defaultSubject,
              stage: "强化",
              chapter: "",
              difficulty: "medium",
              tags: ["文档导入"],
            },
            extracted,
          );
          stagedItems.push({
            uid: `doc-${Date.now().toString(36)}`,
            targetKind,
            sourceFile: file.name,
            title: fallbackTitle,
            subject: defaultSubject,
            stage: "强化",
            chapter: "",
            difficulty: "medium",
            tags: ["文档导入"],
            questionType: targetKind === "question" ? "calculation" : undefined,
            rawMd,
            contentHash: computeContentHash(rawMd),
          });
        }
      } else {
        throw new Error(`暂不支持的文件格式: ${file.name}`);
      }
    }

    const normalizedStaged = stagedItems.map((item) => {
      if (item.targetKind === "article") {
        const norm = normalizeFullMarkdownDocument(item.rawMd);
        const parsed = parseMarkdownDocument(norm.rawMd);
        return {
          ...item,
          title: parsed.metadata.title,
          subject: parsed.metadata.subject,
          tags: parsed.metadata.tags,
          rawMd: norm.rawMd,
          contentHash: norm.contentHash,
        };
      }

      const parsed = parseMarkdownDocument(item.rawMd);
      const subject = normalizeSubjectAlias(parsed.metadata.subject || item.subject);
      const body = normalizeMarkdownBody(parsed.body, { anchorLevel: 0 });
      const rawMd = serializeMarkdownDocument({ ...parsed.metadata, subject }, body);
      return {
        ...item,
        subject,
        rawMd,
        contentHash: computeContentHash(rawMd),
      };
    });

    const annotated = await annotateDuplicates(normalizedStaged);
    return NextResponse.json({
      kind: "staged",
      items: annotated,
      summary: {
        total: annotated.length,
        articles: annotated.filter((i) => i.targetKind === "article").length,
        questions: annotated.filter((i) => i.targetKind === "question").length,
        duplicates: annotated.filter((i) => i.duplicateStatus !== "new").length,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "导入解析失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
