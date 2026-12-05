import { asc } from "drizzle-orm";
import JSZip from "jszip";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles, courses, questions } from "@/db/schema";
import { serializeMarkdownDocument } from "@/lib/markdown";

function safeFileSegment(text: string): string {
  return text.replace(/[\\/:*?"<>|]/g, "-").trim() || "untitled";
}

export async function GET() {
  try {
    const db = getDb();
    const [courseRows, articleRows, questionRows] = await Promise.all([
      db.select().from(courses).orderBy(asc(courses.sortOrder), asc(courses.id)),
      db.select().from(articles).orderBy(asc(articles.id)),
      db.select().from(questions).orderBy(asc(questions.id)),
    ]);

    const zip = new JSZip();
    zip.file("courses.json", JSON.stringify(courseRows, null, 2));

    for (const art of articleRows) {
      const subject = safeFileSegment(
        typeof art.frontmatter?.subject === "string"
          ? art.frontmatter.subject
          : "未分类",
      );
      const md = serializeMarkdownDocument(
        {
          ...(art.frontmatter ?? {}),
          title: art.title,
          type: "note",
          subject,
          stage:
            typeof art.frontmatter?.stage === "string" ? art.frontmatter.stage : "强化",
          chapter: art.chapter,
          difficulty:
            art.difficulty === "easy" || art.difficulty === "hard"
              ? art.difficulty
              : "medium",
          tags: art.tags,
        },
        art.contentMd,
      );
      zip.file(`notes/${subject}/${safeFileSegment(art.slug)}.md`, md);
    }

    for (const q of questionRows) {
      const subject = safeFileSegment(q.subject || "未分类");
      const meta: Record<string, unknown> = {
        id: q.slug,
        parent_id: q.parentQuestionId ?? undefined,
        derivation_type: q.derivationType || undefined,
        type: q.questionType,
        subject: q.subject,
        source: q.source || undefined,
        year: q.year ?? undefined,
        difficulty: q.difficulty,
        tags: q.tags,
        related_notes: q.relatedArticleSlugs.length > 0 ? q.relatedArticleSlugs : undefined,
        related_point: q.relatedPoint || undefined,
        options: q.optionsJson ?? undefined,
        answer: q.answerJson ?? undefined,
        rubric: q.rubricJson ?? undefined,
      };
      for (const k of Object.keys(meta)) {
        if (meta[k] === undefined) delete meta[k];
      }

      const bodyParts = [q.stemMd];
      if (q.solutionsMd) {
        bodyParts.push(q.solutionsMd);
      }
      if (q.pitfallsMd) {
        bodyParts.push(`<!-- pitfalls -->\n\n${q.pitfallsMd}`);
      }

      const md = serializeMarkdownDocument(
        meta as Parameters<typeof serializeMarkdownDocument>[0],
        bodyParts.join("\n\n"),
      );
      zip.file(`questions/${subject}/${safeFileSegment(q.slug)}.md`, md);
    }

    const zipBuffer = await zip.generateAsync({ type: "uint8array" });
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new Response(zipBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="goodstudy-backup-${dateStamp}.zip"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "全库导出失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
