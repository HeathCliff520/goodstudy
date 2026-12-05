import { inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { ensureQuestionSchemaExtensions } from "@/db/ensure-schema";
import { type QuestionOption, questions, type RubricStep } from "@/db/schema";
import { extractMarkdownSummary, slugifyTitle } from "@/lib/content-helpers";
import { computeContentHash, normalizeMathDelimiters } from "@/lib/markdown";
import { buildQuestionMarkdown, parseQuestionMarkdown } from "@/lib/questions";

interface BulkQuestionInputItem {
  rawMd?: string;
  slug?: string;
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
}

export async function POST(request: NextRequest) {
  try {
    await ensureQuestionSchemaExtensions();
    const body = (await request.json()) as {
      items?: BulkQuestionInputItem[];
      duplicatePolicy?: "skip" | "keep_both";
      defaultSubject?: string;
      defaultSource?: string;
      parentQuestionId?: number | null;
      derivationType?: string;
    };

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "请至少提供一道要入库的题目" }, { status: 400 });
    }

    const policy = body.duplicatePolicy === "keep_both" ? "keep_both" : "skip";
    const defaultSubject = body.defaultSubject?.trim() || "高等数学";
    const defaultSource = body.defaultSource?.trim() || "";

    const prepared = rawItems
      .map((item) => {
        if (typeof item.rawMd === "string" && item.rawMd.trim()) {
          const parsed = parseQuestionMarkdown(item.rawMd);
          if (!parsed.stemMd.trim()) return null;
          const parentQuestionId =
            item.parentQuestionId ?? body.parentQuestionId ?? parsed.parentQuestionId ?? null;
          const derivationType =
            item.derivationType?.trim() ||
            body.derivationType?.trim() ||
            parsed.derivationType ||
            "";
          return {
            ...parsed,
            subject: parsed.subject || defaultSubject,
            source: parsed.source || defaultSource,
            parentQuestionId,
            derivationType,
            courseId: typeof item.courseId === "number" ? item.courseId : null,
            contentHash: computeContentHash(item.rawMd.trim()),
          };
        }

        const stemMd = normalizeMathDelimiters((item.stemMd ?? "").trim());
        if (!stemMd) return null;
        const solutionsMd = normalizeMathDelimiters((item.solutionsMd ?? "").trim());
        const pitfallsMd = normalizeMathDelimiters((item.pitfallsMd ?? "").trim());
        const difficulty =
          item.difficulty === "easy" || item.difficulty === "hard" ? item.difficulty : "medium";
        const questionType = item.questionType?.trim() || "single_choice";
        const subject = item.subject?.trim() || defaultSubject;
        const source = item.source?.trim() || defaultSource;
        const tags = Array.isArray(item.tags) ? item.tags.map((t) => t.trim()).filter(Boolean) : [];
        const parentQuestionId = item.parentQuestionId ?? body.parentQuestionId ?? null;
        const derivationType = item.derivationType?.trim() || body.derivationType?.trim() || "";
        const relatedArticleSlugs = Array.isArray(item.relatedArticleSlugs)
          ? item.relatedArticleSlugs
          : [];
        const relatedPoint = item.relatedPoint?.trim() || "";

        const canonicalMd = buildQuestionMarkdown({
          slug: item.slug,
          parentQuestionId,
          derivationType,
          questionType,
          subject,
          source,
          year: item.year ?? null,
          difficulty,
          tags,
          relatedArticleSlugs,
          relatedPoint,
          optionsJson: item.optionsJson ?? null,
          answerJson: item.answerJson ?? null,
          rubricJson: item.rubricJson ?? null,
          stemMd,
          solutionsMd,
          pitfallsMd,
        });

        return {
          slug: item.slug,
          parentQuestionId,
          derivationType,
          questionType,
          subject,
          source,
          year: typeof item.year === "number" ? item.year : null,
          difficulty,
          tags,
          relatedArticleSlugs,
          relatedPoint,
          optionsJson: item.optionsJson ?? null,
          answerJson: item.answerJson ?? null,
          rubricJson: item.rubricJson ?? null,
          stemMd,
          solutionsMd,
          pitfallsMd,
          courseId: typeof item.courseId === "number" ? item.courseId : null,
          contentHash: computeContentHash(canonicalMd),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (prepared.length === 0) {
      return NextResponse.json({ error: "未解析到有效题目内容" }, { status: 400 });
    }

    const db = getDb();
    const hashes = prepared.map((p) => p.contentHash);
    const existing = await db
      .select({ contentHash: questions.contentHash })
      .from(questions)
      .where(inArray(questions.contentHash, hashes));
    const existingSet = new Set(existing.map((e) => e.contentHash));

    const createdIds: number[] = [];
    let skippedCount = 0;

    for (const item of prepared) {
      if (policy === "skip" && existingSet.has(item.contentHash)) {
        skippedCount += 1;
        continue;
      }

      const slug =
        policy === "keep_both" || !item.slug
          ? slugifyTitle(extractMarkdownSummary(item.stemMd, 32), "q")
          : item.slug;

      const [inserted] = await db
        .insert(questions)
        .values({
          slug,
          courseId: item.courseId,
          parentQuestionId: item.parentQuestionId,
          derivationType: item.derivationType,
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
        .onConflictDoNothing({ target: questions.slug })
        .returning({ id: questions.id });

      if (inserted) {
        createdIds.push(inserted.id);
        existingSet.add(item.contentHash);
      } else {
        skippedCount += 1;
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
