import { and, desc, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses, questions, studyRecords } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  type DocumentMetadata,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "@/lib/markdown";
import { normalizeFullMarkdownDocument } from "@/lib/markdown-normalizer";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "无效的笔记 ID" }, { status: 400 });
    }

    const db = getDb();
    const [row] = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        courseId: articles.courseId,
        chapter: articles.chapter,
        title: articles.title,
        summary: articles.summary,
        contentMd: articles.contentMd,
        frontmatter: articles.frontmatter,
        tags: articles.tags,
        difficulty: articles.difficulty,
        sortOrder: articles.sortOrder,
        contentHash: articles.contentHash,
        isCompleted: articles.isCompleted,
        updatedAt: articles.updatedAt,
        courseTitle: courses.title,
        courseSubject: courses.subject,
        courseStage: courses.stage,
      })
      .from(articles)
      .leftJoin(courses, eq(articles.courseId, courses.id))
      .where(eq(articles.id, articleId))
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: "笔记不存在" }, { status: 404 });
    }

    const meta: DocumentMetadata = {
      ...(row.frontmatter ?? {}),
      title: row.title,
      type:
        row.frontmatter?.type === "course" || row.frontmatter?.type === "question"
          ? row.frontmatter.type
          : "note",
      subject:
        typeof row.frontmatter?.subject === "string"
          ? row.frontmatter.subject
          : row.courseSubject || "高等数学",
      stage:
        typeof row.frontmatter?.stage === "string"
          ? row.frontmatter.stage
          : row.courseStage || "强化",
      chapter: row.chapter || "",
      difficulty:
        row.difficulty === "easy" || row.difficulty === "hard" ? row.difficulty : "medium",
      tags: row.tags ?? [],
    };

    const rawContent = serializeMarkdownDocument(meta, row.contentMd);

    const relatedQuestions = await db
      .select({
        id: questions.id,
        questionType: questions.questionType,
        subject: questions.subject,
        difficulty: questions.difficulty,
        stemMd: questions.stemMd,
        relatedPoint: questions.relatedPoint,
        source: questions.source,
        isCorrect: studyRecords.isCorrect,
        wrongCount: studyRecords.wrongCount,
        mistakeReason: studyRecords.mistakeReason,
        isBookmarked: studyRecords.isBookmarked,
      })
      .from(questions)
      .leftJoin(
        studyRecords,
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questions.id)),
      )
      .where(sql`${row.slug} = any(${questions.relatedArticleSlugs})`)
      .orderBy(desc(questions.updatedAt), desc(questions.id))
      .limit(200);

    return NextResponse.json({
      article: {
        ...row,
        rawContent,
        relatedQuestions: relatedQuestions.map((q) => ({
          id: q.id,
          questionType: q.questionType,
          subject: q.subject,
          difficulty: q.difficulty,
          stemPreview: extractMarkdownSummary(q.stemMd, 100),
          relatedPoint: q.relatedPoint || "",
          source: q.source || "",
          isCorrect: q.isCorrect ?? null,
          wrongCount: q.wrongCount ?? 0,
          mistakeReason: q.mistakeReason ?? null,
          isBookmarked: q.isBookmarked ?? false,
        })),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch article";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "无效的笔记 ID" }, { status: 400 });
    }

    const payload = (await request.json()) as {
      rawContent?: string;
      courseId?: number | null;
      isCompleted?: boolean;
    };

    const updates: Partial<typeof articles.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof payload.rawContent === "string") {
      const normalized = normalizeFullMarkdownDocument(payload.rawContent);
      const parsed = parseMarkdownDocument(normalized.rawMd);
      const bodyMd = parsed.body.trim();
      updates.title = parsed.metadata.title.trim() || "未命名理工科笔记";
      updates.chapter = parsed.metadata.chapter || "";
      updates.summary = extractMarkdownSummary(bodyMd);
      updates.contentMd = bodyMd;
      updates.frontmatter = parsed.metadata;
      updates.tags = parsed.metadata.tags;
      updates.difficulty = parsed.metadata.difficulty;
      updates.sortOrder = typeof parsed.metadata.order === "number" ? parsed.metadata.order : 0;
      updates.contentHash = normalized.contentHash;
    }

    if (payload.courseId !== undefined) {
      updates.courseId = payload.courseId;
    }

    if (typeof payload.isCompleted === "boolean") {
      updates.isCompleted = payload.isCompleted;
    }

    const db = getDb();
    const [updated] = await db
      .update(articles)
      .set(updates)
      .where(eq(articles.id, articleId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "笔记不存在" }, { status: 404 });
    }

    return NextResponse.json({ article: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update article";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "无效的笔记 ID" }, { status: 400 });
    }

    const db = getDb();
    const [deleted] = await db
      .delete(articles)
      .where(eq(articles.id, articleId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "笔记不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: articleId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete article";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
