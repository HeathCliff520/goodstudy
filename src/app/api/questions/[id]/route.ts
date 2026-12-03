import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, questions, studyRecords } from "@/db/schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json({ error: "无效的题目 ID" }, { status: 400 });
    }

    const db = getDb();
    const [question] = await db
      .select()
      .from(questions)
      .where(eq(questions.id, questionId))
      .limit(1);

    if (!question) {
      return NextResponse.json({ error: "题目不存在" }, { status: 404 });
    }

    const [record] = await db
      .select()
      .from(studyRecords)
      .where(
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questionId)),
      )
      .limit(1);

    const relatedArticles =
      question.relatedArticleSlugs.length > 0
        ? await db
            .select({
              id: articles.id,
              slug: articles.slug,
              title: articles.title,
              chapter: articles.chapter,
            })
            .from(articles)
            .where(inArray(articles.slug, question.relatedArticleSlugs))
        : [];

    return NextResponse.json({
      question: {
        ...question,
        studyRecord: record ?? {
          isCorrect: null,
          selfScore: null,
          mistakeReason: null,
          isBookmarked: false,
          wrongCount: 0,
          reviewStage: 0,
          lastAttemptAt: null,
          nextReviewAt: null,
          notesMd: "",
        },
        relatedArticles,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch question";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json({ error: "无效的题目 ID" }, { status: 400 });
    }

    const db = getDb();
    await db
      .delete(studyRecords)
      .where(
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questionId)),
      );

    const [deleted] = await db
      .delete(questions)
      .where(eq(questions.id, questionId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "题目不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: questionId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete question";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
