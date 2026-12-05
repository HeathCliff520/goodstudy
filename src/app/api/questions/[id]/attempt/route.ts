import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { questions, studyRecords } from "@/db/schema";
import { computeNextReview, gradeObjectiveAnswer, isObjectiveQuestion } from "@/lib/questions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    await ensureQuestionSchemaExtensions();
    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json({ error: "无效的题目 ID" }, { status: 400 });
    }

    const body = (await request.json()) as {
      submittedAnswer?: unknown;
      isCorrect?: boolean;
      selfScore?: number | null;
      mistakeReason?: string | null;
      isBookmarked?: boolean;
      notesMd?: string;
      bookmarkOnly?: boolean;
      metaOnly?: boolean;
      resolveMistake?: boolean;
      overrideJudgment?: boolean;
    };

    const db = getDb();
    const [question] = await db
      .select()
      .from(questions)
      .where(eq(questions.id, questionId))
      .limit(1);

    if (!question) {
      return NextResponse.json({ error: "题目不存在" }, { status: 404 });
    }

    const [existing] = await db
      .select()
      .from(studyRecords)
      .where(
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questionId)),
      )
      .limit(1);

    const now = new Date();

    if (body.bookmarkOnly) {
      const nextBookmarked =
        typeof body.isBookmarked === "boolean"
          ? body.isBookmarked
          : !(existing?.isBookmarked ?? false);

      const [saved] = await db
        .insert(studyRecords)
        .values({
          targetType: "question",
          targetId: questionId,
          isBookmarked: nextBookmarked,
        })
        .onConflictDoUpdate({
          target: [studyRecords.targetType, studyRecords.targetId],
          set: { isBookmarked: nextBookmarked },
        })
        .returning();

      return NextResponse.json({ studyRecord: saved });
    }

    if (typeof body.resolveMistake === "boolean") {
      const [saved] = await db
        .insert(studyRecords)
        .values({
          targetType: "question",
          targetId: questionId,
          resolvedMistake: body.resolveMistake,
          isCorrect: body.resolveMistake ? true : existing?.isCorrect ?? null,
        })
        .onConflictDoUpdate({
          target: [studyRecords.targetType, studyRecords.targetId],
          set: {
            resolvedMistake: body.resolveMistake,
            ...(body.resolveMistake ? { isCorrect: true, mistakeReason: null } : {}),
          },
        })
        .returning();

      return NextResponse.json({ studyRecord: saved });
    }

    if (body.metaOnly) {
      const [saved] = await db
        .insert(studyRecords)
        .values({
          targetType: "question",
          targetId: questionId,
          mistakeReason: body.mistakeReason ?? null,
          notesMd: body.notesMd ?? "",
        })
        .onConflictDoUpdate({
          target: [studyRecords.targetType, studyRecords.targetId],
          set: {
            ...(body.mistakeReason !== undefined ? { mistakeReason: body.mistakeReason } : {}),
            ...(body.notesMd !== undefined ? { notesMd: body.notesMd } : {}),
          },
        })
        .returning();

      return NextResponse.json({ studyRecord: saved });
    }

    let isCorrect: boolean | null =
      typeof body.isCorrect === "boolean" ? body.isCorrect : null;

    if (isCorrect === null && isObjectiveQuestion(question.questionType)) {
      isCorrect = gradeObjectiveAnswer(
        question.questionType,
        question.answerJson,
        body.submittedAnswer,
      );
    }

    const outcomeCorrect = isCorrect ?? false;
    const prevStage = existing?.reviewStage ?? 0;
    const prevWrong = existing?.wrongCount ?? 0;
    const { nextStage, nextReviewAt } = computeNextReview(prevStage, outcomeCorrect, now);

    // If overriding a mistaken fill-blank judgment to true, roll back the accidental +1 wrongCount
    const nextWrongCount = body.overrideJudgment && outcomeCorrect
      ? Math.max(0, prevWrong - 1)
      : outcomeCorrect
        ? prevWrong
        : prevWrong + 1;

    const nextResolvedMistake = outcomeCorrect
      ? existing?.resolvedMistake ?? false
      : false;

    const [saved] = await db
      .insert(studyRecords)
      .values({
        targetType: "question",
        targetId: questionId,
        isCorrect: outcomeCorrect,
        selfScore: typeof body.selfScore === "number" ? body.selfScore : null,
        mistakeReason: outcomeCorrect ? null : body.mistakeReason ?? null,
        isBookmarked:
          typeof body.isBookmarked === "boolean"
            ? body.isBookmarked
            : existing?.isBookmarked ?? false,
        wrongCount: nextWrongCount,
        resolvedMistake: nextResolvedMistake,
        reviewStage: nextStage,
        lastAttemptAt: now,
        nextReviewAt,
        notesMd: body.notesMd ?? existing?.notesMd ?? "",
      })
      .onConflictDoUpdate({
        target: [studyRecords.targetType, studyRecords.targetId],
        set: {
          isCorrect: outcomeCorrect,
          selfScore: typeof body.selfScore === "number" ? body.selfScore : existing?.selfScore ?? null,
          mistakeReason: outcomeCorrect
            ? null
            : body.mistakeReason ?? existing?.mistakeReason ?? null,
          isBookmarked:
            typeof body.isBookmarked === "boolean"
              ? body.isBookmarked
              : existing?.isBookmarked ?? false,
          wrongCount: nextWrongCount,
          resolvedMistake: nextResolvedMistake,
          reviewStage: nextStage,
          lastAttemptAt: now,
          nextReviewAt,
          notesMd: body.notesMd ?? existing?.notesMd ?? "",
        },
      })
      .returning();

    return NextResponse.json({
      studyRecord: saved,
      isCorrect: outcomeCorrect,
      answerJson: question.answerJson,
      solutionsMd: question.solutionsMd,
      pitfallsMd: question.pitfallsMd,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to submit attempt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
