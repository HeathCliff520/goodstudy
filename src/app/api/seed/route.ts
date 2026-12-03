import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses, questions } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { computeContentHash, parseMarkdownDocument } from "@/lib/markdown";
import { normalizeFullMarkdownDocument } from "@/lib/markdown-normalizer";
import { parseQuestionMarkdown } from "@/lib/questions";
import {
  STARTER_COURSES,
  STARTER_NOTES,
  STARTER_QUESTIONS,
} from "@/mocks";

export async function POST() {
  try {
    const db = getDb();

    for (const course of STARTER_COURSES) {
      await db.insert(courses).values(course).onConflictDoNothing({ target: courses.slug });
    }

    const allCourses = await db.select().from(courses);
    const bySlug = new Map(allCourses.map((c) => [c.slug, c.id]));

    let insertedNotes = 0;
    for (const item of STARTER_NOTES) {
      const existing = await db
        .select({ id: articles.id })
        .from(articles)
        .where(eq(articles.slug, item.slug))
        .limit(1);

      if (existing.length > 0) continue;

      const normalized = normalizeFullMarkdownDocument(item.raw);
      const parsed = parseMarkdownDocument(normalized.rawMd);
      const bodyMd = parsed.body.trim();

      await db.insert(articles).values({
        slug: item.slug,
        courseId: bySlug.get(item.courseSlug) ?? null,
        chapter: parsed.metadata.chapter || "",
        title: parsed.metadata.title,
        summary: extractMarkdownSummary(bodyMd),
        contentMd: bodyMd,
        frontmatter: parsed.metadata,
        tags: parsed.metadata.tags,
        difficulty: parsed.metadata.difficulty,
        sortOrder: typeof parsed.metadata.order === "number" ? parsed.metadata.order : 0,
        contentHash: normalized.contentHash,
        isCompleted: false,
        updatedAt: new Date(),
      });
      insertedNotes++;
    }

    let insertedQuestions = 0;
    for (const qItem of STARTER_QUESTIONS) {
      const existing = await db
        .select({ id: questions.id })
        .from(questions)
        .where(eq(questions.slug, qItem.slug))
        .limit(1);

      if (existing.length > 0) continue;

      const parsedQ = parseQuestionMarkdown(qItem.raw);
      await db.insert(questions).values({
        slug: qItem.slug,
        courseId: bySlug.get(qItem.courseSlug) ?? null,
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
        contentHash: computeContentHash(qItem.raw),
        updatedAt: new Date(),
      });
      insertedQuestions++;
    }

    return NextResponse.json({
      ok: true,
      seededCourses: STARTER_COURSES.length,
      insertedNotes,
      insertedQuestions,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to seed starter data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
