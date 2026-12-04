import matter from "gray-matter";
import type { QuestionOption, RubricStep } from "@/db/schema";

export const QUESTION_TYPES = [
  { value: "single_choice", label: "单选题", objective: true },
  { value: "multiple_choice", label: "多选题", objective: true },
  { value: "true_false", label: "判断题", objective: true },
  { value: "fill_blank", label: "填空题", objective: true },
  { value: "calculation", label: "计算题", objective: false },
  { value: "proof", label: "证明题", objective: false },
  { value: "algorithm", label: "算法/代码题", objective: false },
  { value: "composite", label: "综合大题", objective: false },
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number]["value"];

export const MISTAKE_REASONS = [
  { value: "concept", label: "概念盲区" },
  { value: "calculation", label: "计算失误" },
  { value: "stuck", label: "思路卡壳" },
  { value: "boundary", label: "边界遗漏" },
  { value: "timeout", label: "超时未完成" },
] as const;

export type MistakeReason = (typeof MISTAKE_REASONS)[number]["value"];

export interface ParsedQuestionInput {
  slug?: string;
  questionType: QuestionType;
  subject: string;
  source: string;
  year: number | null;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  relatedArticleSlugs: string[];
  relatedPoint: string;
  optionsJson: QuestionOption[] | null;
  answerJson: unknown;
  rubricJson: RubricStep[] | null;
  stemMd: string;
  solutionsMd: string;
  pitfallsMd: string;
}

const VALID_TYPES = new Set<string>(QUESTION_TYPES.map((t) => t.value));

export function isObjectiveQuestion(type: string): boolean {
  const found = QUESTION_TYPES.find((t) => t.value === type);
  return found ? found.objective : false;
}

export function getQuestionTypeLabel(type: string): string {
  return QUESTION_TYPES.find((t) => t.value === type)?.label ?? type;
}

/**
 * Splits a Markdown question body into stem, solutions, and pitfalls sections
 * using HTML comment markers: <!-- solution: ... -->, <!-- explanation -->, <!-- pitfalls -->.
 */
export function splitQuestionSections(body: string): {
  stemMd: string;
  solutionsMd: string;
  pitfallsMd: string;
} {
  const pitfallsMarker = /<!--\s*pitfalls\s*-->/i;
  const pitfallsMatch = pitfallsMarker.exec(body);

  let mainPart = body;
  let pitfallsMd = "";

  if (pitfallsMatch) {
    mainPart = body.slice(0, pitfallsMatch.index);
    pitfallsMd = body.slice(pitfallsMatch.index + pitfallsMatch[0].length).trim();
  }

  const solutionMarker = /<!--\s*(?:solution(?::\s*([^>]+?))?|explanation)\s*-->/i;
  const firstSolMatch = solutionMarker.exec(mainPart);

  if (!firstSolMatch) {
    return {
      stemMd: mainPart.trim(),
      solutionsMd: "",
      pitfallsMd,
    };
  }

  const stemMd = mainPart.slice(0, firstSolMatch.index).trim();
  const rawSolutions = mainPart.slice(firstSolMatch.index);

  // Convert <!-- solution: Title --> comments into readable Markdown subheadings
  const solutionsMd = rawSolutions
    .replace(
      /<!--\s*solution:\s*([^>]+?)\s*-->/gi,
      (_m, title: string) => `\n### ${title.trim()}\n`,
    )
    .replace(/<!--\s*(?:solution|explanation)\s*-->/gi, "\n### 参考解析\n")
    .trim();

  return {
    stemMd,
    solutionsMd,
    pitfallsMd,
  };
}

