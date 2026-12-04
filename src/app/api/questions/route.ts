import { and, desc, eq, gt, lte, lt, or, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { type QuestionOption, questions, type RubricStep, studyRecords } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import { computeContentHash } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function parseCursor(rawCursor: string | null): { updatedAt: Date; id: number } | null {
  if (!rawCursor) return null;
  const [isoPart, idPart] = rawCursor.split("::");
  const id = Number(idPart);
  const updatedAt = new Date(isoPart);
  if (!isoPart || !Number.isInteger(id) || Number.isNaN(updatedAt.getTime())) {
    return null;
  }
  return { updatedAt, id };
}

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get("q")?.trim();
    const subject = searchParams.get("subject")?.trim();
    const questionType = searchParams.get("questionType")?.trim();
    const difficulty = searchParams.get("difficulty")?.trim();
    const tag = searchParams.get("tag")?.trim();
    const articleSlug = searchParams.get("articleSlug")?.trim();
    const point = searchParams.get("point")?.trim();
    const mistakeReason = searchParams.get("mistakeReason")?.trim();
    const mode = searchParams.get("mode")?.trim() || "all";
    const cursor = parseCursor(searchParams.get("cursor"));

    const rawLimit = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_LIMIT)
      : DEFAULT_LIMIT;

    const filters = [];

    if (subject) filters.push(eq(questions.subject, subject));
    if (questionType) filters.push(eq(questions.questionType, questionType));
    if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) {
      filters.push(eq(questions.difficulty, difficulty));
    }
    if (tag) {
      filters.push(sql`${tag} = any(${questions.tags})`);
    }
    if (articleSlug) {
      filters.push(sql`${articleSlug} = any(${questions.relatedArticleSlugs})`);
    }
    if (point) {
      filters.push(eq(questions.relatedPoint, point));
    }
    if (mistakeReason) {
      filters.push(eq(studyRecords.mistakeReason, mistakeReason));
    }
    if (q) {
      const pattern = `%${q}%`;
      filters.push(
        or(
          sql`${questions.stemMd} ilike ${pattern}`,
          sql`${questions.source} ilike ${pattern}`,
          sql`array_to_string(${questions.tags}, ' ') ilike ${pattern}`,
        ),
      );
    }

    if (mode === "mistakes") {
      filters.push(or(gt(studyRecords.wrongCount, 0), eq(studyRecords.isCorrect, false)));
    } else if (mode === "bookmarked") {
      filters.push(eq(studyRecords.isBookmarked, true));
    } else if (mode === "due") {
      filters.push(lte(studyRecords.nextReviewAt, new Date()));
    }

    if (mode !== "mock" && cursor) {
      filters.push(
        or(
          lt(questions.updatedAt, cursor.updatedAt),
          and(eq(questions.updatedAt, cursor.updatedAt), lt(questions.id, cursor.id)),
        ),
      );
    }

    const baseQuery = db
      .select({
        id: questions.id,
        slug: questions.slug,
        courseId: questions.courseId,
        questionType: questions.questionType,
        subject: questions.subject,
        source: questions.source,
        year: questions.year,
        stemMd: questions.stemMd,
        difficulty: questions.difficulty,
        tags: questions.tags,
        relatedPoint: questions.relatedPoint,
        updatedAt: questions.updatedAt,
        isCorrect: studyRecords.isCorrect,
        isBookmarked: studyRecords.isBookmarked,
        wrongCount: studyRecords.wrongCount,
        mistakeReason: studyRecords.mistakeReason,
        reviewStage: studyRecords.reviewStage,
        nextReviewAt: studyRecords.nextReviewAt,
      })
      .from(questions)
      .leftJoin(
        studyRecords,
        and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questions.id)),
      )
      .where(filters.length > 0 ? and(...filters) : undefined);

    const rows =
      mode === "mock"
        ? await baseQuery.orderBy(sql`random()`).limit(limit)
        : await baseQuery
            .orderBy(desc(questions.updatedAt), desc(questions.id))
            .limit(limit + 1);

    const hasMore = mode !== "mock" && rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;

    const items = sliced.map((row) => ({
      id: row.id,
      slug: row.slug,
      courseId: row.courseId,
      questionType: row.questionType,
      subject: row.subject,
      source: row.source,
      year: row.year,
      stemPreview: extractMarkdownSummary(row.stemMd, 110),
      difficulty: row.difficulty,
      tags: row.tags,
      relatedPoint: row.relatedPoint || "",
      updatedAt: row.updatedAt,
      studyRecord: {
        isCorrect: row.isCorrect ?? null,
        isBookmarked: row.isBookmarked ?? false,
        wrongCount: row.wrongCount ?? 0,
        mistakeReason: row.mistakeReason ?? null,
        reviewStage: row.reviewStage ?? 0,
        nextReviewAt: row.nextReviewAt ?? null,
      },
    }));

    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? `${new Date(last.updatedAt).toISOString()}::${last.id}`
        : null;

    return NextResponse.json({ items, nextCursor });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load questions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      rawMd?: string;
      courseId?: number | null;
      questionType?: string;
      subject?: string;
      source?: string;
      year?: number | null;
      difficulty?: string;
      tags?: string[];
      relatedArticleSlugs?: string[];
      relatedPoint?: string;
      stemMd?: string;
      optionsJson?: QuestionOption[] | null;
      answerJson?: unknown;
      solutionsMd?: string;
      rubricJson?: RubricStep[] | null;
      pitfallsMd?: string;
      slug?: string;
    };

    let data: {
      slug?: string;
      questionType: string;
      subject: string;
      source: string;
      year: number | null;
      difficulty: string;
      tags: string[];
      relatedArticleSlugs: string[];
      relatedPoint: string;
      optionsJson: QuestionOption[] | null;
      answerJson: unknown;
      rubricJson: RubricStep[] | null;
      stemMd: string;
      solutionsMd: string;
      pitfallsMd: string;
      rawHashSource: string;
    };

    if (typeof body.rawMd === "string" && body.rawMd.trim()) {
      const parsed = parseQuestionMarkdown(body.rawMd);
      data = {
        ...parsed,
        relatedPoint: body.relatedPoint?.trim() || parsed.relatedPoint,
        rawHashSource: body.rawMd,
      };
    } else {
      const stemMd = body.stemMd?.trim() || "";
      if (!stemMd) {
        return NextResponse.json({ error: "题干内容 (stemMd) 不能为空" }, { status: 400 });
      }
      data = {
        slug: body.slug?.trim(),
        questionType: body.questionType?.trim() || "single_choice",
        subject: body.subject?.trim() || "高等数学",
        source: body.source?.trim() || "",
        year: typeof body.year === "number" ? body.year : null,
        difficulty:
          body.difficulty === "easy" || body.difficulty === "hard"
            ? body.difficulty
            : "medium",
        tags: Array.isArray(body.tags) ? body.tags : [],
        relatedArticleSlugs: Array.isArray(body.relatedArticleSlugs)
          ? body.relatedArticleSlugs
          : [],
        relatedPoint: body.relatedPoint?.trim() || "",
        optionsJson: body.optionsJson ?? null,
        answerJson: body.answerJson ?? null,
        rubricJson: body.rubricJson ?? null,
        stemMd,
        solutionsMd: body.solutionsMd?.trim() || "",
        pitfallsMd: body.pitfallsMd?.trim() || "",
        rawHashSource: `${stemMd}\n${body.solutionsMd ?? ""}`,
      };
    }

    if (!data.stemMd.trim()) {
      return NextResponse.json({ error: "题干内容不能为空" }, { status: 400 });
    }

    const db = getDb();
    const slug =
      data.slug || slugifyTitle(extractMarkdownSummary(data.stemMd, 32), "q");

    const [created] = await db
      .insert(questions)
      .values({
        slug,
        courseId: typeof body.courseId === "number" ? body.courseId : null,
        questionType: data.questionType,
        subject: data.subject,
        source: data.source,
        year: data.year,
        stemMd: data.stemMd,
        optionsJson: data.optionsJson,
        answerJson: data.answerJson,
        solutionsMd: data.solutionsMd,
        rubricJson: data.rubricJson,
        pitfallsMd: data.pitfallsMd,
        difficulty: data.difficulty,
        tags: data.tags,
        relatedArticleSlugs: data.relatedArticleSlugs,
        relatedPoint: data.relatedPoint,
        contentHash: computeContentHash(data.rawHashSource),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({ question: created }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create question";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
