import { and, asc, desc, eq, gt, inArray, isNull, lte, lt, or, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { type QuestionOption, questions, type RubricStep, studyRecords } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import { computeContentHash } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 60;

function parseCursor(rawCursor: string | null): { updatedAt: Date; id: number } | null {
  if (!rawCursor || rawCursor.startsWith("offset::")) return null;
  const [isoPart, idPart] = rawCursor.split("::");
  const id = Number(idPart);
  const updatedAt = new Date(isoPart);
  if (!isoPart || !Number.isInteger(id) || Number.isNaN(updatedAt.getTime())) {
    return null;
  }
  return { updatedAt, id };
}

function parseOffsetCursor(rawCursor: string | null): number {
  if (!rawCursor || !rawCursor.startsWith("offset::")) return 0;
  const n = Number(rawCursor.slice("offset::".length));
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

export async function GET(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get("q")?.trim();
    const subject = searchParams.get("subject")?.trim();
    const subjectsParam = searchParams.get("subjects")?.trim();
    const questionType = searchParams.get("questionType")?.trim();
    const questionTypesParam = searchParams.get("questionTypes")?.trim();
    const difficulty = searchParams.get("difficulty")?.trim();
    const tag = searchParams.get("tag")?.trim();
    const articleSlug = searchParams.get("articleSlug")?.trim();
    const point = searchParams.get("point")?.trim();
    const mistakeReason = searchParams.get("mistakeReason")?.trim();
    const status = searchParams.get("status")?.trim();
    const sort = searchParams.get("sort")?.trim() || "recent";
    const sourceScope = searchParams.get("sourceScope")?.trim() || "all";
    const parentIdRaw = searchParams.get("parentId")?.trim();
    const dryRun = searchParams.get("dryRun") === "1";
    const mode = searchParams.get("mode")?.trim() || "all";
    const cursor = parseCursor(searchParams.get("cursor"));

    const rawLimit = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_LIMIT)
      : DEFAULT_LIMIT;

    const filters = [];

    const subjectsList = subjectsParam
      ? subjectsParam.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    if (subjectsList.length > 0) {
      filters.push(inArray(questions.subject, subjectsList));
    } else if (subject) {
      filters.push(eq(questions.subject, subject));
    }

    const typesList = questionTypesParam
      ? questionTypesParam.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
    if (typesList.length > 0) {
      filters.push(inArray(questions.questionType, typesList));
    } else if (questionType) {
      filters.push(eq(questions.questionType, questionType));
    }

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
    if (parentIdRaw) {
      const parentId = Number(parentIdRaw);
      if (Number.isInteger(parentId) && parentId > 0) {
        filters.push(eq(questions.parentQuestionId, parentId));
      }
    }

    if (q) {
      const pattern = `%${q}%`;
      filters.push(
        or(
          sql`${questions.stemMd} ilike ${pattern}`,
          sql`${questions.source} ilike ${pattern}`,
          sql`array_to_string(${questions.tags}, ' ') ilike ${pattern}`,
          sql`${questions.relatedPoint} ilike ${pattern}`,
        ),
      );
    }

    const effectiveScope = mode === "mock" ? sourceScope : mode;

    if (effectiveScope === "mistakes") {
      filters.push(
        and(
          or(gt(studyRecords.wrongCount, 0), eq(studyRecords.isCorrect, false)),
          eq(studyRecords.resolvedMistake, false),
        ),
      );
    } else if (effectiveScope === "bookmarked") {
      filters.push(eq(studyRecords.isBookmarked, true));
    } else if (effectiveScope === "due") {
      filters.push(lte(studyRecords.nextReviewAt, new Date()));
    } else if (effectiveScope === "unanswered") {
      filters.push(isNull(studyRecords.isCorrect));
    }

    if (status === "unanswered") {
      filters.push(isNull(studyRecords.isCorrect));
    } else if (status === "wrong") {
      filters.push(eq(studyRecords.isCorrect, false));
    } else if (status === "correct") {
      filters.push(eq(studyRecords.isCorrect, true));
    }

    if (dryRun) {
      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(questions)
        .leftJoin(
          studyRecords,
          and(eq(studyRecords.targetType, "question"), eq(studyRecords.targetId, questions.id)),
        )
        .where(filters.length > 0 ? and(...filters) : undefined);

      return NextResponse.json({ totalCount: countRow?.count ?? 0 });
    }

    const useCursor = mode !== "mock" && sort === "recent";
    const useOffset = mode !== "mock" && sort !== "recent" && sort !== "random";
    const offset = useOffset ? parseOffsetCursor(searchParams.get("cursor")) : 0;

    if (useCursor && cursor) {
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
        parentQuestionId: questions.parentQuestionId,
        derivationType: questions.derivationType,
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
        resolvedMistake: studyRecords.resolvedMistake,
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

    const difficultyOrder = sql`case ${questions.difficulty} when 'easy' then 1 when 'medium' then 2 else 3 end`;

    let rows;
    if (mode === "mock" || sort === "random") {
      rows = await baseQuery.orderBy(sql`random()`).limit(mode === "mock" ? limit : MAX_LIMIT);
    } else if (sort === "wrong_desc") {
      rows = await baseQuery
        .orderBy(
          desc(sql`coalesce(${studyRecords.wrongCount}, 0)`),
          desc(questions.updatedAt),
          desc(questions.id),
        )
        .limit(limit + 1)
        .offset(offset);
    } else if (sort === "difficulty_desc") {
      rows = await baseQuery
        .orderBy(desc(difficultyOrder), desc(questions.updatedAt), desc(questions.id))
        .limit(limit + 1)
        .offset(offset);
    } else if (sort === "difficulty_asc") {
      rows = await baseQuery
        .orderBy(asc(difficultyOrder), desc(questions.updatedAt), desc(questions.id))
        .limit(limit + 1)
        .offset(offset);
    } else {
      rows = await baseQuery
        .orderBy(desc(questions.updatedAt), desc(questions.id))
        .limit(limit + 1);
    }

    const hasMore = (useCursor || useOffset) && rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;

    // Batch count derived child questions for displayed items
    const ids = sliced.map((r) => r.id);
    const derivedCountsMap = new Map<number, number>();
    if (ids.length > 0) {
      const childRows = await db
        .select({
          parentId: questions.parentQuestionId,
          count: sql<number>`count(*)::int`,
        })
        .from(questions)
        .where(inArray(questions.parentQuestionId, ids))
        .groupBy(questions.parentQuestionId);

      for (const c of childRows) {
        if (c.parentId) derivedCountsMap.set(c.parentId, c.count);
      }
    }

    const items = sliced.map((row) => ({
      id: row.id,
      slug: row.slug,
      courseId: row.courseId,
      parentQuestionId: row.parentQuestionId ?? null,
      derivationType: row.derivationType || "",
      derivedCount: derivedCountsMap.get(row.id) ?? 0,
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
        resolvedMistake: row.resolvedMistake ?? false,
        mistakeReason: row.mistakeReason ?? null,
        reviewStage: row.reviewStage ?? 0,
        nextReviewAt: row.nextReviewAt ?? null,
      },
    }));

    const last = sliced[sliced.length - 1];
    const nextCursor = hasMore
      ? useOffset
        ? `offset::${offset + limit}`
        : last
          ? `${new Date(last.updatedAt).toISOString()}::${last.id}`
          : null
      : null;

    return NextResponse.json({ items, nextCursor });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load questions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const body = (await request.json()) as {
      rawMd?: string;
      courseId?: number | null;
      parentQuestionId?: number | null;
      derivationType?: string;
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
      parentQuestionId?: number | null;
      derivationType?: string;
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
        parentQuestionId:
          typeof body.parentQuestionId === "number"
            ? body.parentQuestionId
            : parsed.parentQuestionId ?? null,
        derivationType: body.derivationType?.trim() || parsed.derivationType || "",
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
        parentQuestionId: typeof body.parentQuestionId === "number" ? body.parentQuestionId : null,
        derivationType: body.derivationType?.trim() || "",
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
    let slug =
      data.slug || slugifyTitle(extractMarkdownSummary(data.stemMd, 32), "q");
    if (data.slug) {
      const [dupSlug] = await db
        .select({ id: questions.id })
        .from(questions)
        .where(eq(questions.slug, slug))
        .limit(1);
      if (dupSlug) {
        slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      }
    }

    const [created] = await db
      .insert(questions)
      .values({
        slug,
        courseId: typeof body.courseId === "number" ? body.courseId : null,
        parentQuestionId: data.parentQuestionId ?? null,
        derivationType: data.derivationType ?? "",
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