export function parseQuestionMarkdown(raw: string): ParsedQuestionInput {
  const parsed = matter(raw);
  const data = (parsed.data ?? {}) as Record<string, unknown>;
  const sections = splitQuestionSections(parsed.content);

  const rawType = typeof data.type === "string" ? data.type.trim() : "single_choice";
  const questionType: QuestionType = VALID_TYPES.has(rawType)
    ? (rawType as QuestionType)
    : "single_choice";

  const difficulty =
    data.difficulty === "easy" || data.difficulty === "hard" ? data.difficulty : "medium";

  const tags = Array.isArray(data.tags)
    ? data.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const relatedArticleSlugs = Array.isArray(data.related_notes)
    ? data.related_notes.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const relatedPoint =
    typeof data.related_point === "string" ? data.related_point.trim() : "";

  const optionsJson: QuestionOption[] | null = Array.isArray(data.options)
    ? data.options
        .map((opt) => {
          if (opt && typeof opt === "object") {
            const rec = opt as Record<string, unknown>;
            return {
              key: String(rec.key ?? "").trim(),
              text: String(rec.text ?? "").trim(),
            };
          }
          return null;
        })
        .filter((opt): opt is QuestionOption => Boolean(opt && opt.key))
    : null;

  const rubricJson: RubricStep[] | null = Array.isArray(data.rubric)
    ? data.rubric
        .map((item) => {
          if (item && typeof item === "object") {
            const rec = item as Record<string, unknown>;
            return {
              step: String(rec.step ?? "").trim(),
              score: Number(rec.score ?? 1) || 1,
            };
          }
          return null;
        })
        .filter((item): item is RubricStep => Boolean(item && item.step))
    : null;

  return {
    slug: typeof data.id === "string" && data.id.trim() ? data.id.trim() : undefined,
    questionType,
    subject: typeof data.subject === "string" && data.subject.trim() ? data.subject.trim() : "高等数学",
    source: typeof data.source === "string" ? data.source.trim() : "",
    year: typeof data.year === "number" ? data.year : null,
    difficulty,
    tags,
    relatedArticleSlugs,
    relatedPoint,
    optionsJson,
    answerJson: data.answer ?? null,
    rubricJson,
    stemMd: sections.stemMd,
    solutionsMd: sections.solutionsMd,
    pitfallsMd: sections.pitfallsMd,
  };
}

/**
 * Evaluates objective answers cleanly across single/multiple/true-false/fill-blank.
 */
export function gradeObjectiveAnswer(
  questionType: string,
  expected: unknown,
  submitted: unknown,
): boolean | null {
  if (expected === null || expected === undefined) return null;

  if (questionType === "multiple_choice") {
    const expArr = (Array.isArray(expected) ? expected : [expected])
      .map((x) => String(x).trim().toUpperCase())
      .filter(Boolean)
      .sort();
    const subArr = (Array.isArray(submitted) ? submitted : [submitted])
      .map((x) => String(x).trim().toUpperCase())
      .filter(Boolean)
      .sort();
    if (expArr.length === 0 || expArr.length !== subArr.length) return false;
    return expArr.every((val, idx) => val === subArr[idx]);
  }

  if (questionType === "single_choice" || questionType === "true_false") {
    return (
      String(expected).trim().toUpperCase() ===
      String(submitted ?? "").trim().toUpperCase()
    );
  }

  if (questionType === "fill_blank") {
    const normalize = (val: unknown) =>
      String(val ?? "")
        .trim()
        .replace(/\s+/g, "")
        .toLowerCase();
    if (Array.isArray(expected)) {
      return expected.some((candidate) => normalize(candidate) === normalize(submitted));
    }
    return normalize(expected) === normalize(submitted);
  }

  return null;
}

const REVIEW_INTERVAL_DAYS = [1, 2, 4, 7, 15, 30];

/**
 * Computes next spaced-repetition review timestamp based on current stage and outcome.
 */
export function computeNextReview(
  currentStage: number,
  isCorrect: boolean,
  now = new Date(),
): { nextStage: number; nextReviewAt: Date } {
  const nextStage = isCorrect ? Math.min(currentStage + 1, REVIEW_INTERVAL_DAYS.length) : 0;
  const days = isCorrect
    ? REVIEW_INTERVAL_DAYS[Math.max(0, Math.min(nextStage - 1, REVIEW_INTERVAL_DAYS.length - 1))]
    : 1;

  const nextReviewAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return { nextStage, nextReviewAt };
}
