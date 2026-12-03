import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { articles } from "@/db/schema";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  type DocumentMetadata,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "@/lib/markdown";
import { normalizeFullMarkdownDocument } from "@/lib/markdown-normalizer";

export async function POST() {
  try {
    const db = getDb();
    const rows = await db.select().from(articles);

    let updatedCount = 0;

    for (const row of rows) {
      const meta: DocumentMetadata = {
        ...(row.frontmatter ?? {}),
        title: row.title,
        type:
          row.frontmatter?.type === "course" || row.frontmatter?.type === "question"
            ? row.frontmatter.type
            : "note",
        subject:
          typeof row.frontmatter?.subject === "string"
            ? row.frontmatter.subject
            : "高等数学",
        stage:
          typeof row.frontmatter?.stage === "string" ? row.frontmatter.stage : "强化",
        chapter: row.chapter || "",
        difficulty:
          row.difficulty === "easy" || row.difficulty === "hard"
            ? row.difficulty
            : "medium",
        tags: row.tags ?? [],
      };

      const raw = serializeMarkdownDocument(meta, row.contentMd);
      const normalized = normalizeFullMarkdownDocument(raw);

      if (normalized.contentHash === row.contentHash) {
        continue;
      }

      const parsed = parseMarkdownDocument(normalized.rawMd);
      const bodyMd = parsed.body.trim();

      await db
        .update(articles)
        .set({
          title: parsed.metadata.title,
          chapter: parsed.metadata.chapter || "",
          summary: extractMarkdownSummary(bodyMd),
          contentMd: bodyMd,
          frontmatter: parsed.metadata,
          tags: parsed.metadata.tags,
          difficulty: parsed.metadata.difficulty,
          contentHash: normalized.contentHash,
          updatedAt: new Date(),
        })
        .where(eq(articles.id, row.id));

      updatedCount++;
    }

    return NextResponse.json({
      ok: true,
      scannedCount: rows.length,
      updatedCount,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "存量规范化失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
