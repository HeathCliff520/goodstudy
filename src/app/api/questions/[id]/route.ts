import { and, desc, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { articles, type QuestionOption, questions, type RubricStep, studyRecords } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import { computeContentHash } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    await ensureQuestionSchemaExtensions();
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

    const [[record], relatedArticles, parentRows, derivedRows] = await Promise.all([
      db
        .select()
        .from(studyRecords)
        .where(
          and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questionId)),
        )
        .limit(1),
      question.relatedArticleSlugs.length > 0
        ? db
            .select({
              id: articles.id,
              slug: articles.slug,
              title: articles.title,
              chapter: articles.chapter,
            })
            .from(articles)
            .where(inArray(articles.slug, question.relatedArticleSlugs))
        : Promise.resolve([]),
      question.parentQuestionId
        ? db
            .select({
              id: questions.id,
              questionType: questions.questionType,
              subject: questions.subject,
              difficulty: questions.difficulty,
              stemMd: questions.stemMd,
            })
            .from(questions)
            .where(eq(questions.id, question.parentQuestionId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({
          id: questions.id,
          questionType: questions.questionType,
          subject: questions.subject,
          difficulty: questions.difficulty,
          derivationType: questions.derivationType,
          stemMd: questions.stemMd,
          updatedAt: questions.updatedAt,
          isCorrect: studyRecords.isCorrect,
        })
        .from(questions)
        .leftJoin(
          studyRecords,
          and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questions.id)),
        )
        .where(eq(questions.parentQuestionId, questionId))
        .orderBy(desc(questions.updatedAt), desc(questions.id)),
    ]);

    const parentRow = parentRows[0];

    return NextResponse.json({
      question: {
        ...question,
        studyRecord: record ?? {
          isCorrect: null,
          selfScore: null,
          mistakeReason: null,
          isBookmarked: false,
          wrongCount: 0,
          resolvedMistake: false,
          reviewStage: 0,
          lastAttemptAt: null,
          nextReviewAt: null,
          notesMd: "",
        },
        relatedArticles,
        parentQuestion: parentRow
          ? {
              id: parentRow.id,
              questionType: parentRow.questionType,
              subject: parentRow.subject,
              difficulty: parentRow.difficulty,
              stemPreview: extractMarkdownSummary(parentRow.stemMd, 95),
            }
          : null,
        derivedQuestions: derivedRows.map((d) => ({
          id: d.id,
          questionType: d.questionType,
          subject: d.subject,
          difficulty: d.difficulty,
          derivationType: d.derivationType || "",
          stemPreview: extractMarkdownSummary(d.stemMd, 95),
          isCorrect: d.isCorrect ?? null,
        })),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch question";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await ensureQuestionSchemaExtensions();
    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json({ error: "无效的题目 ID" }, { status: 400 });
    }

    const body = (await request.json()) as {
      rawMd?: string;
      questionType?: string;
      subject?: string;
      source?: string;
      year?: number | null;
      difficulty?: string;
      tags?: string[];
      relatedPoint?: string;
      stemMd?: string;
      optionsJson?: QuestionOption[] | null;
      answerJson?: unknown;
      solutionsMd?: string;
      rubricJson?: RubricStep[] | null;
      pitfallsMd?: string;
      parentQuestionId?: number | null;
      derivationType?: string;
    };

    const db = getDb();
    const [existing] = await db
      .select()
      .from(questions)
      .where(eq(questions.id, questionId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "题目不存在" }, { status: 404 });
    }

    let patchValues: Partial<typeof questions.$inferInsert>;

    if (typeof body.rawMd === "string" && body.rawMd.trim()) {
      const parsed = parseQuestionMarkdown(body.rawMd);
      if (!parsed.stemMd.trim()) {
        return NextResponse.json({ error: "题干内容不能为空" }, { status: 400 });
      }
      patchValues = {
        questionType: parsed.questionType,
        subject: parsed.subject,
        source: parsed.source,
        year: parsed.year,
        difficulty: parsed.difficulty,
        tags: parsed.tags,
        relatedArticleSlugs:
          parsed.relatedArticleSlugs.length > 0
            ? parsed.relatedArticleSlugs
            : existing.relatedArticleSlugs,
        relatedPoint: parsed.relatedPoint || existing.relatedPoint,
        optionsJson: parsed.optionsJson,
        answerJson: parsed.answerJson,
        rubricJson: parsed.rubricJson,
        stemMd: parsed.stemMd,
        solutionsMd: parsed.solutionsMd,
        pitfallsMd: parsed.pitfallsMd,
        parentQuestionId: parsed.parentQuestionId ?? existing.parentQuestionId,
        derivationType: parsed.derivationType || existing.derivationType,
        contentHash: computeContentHash(body.rawMd),
        updatedAt: new Date(),
      };
    } else {
      const stemMd = (body.stemMd ?? existing.stemMd).trim();
      if (!stemMd) {
        return NextResponse.json({ error: "题干内容不能为空" }, { status: 400 });
      }
      const solutionsMd = (body.solutionsMd ?? existing.solutionsMd).trim();
      patchValues = {
        questionType: body.questionType?.trim() || existing.questionType,
        subject: body.subject?.trim() || existing.subject,
        source: body.source !== undefined ? body.source.trim() : existing.source,
        year: body.year !== undefined ? body.year : existing.year,
        difficulty:
          body.difficulty === "easy" || body.difficulty === "hard" || body.difficulty === "medium"
            ? body.difficulty
            : existing.difficulty,
        tags: Array.isArray(body.tags) ? body.tags : existing.tags,
        relatedPoint:
          body.relatedPoint !== undefined ? body.relatedPoint.trim() : existing.relatedPoint,
        optionsJson: body.optionsJson !== undefined ? body.optionsJson : existing.optionsJson,
        answerJson: body.answerJson !== undefined ? body.answerJson : existing.answerJson,
        rubricJson: body.rubricJson !== undefined ? body.rubricJson : existing.rubricJson,
        stemMd,
        solutionsMd,
        pitfallsMd: body.pitfallsMd !== undefined ? body.pitfallsMd.trim() : existing.pitfallsMd,
        parentQuestionId:
          body.parentQuestionId !== undefined ? body.parentQuestionId : existing.parentQuestionId,
        derivationType:
          body.derivationType !== undefined ? body.derivationType : existing.derivationType,
        contentHash: computeContentHash(`${stemMd}\n${solutionsMd}`),
        updatedAt: new Date(),
      };
    }

    const [updated] = await db
      .update(questions)
      .set(patchValues)
      .where(eq(questions.id, questionId))
      .returning();

    return NextResponse.json({ question: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新题目失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await ensureQuestionSchemaExtensions();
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

    // Detach any derived children rather than leaving dangling references
    await db
      .update(questions)
      .set({ parentQuestionId: null })
      .where(eq(questions.parentQuestionId, questionId));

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
