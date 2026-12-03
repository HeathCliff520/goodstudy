import { and, asc, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses } from "@/db/schema";
import { slugifyTitle } from "@/lib/content-helpers";

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const subject = searchParams.get("subject")?.trim();
    const stage = searchParams.get("stage")?.trim();

    const filters = [];
    if (subject) filters.push(eq(courses.subject, subject));
    if (stage) filters.push(eq(courses.stage, stage));

    const rows = await db
      .select({
        id: courses.id,
        slug: courses.slug,
        subject: courses.subject,
        stage: courses.stage,
        title: courses.title,
        description: courses.description,
        sortOrder: courses.sortOrder,
        createdAt: courses.createdAt,
        articleCount: sql<number>`count(${articles.id})::int`,
        completedCount: sql<number>`coalesce(sum(case when ${articles.isCompleted} then 1 else 0 end), 0)::int`,
      })
      .from(courses)
      .leftJoin(articles, eq(articles.courseId, courses.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .groupBy(courses.id)
      .orderBy(asc(courses.sortOrder), asc(courses.id));

    const articleNodes = await db
      .select({
        id: articles.id,
        courseId: articles.courseId,
        chapter: articles.chapter,
        title: articles.title,
        isCompleted: articles.isCompleted,
      })
      .from(articles)
      .where(sql`${articles.courseId} is not null`)
      .orderBy(asc(articles.chapter), asc(articles.sortOrder), asc(articles.id));

    type ChapterNode = {
      chapter: string;
      articleCount: number;
      completedCount: number;
      notes: Array<{ id: number; title: string; isCompleted: boolean }>;
    };

    const chaptersByCourse = new Map<number, Map<string, ChapterNode>>();
    for (const art of articleNodes) {
      if (!art.courseId) continue;
      let chMap = chaptersByCourse.get(art.courseId);
      if (!chMap) {
        chMap = new Map<string, ChapterNode>();
        chaptersByCourse.set(art.courseId, chMap);
      }
      const chKey = art.chapter ?? "";
      let node = chMap.get(chKey);
      if (!node) {
        node = {
          chapter: chKey,
          articleCount: 0,
          completedCount: 0,
          notes: [],
        };
        chMap.set(chKey, node);
      }
      node.articleCount += 1;
      if (art.isCompleted) node.completedCount += 1;
      node.notes.push({
        id: art.id,
        title: art.title,
        isCompleted: art.isCompleted,
      });
    }

    const enriched = rows.map((row) => ({
      ...row,
      chapters: Array.from(chaptersByCourse.get(row.id)?.values() ?? []),
    }));

    return NextResponse.json({ courses: enriched });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load courses";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      subject?: string;
      stage?: string;
      title?: string;
      description?: string;
      sortOrder?: number;
      slug?: string;
    };

    const title = body.title?.trim();
    const subject = body.subject?.trim();

    if (!title || !subject) {
      return NextResponse.json(
        { error: "课程名称 (title) 与学科 (subject) 不能为空" },
        { status: 400 },
      );
    }

    const db = getDb();
    const slug = body.slug?.trim() || slugifyTitle(title, "course");

    const [created] = await db
      .insert(courses)
      .values({
        slug,
        subject,
        stage: body.stage?.trim() || "强化",
        title,
        description: body.description?.trim() || "",
        sortOrder: typeof body.sortOrder === "number" ? body.sortOrder : 0,
      })
      .returning();

    return NextResponse.json({ course: created }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create course";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
