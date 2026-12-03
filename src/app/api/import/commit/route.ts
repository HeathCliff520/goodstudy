import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, questions } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import type { DuplicatePolicy, StagedImportItem } from "@/lib/importers/types";
import { computeContentHash, parseMarkdownDocument } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      items?: StagedImportItem[];
      duplicatePolicy?: DuplicatePolicy;
      courseId?: number | null;
    };

    const items = Array.isArray(body.items) ? body.items : [];
    const policy: DuplicatePolicy = body.duplicatePolicy ?? "skip";
    const courseId = typeof body.courseId === "number" ? body.courseId : null;

    if (items.length === 0) {
      return NextResponse.json({ error: "没有可提交入库的条目" }, { status: 400 });
    }

    const db = getDb();
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of items) {
      const isDuplicate = item.duplicateStatus === "same" || item.duplicateStatus === "conflict";

      if (isDuplicate && policy === "skip") {
        skippedCount++;
        continue;
      }

      if (item.targetKind === "article") {
        const parsed = parseMarkdownDocument(item.rawMd);
        const title = parsed.metadata.title.trim() || item.title || "导入笔记";
        const bodyMd = parsed.body.trim();
        const hash = computeContentHash(item.rawMd);

        if (isDuplicate && policy === "overwrite" && item.existingId) {
          await db
            .update(articles)
            .set({
              courseId: courseId ?? undefined,
              chapter: parsed.metadata.chapter || item.chapter || "",
              title,
              summary: extractMarkdownSummary(bodyMd),
              contentMd: bodyMd,
              frontmatter: parsed.metadata,
              tags: parsed.metadata.tags,
              difficulty: parsed.metadata.difficulty,
              contentHash: hash,
              updatedAt: new Date(),
            })
            .where(eq(articles.id, item.existingId));
          updatedCount++;
          continue;
        }

        await db.insert(articles).values({
          slug: slugifyTitle(title, "note"),
          courseId,
          chapter: parsed.metadata.chapter || item.chapter || "",
          title,
          summary: extractMarkdownSummary(bodyMd),
          contentMd: bodyMd,
          frontmatter: parsed.metadata,
          tags: parsed.metadata.tags,
          difficulty: parsed.metadata.difficulty,
          sortOrder: typeof parsed.metadata.order === "number" ? parsed.metadata.order : 0,
          contentHash: hash,
          isCompleted: false,
          updatedAt: new Date(),
        });
        createdCount++;
        continue;
      }

      // Question import
      const parsedQ = parseQuestionMarkdown(item.rawMd);
      const hash = computeContentHash(item.rawMd);

      if (isDuplicate && policy === "overwrite" && item.existingId) {
        await db
          .update(questions)
          .set({
            courseId: courseId ?? undefined,
            questionType: parsedQ.questionType,
            subject: parsedQ.subject,
            source: parsedQ.source,
            year: parsedQ.year,
            stemMd: parsedQ.stemMd,
            optionsJson: parsedQ.optionsJson,
            answerJson: parsedQ.answerJson,
            solutionsMd: parsedQ.solutionsMd,
            rubricJson: parsedQ.rubricJson,
            pitfallsMd: parsedQ.pitfallsMd,
            difficulty: parsedQ.difficulty,
            tags: parsedQ.tags,
            relatedArticleSlugs: parsedQ.relatedArticleSlugs,
            contentHash: hash,
            updatedAt: new Date(),
          })
          .where(eq(questions.id, item.existingId));
        updatedCount++;
        continue;
      }

      const baseSlug =
        policy === "keep_both" || !parsedQ.slug
          ? slugifyTitle(extractMarkdownSummary(parsedQ.stemMd, 32), "q")
          : parsedQ.slug;

      await db
        .insert(questions)
        .values({
          slug: baseSlug,
          courseId,
          questionType: parsedQ.questionType,
          subject: parsedQ.subject,
          source: parsedQ.source,
          year: parsedQ.year,
          stemMd: parsedQ.stemMd,
          optionsJson: parsedQ.optionsJson,
          answerJson: parsedQ.answerJson,
          solutionsMd: parsedQ.solutionsMd,
          rubricJson: parsedQ.rubricJson,
          pitfallsMd: parsedQ.pitfallsMd,
          difficulty: parsedQ.difficulty,
          tags: parsedQ.tags,
          relatedArticleSlugs: parsedQ.relatedArticleSlugs,
          contentHash: hash,
          updatedAt: new Date(),
        })
        .onConflictDoNothing({ target: questions.slug });
      createdCount++;
    }

    return NextResponse.json({
      ok: true,
      createdCount,
      updatedCount,
      skippedCount,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "批量入库失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
