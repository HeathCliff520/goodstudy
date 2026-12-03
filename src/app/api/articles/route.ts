import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import { parseMarkdownDocument } from "@/lib/markdown";
import { normalizeFullMarkdownDocument } from "@/lib/markdown-normalizer";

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
    const courseIdParam = searchParams.get("courseId");
    const chapterParam = searchParams.get("chapter");
    const subject = searchParams.get("subject")?.trim();
    const stage = searchParams.get("stage")?.trim();
    const difficulty = searchParams.get("difficulty")?.trim();
    const tag = searchParams.get("tag")?.trim();
    const completedParam = searchParams.get("completed");
    const cursor = parseCursor(searchParams.get("cursor"));

    const rawLimit = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, Math.floor(rawLimit)), MAX_LIMIT)
      : DEFAULT_LIMIT;

    const filters = [];

    if (courseIdParam) {
      const courseId = Number(courseIdParam);
      if (Number.isInteger(courseId) && courseId > 0) {
        filters.push(eq(articles.courseId, courseId));
      }
    }

    if (chapterParam !== null && chapterParam !== "") {
      if (chapterParam === "__none__") {
        filters.push(eq(articles.chapter, ""));
      } else {
        filters.push(eq(articles.chapter, chapterParam));
      }
    }

    if (subject) {
      filters.push(
        or(
          eq(courses.subject, subject),
          sql`${articles.frontmatter}->>'subject' = ${subject}`,
        ),
      );
    }

    if (stage) {
      filters.push(
        or(
          eq(courses.stage, stage),
          sql`${articles.frontmatter}->>'stage' = ${stage}`,
        ),
      );
    }

    if (difficulty && ["easy", "medium", "hard"].includes(difficulty)) {
      filters.push(eq(articles.difficulty, difficulty));
    }

    if (tag) {
      filters.push(sql`${tag} = any(${articles.tags})`);
    }

    if (completedParam === "true") {
      filters.push(eq(articles.isCompleted, true));
    } else if (completedParam === "false") {
      filters.push(eq(articles.isCompleted, false));
    }

    if (q) {
      const pattern = `%${q}%`;
      filters.push(
        or(
          sql`${articles.title} ilike ${pattern}`,
          sql`${articles.summary} ilike ${pattern}`,
          sql`${articles.chapter} ilike ${pattern}`,
          sql`${articles.contentMd} ilike ${pattern}`,
          sql`array_to_string(${articles.tags}, ' ') ilike ${pattern}`,
        ),
      );
    }

    if (cursor) {
      filters.push(
        or(
          lt(articles.updatedAt, cursor.updatedAt),
          and(eq(articles.updatedAt, cursor.updatedAt), lt(articles.id, cursor.id)),
        ),
      );
    }

    const rows = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        courseId: articles.courseId,
        chapter: articles.chapter,
        title: articles.title,
        summary: articles.summary,
        frontmatter: articles.frontmatter,
        tags: articles.tags,
        difficulty: articles.difficulty,
        sortOrder: articles.sortOrder,
        isCompleted: articles.isCompleted,
        updatedAt: articles.updatedAt,
        courseTitle: courses.title,
        courseSubject: courses.subject,
        courseStage: courses.stage,
      })
      .from(articles)
      .leftJoin(courses, eq(articles.courseId, courses.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(articles.updatedAt), desc(articles.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last
        ? `${new Date(last.updatedAt).toISOString()}::${last.id}`
        : null;

    return NextResponse.json({
      items,
      nextCursor,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load articles";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as {
      rawContent?: string;
      courseId?: number | null;
      isCompleted?: boolean;
      slug?: string;
    };

    const rawContent = payload.rawContent?.trim();
    if (!rawContent) {
      return NextResponse.json(
        { error: "笔记内容 (rawContent) 不能为空" },
        { status: 400 },
      );
    }

    const normalized = normalizeFullMarkdownDocument(rawContent);
    const parsed = parseMarkdownDocument(normalized.rawMd);
    const title = parsed.metadata.title.trim() || "未命名理工科笔记";
    const bodyMd = parsed.body.trim();
    const summary = extractMarkdownSummary(bodyMd);
    const slug = payload.slug?.trim() || slugifyTitle(title, "note");
    const contentHash = normalized.contentHash;

    const db = getDb();
    const [created] = await db
      .insert(articles)
      .values({
        slug,
        courseId: typeof payload.courseId === "number" ? payload.courseId : null,
        chapter: parsed.metadata.chapter || "",
        title,
        summary,
        contentMd: bodyMd,
        frontmatter: parsed.metadata,
        tags: parsed.metadata.tags,
        difficulty: parsed.metadata.difficulty,
        sortOrder: typeof parsed.metadata.order === "number" ? parsed.metadata.order : 0,
        contentHash,
        isCompleted: Boolean(payload.isCompleted),
        updatedAt: new Date(),
      })
      .returning();

    return NextResponse.json({ article: created }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save article";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
