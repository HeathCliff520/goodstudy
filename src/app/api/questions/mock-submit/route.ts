import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { questions, studyRecords } from "@/db/schema";
import { computeNextReview, gradeObjectiveAnswer, isObjectiveQuestion } from "@/lib/questions";

export async function POST(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const body = (await request.json()) as {
      questionIds?: number[];
      answers?: Record<string, unknown>;
    };

    const questionIds = Array.isArray(body.questionIds)
      ? body.questionIds.filter((id): id is number => Number.isInteger(id) && id > 0)
      : [];
    const answers = body.answers ?? {};

    if (questionIds.length === 0) {
      return NextResponse.json({ error: "试卷题目列表不能为空" }, { status: 400 });
    }

    const db = getDb();
    const [questionRows, existingRecords] = await Promise.all([
      db.select().from(questions).where(inArray(questions.id, questionIds)),
      db
        .select()
        .from(studyRecords)
        .where(
          and(
            eq(studyRecords.targetType, "question"),
            inArray(studyRecords.targetId, questionIds),
          ),
        ),
    ]);

    const recordByQId = new Map(existingRecords.map((r) => [r.targetId, r]));
    const now = new Date();

    const outcomes: Record<
      number,
      {
        isObjective: boolean;
        answered: boolean;
        isCorrect: boolean | null;
        expectedAnswer: unknown;
      }
    > = {};

    let objectiveCount = 0;
    let answeredObjectiveCount = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let subjectiveCount = 0;

    for (const q of questionRows) {
      const objective = isObjectiveQuestion(q.questionType);
      const submitted = answers[String(q.id)];
      const hasAnswer =
        submitted !== undefined &&
        submitted !== null &&
        submitted !== "" &&
        (!Array.isArray(submitted) || submitted.length > 0);

      if (!objective) {
        subjectiveCount += 1;
        outcomes[q.id] = {
          isObjective: false,
          answered: hasAnswer,
          isCorrect: null,
          expectedAnswer: null,
        };
        continue;
      }

      objectiveCount += 1;
      if (hasAnswer) answeredObjectiveCount += 1;

      const graded = hasAnswer
        ? gradeObjectiveAnswer(q.questionType, q.answerJson, submitted)
        : false;
      const outcomeCorrect = graded === true;

      if (outcomeCorrect) correctCount += 1;
      else wrongCount += 1;

      outcomes[q.id] = {
        isObjective: true,
        answered: hasAnswer,
        isCorrect: outcomeCorrect,
        expectedAnswer: q.answerJson ?? null,
      };

      // Only persist attempt to spaced repetition & mistake book if answered or explicitly blank (unanswered counts as wrong in exam)
      const existing = recordByQId.get(q.id);
      const prevStage = existing?.reviewStage ?? 0;
      const prevWrong = existing?.wrongCount ?? 0;
      const { nextStage, nextReviewAt } = computeNextReview(prevStage, outcomeCorrect, now);

      await db
        .insert(studyRecords)
        .values({
          targetType: "question",
          targetId: q.id,
          isCorrect: outcomeCorrect,
          mistakeReason: outcomeCorrect ? null : hasAnswer ? existing?.mistakeReason ?? null : "timeout",
          isBookmarked: existing?.isBookmarked ?? false,
          wrongCount: outcomeCorrect ? prevWrong : prevWrong + 1,
          resolvedMistake: outcomeCorrect ? existing?.resolvedMistake ?? false : false,
          reviewStage: nextStage,
          lastAttemptAt: now,
          nextReviewAt,
          notesMd: existing?.notesMd ?? "",
        })
        .onConflictDoUpdate({
          target: [studyRecords.targetType, studyRecords.targetId],
          set: {
            isCorrect: outcomeCorrect,
            mistakeReason: outcomeCorrect
              ? null
              : hasAnswer
                ? existing?.mistakeReason ?? null
                : "timeout",
            wrongCount: outcomeCorrect ? prevWrong : prevWrong + 1,
            resolvedMistake: outcomeCorrect ? existing?.resolvedMistake ?? false : false,
            reviewStage: nextStage,
            lastAttemptAt: now,
            nextReviewAt,
          },
        });
    }

    return NextResponse.json({
      outcomes,
      summary: {
        totalCount: questionRows.length,
        objectiveCount,
        answeredObjectiveCount,
        correctCount,
        wrongCount,
        subjectiveCount,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "模考批改交卷失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
