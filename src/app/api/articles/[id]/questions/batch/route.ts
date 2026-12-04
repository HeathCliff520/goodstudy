import { eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses, questions } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import { computeContentHash } from "@/lib/markdown";
import { parseQuestionMarkdown } from "@/lib/questions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const articleId = Number(id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return NextResponse.json({ error: "无效的笔记 ID" }, { status: 400 });
    }

    const body = (await request.json()) as {
      pointTitle?: string;
      items?: Array<{
        rawMd: string;
        relatedPoint?: string;
      }>;
    };

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "请至少选择一道要入库的题目" }, { status: 400 });
    }

    const db = getDb();
    const [article] = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        courseId: articles.courseId,
        title: articles.title,
        frontmatter: articles.frontmatter,
        courseSubject: courses.subject,
      })
      .from(articles)
      .leftJoin(courses, eq(articles.courseId, courses.id))
      .where(eq(articles.id, articleId))
      .limit(1);

    if (!article) {
      return NextResponse.json({ error: "笔记不存在" }, { status: 404 });
    }

    const defaultSubject =
      article.courseSubject ||
      (typeof article.frontmatter?.subject === "string" && article.frontmatter.subject.trim()
        ? article.frontmatter.subject.trim()
        : "高等数学");

    const fallbackPoint = (body.pointTitle || "").trim();

    const prepared = rawItems
      .map((item) => {
        const rawMd = typeof item.rawMd === "string" ? item.rawMd.trim() : "";
        if (!rawMd) return null;
        const parsed = parseQuestionMarkdown(rawMd);
        if (!parsed.stemMd.trim()) return null;

        const relatedSlugs = Array.from(
          new Set([...parsed.relatedArticleSlugs, article.slug].filter(Boolean)),
        );
        const relatedPoint =
          (item.relatedPoint || "").trim() || parsed.relatedPoint || fallbackPoint;

        const source =
          parsed.source ||
          (relatedPoint
            ? `笔记逐点命题 · ${article.title} / ${relatedPoint}`
            : `笔记自动命题 · ${article.title}`);

        return {
          ...parsed,
          subject: parsed.subject || defaultSubject,
          source,
          relatedArticleSlugs: relatedSlugs,
          relatedPoint,
          contentHash: computeContentHash(rawMd),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (prepared.length === 0) {
      return NextResponse.json({ error: "未解析到有效题目内容" }, { status: 400 });
    }

    // Deduplicate against existing DB hashes
    const hashes = prepared.map((p) => p.contentHash);
    const existing = await db
      .select({ contentHash: questions.contentHash })
      .from(questions)
      .where(inArray(questions.contentHash, hashes));
    const existingSet = new Set(existing.map((e) => e.contentHash));

    const createdIds: number[] = [];
    let skippedCount = 0;

    for (const item of prepared) {
      if (existingSet.has(item.contentHash)) {
        skippedCount += 1;
        continue;
      }

      const slug = item.slug || slugifyTitle(extractMarkdownSummary(item.stemMd, 32), "q");
      const [inserted] = await db
        .insert(questions)
        .values({
          slug,
          courseId: article.courseId ?? null,
          questionType: item.questionType,
          subject: item.subject,
          source: item.source,
          year: item.year,
          stemMd: item.stemMd,
          optionsJson: item.optionsJson,
          answerJson: item.answerJson,
          solutionsMd: item.solutionsMd,
          rubricJson: item.rubricJson,
          pitfallsMd: item.pitfallsMd,
          difficulty: item.difficulty,
          tags: item.tags,
          relatedArticleSlugs: item.relatedArticleSlugs,
          relatedPoint: item.relatedPoint,
          contentHash: item.contentHash,
          updatedAt: new Date(),
        })
        .returning({ id: questions.id });

      if (inserted) {
        createdIds.push(inserted.id);
        existingSet.add(item.contentHash);
      }
    }

    return NextResponse.json(
      {
        createdCount: createdIds.length,
        skippedCount,
        createdIds,
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "批量入库失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
