import { and, eq, gt, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { questions, studyRecords } from "@/db/schema";

export async function GET() {
  try {
    await ensureQuestionSchemaExtensions();
    const db = getDb();
    const now = new Date();

    const [
      [totalRow],
      [mistakesRow],
      [dueRow],
      [bookmarkedRow],
      subjectRows,
      tagRows,
    ] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(questions),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyRecords)
        .where(
          and(
            eq(studyRecords.targetType, "question"),
            or(gt(studyRecords.wrongCount, 0), eq(studyRecords.isCorrect, false)),
            eq(studyRecords.resolvedMistake, false),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyRecords)
        .where(
          and(
            eq(studyRecords.targetType, "question"),
            lte(studyRecords.nextReviewAt, now),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(studyRecords)
        .where(
          and(
            eq(studyRecords.targetType, "question"),
            eq(studyRecords.isBookmarked, true),
          ),
        ),
      db
        .selectDistinct({ subject: questions.subject })
        .from(questions)
        .orderBy(questions.subject),
      db
        .select({ tags: questions.tags })
        .from(questions),
    ]);

    const tagCounts = new Map<string, number>();
    for (const row of tagRows) {
      for (const tag of row.tags) {
        const clean = tag.trim();
        if (clean) tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1);
      }
    }
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([tag]) => tag);

    return NextResponse.json({
      total: totalRow?.count ?? 0,
      mistakes: mistakesRow?.count ?? 0,
      due: dueRow?.count ?? 0,
      bookmarked: bookmarkedRow?.count ?? 0,
      subjects: subjectRows.map((r) => r.subject).filter(Boolean),
      tags: topTags,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch question stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
