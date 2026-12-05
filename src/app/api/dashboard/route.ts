import { and, desc, eq, gt, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { articles, courses, questions, studyRecords } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { MISTAKE_REASONS } from "@/lib/questions";

export async function GET() {
  try {
    await ensureQuestionSchemaExtensions();
    const db = getDb();
    const now = new Date();

    const [
      [courseStats],
      [articleStats],
      [questionStats],
      [dueStats],
      [mistakeStats],
      [bookmarkStats],
      recentArticles,
      dueQuestionsRaw,
      articleRowsForSubject,
      questionRowsForSubject,
      mistakeReasonRows,
    ] = await Promise.all([
      db.select({ total: sql<number>`count(*)::int` }).from(courses),
      db
        .select({
          total: sql<number>`count(*)::int`,
          completed: sql<number>`coalesce(sum(case when ${articles.isCompleted} then 1 else 0 end), 0)::int`,
        })
        .from(articles),
      db.select({ total: sql<number>`count(*)::int` }).from(questions),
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
            eq(studyRecords.isBookmarked, true),
          ),
        ),
      db
        .select({
          id: articles.id,
          title: articles.title,
          chapter: articles.chapter,
          difficulty: articles.difficulty,
          isCompleted: articles.isCompleted,
          updatedAt: articles.updatedAt,
          frontmatter: articles.frontmatter,
          courseSubject: courses.subject,
        })
        .from(articles)
        .leftJoin(courses, eq(articles.courseId, courses.id))
        .orderBy(desc(articles.updatedAt), desc(articles.id))
        .limit(5),
      db
        .select({
          id: questions.id,
          subject: questions.subject,
          questionType: questions.questionType,
          stemMd: questions.stemMd,
          wrongCount: studyRecords.wrongCount,
          nextReviewAt: studyRecords.nextReviewAt,
        })
        .from(questions)
        .leftJoin(
          studyRecords,
          and(
            eq(studyRecords.targetType, "question"),
            eq(studyRecords.targetId, questions.id),
          ),
        )
        .where(
          or(
            lte(studyRecords.nextReviewAt, now),
            gt(studyRecords.wrongCount, 0),
          ),
        )
        .orderBy(desc(studyRecords.wrongCount), desc(questions.updatedAt))
        .limit(5),
      db
        .select({
          subject: sql<string>`coalesce(${courses.subject}, ${articles.frontmatter}->>'subject', '其他')`,
          isCompleted: articles.isCompleted,
        })
        .from(articles)
        .leftJoin(courses, eq(articles.courseId, courses.id)),
      db
        .select({
          subject: questions.subject,
          wrongCount: studyRecords.wrongCount,
          isCorrect: studyRecords.isCorrect,
        })
        .from(questions)
        .leftJoin(
          studyRecords,
          and(
            eq(studyRecords.targetType, "question"),
            eq(studyRecords.targetId, questions.id),
          ),
        ),
      db
        .select({
          reason: studyRecords.mistakeReason,
          count: sql<number>`count(*)::int`,
        })
        .from(studyRecords)
        .where(
          and(
            eq(studyRecords.targetType, "question"),
            sql`${studyRecords.mistakeReason} is not null`,
          ),
        )
        .groupBy(studyRecords.mistakeReason),
    ]);

    const subjectMap = new Map<
      string,
      {
        subject: string;
        articlesTotal: number;
        articlesCompleted: number;
        questionsTotal: number;
        questionsWrong: number;
      }
    >();

    const ensureSubject = (name: string) => {
      const key = name.trim() || "其他";
      let entry = subjectMap.get(key);
      if (!entry) {
        entry = {
          subject: key,
          articlesTotal: 0,
          articlesCompleted: 0,
          questionsTotal: 0,
          questionsWrong: 0,
        };
        subjectMap.set(key, entry);
      }
      return entry;
    };

    for (const row of articleRowsForSubject) {
      const entry = ensureSubject(row.subject);
      entry.articlesTotal += 1;
      if (row.isCompleted) entry.articlesCompleted += 1;
    }

    for (const row of questionRowsForSubject) {
      const entry = ensureSubject(row.subject);
      entry.questionsTotal += 1;
      if ((row.wrongCount ?? 0) > 0 || row.isCorrect === false) {
        entry.questionsWrong += 1;
      }
    }

    const reasonLabelMap = new Map<string, string>(
      MISTAKE_REASONS.map((r) => [r.value, r.label]),
    );
    const mistakeBreakdown = mistakeReasonRows
      .filter((r) => Boolean(r.reason))
      .map((r) => ({
        reason: r.reason as string,
        label: reasonLabelMap.get(r.reason as string) ?? (r.reason as string),
        count: r.count,
      }))
      .sort((a, b) => b.count - a.count);

    return NextResponse.json({
      counts: {
        courses: courseStats?.total ?? 0,
        articles: articleStats?.total ?? 0,
        completedArticles: articleStats?.completed ?? 0,
        questions: questionStats?.total ?? 0,
        dueQuestions: dueStats?.count ?? 0,
        mistakeQuestions: mistakeStats?.count ?? 0,
        bookmarkedQuestions: bookmarkStats?.count ?? 0,
      },
      subjectProgress: Array.from(subjectMap.values()),
      mistakeBreakdown,
      recentArticles: recentArticles.map((a) => ({
        id: a.id,
        title: a.title,
        chapter: a.chapter,
        difficulty: a.difficulty,
        isCompleted: a.isCompleted,
        updatedAt: a.updatedAt,
        subject:
          a.courseSubject ||
          (typeof a.frontmatter?.subject === "string" ? a.frontmatter.subject : "理工基础"),
      })),
      duePreview: dueQuestionsRaw.map((q) => ({
        id: q.id,
        subject: q.subject,
        questionType: q.questionType,
        stemPreview: extractMarkdownSummary(q.stemMd, 80),
        wrongCount: q.wrongCount ?? 0,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load dashboard";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
