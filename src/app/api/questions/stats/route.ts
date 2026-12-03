import { and, eq, gt, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { questions, studyRecords } from "@/db/schema";

export async function GET() {
  try {
    const db = getDb();
    const now = new Date();

    const [totalRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(questions);

    const [mistakesRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(studyRecords)
      .where(
        and(
          eq(studyRecords.targetType, "question"),
          or(gt(studyRecords.wrongCount, 0), eq(studyRecords.isCorrect, false)),
        ),
      );

    const [dueRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(studyRecords)
      .where(
        and(
          eq(studyRecords.targetType, "question"),
          lte(studyRecords.nextReviewAt, now),
        ),
      );

    const [bookmarkedRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(studyRecords)
      .where(
        and(
          eq(studyRecords.targetType, "question"),
          eq(studyRecords.isBookmarked, true),
        ),
      );

    return NextResponse.json({
      total: totalRow?.count ?? 0,
      mistakes: mistakesRow?.count ?? 0,
      due: dueRow?.count ?? 0,
      bookmarked: bookmarkedRow?.count ?? 0,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch question stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
