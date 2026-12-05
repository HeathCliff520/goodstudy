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

export const DERIVATION_TYPES = [
  { value: "variant", label: "同核变式", desc: "考点与方法一致，变换条件、数值或设问角度" },
  { value: "harder", label: "压轴进阶", desc: "增加隐含条件、跨考点综合或提高推导深度" },
  { value: "prerequisite", label: "前置铺垫", desc: "拆解前置概念、基础定理或子结论巩固" },
  { value: "reverse", label: "逆向/反例", desc: "从结论反推条件、构造反例陷阱或易混辨析" },
  { value: "multi_step", label: "关联综合", desc: "串联相近章节考点形成多小问或综合延伸" },
  { value: "manual", label: "手动衍生", desc: "人工关联或改编的拓展题目" },
] as const;

export type DerivationType = (typeof DERIVATION_TYPES)[number]["value"];

export function getDerivationTypeLabel(type: string): string {
  return DERIVATION_TYPES.find((d) => d.value === type)?.label ?? type;
}

export interface ParsedQuestionInput {
  slug?: string;
  parentQuestionId?: number | null;
  derivationType?: string;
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

  const rawParentId = Number(data.parent_id ?? data.parentQuestionId);
  const parentQuestionId =
    Number.isInteger(rawParentId) && rawParentId > 0 ? rawParentId : null;
  const derivationType =
    typeof data.derivation_type === "string"
      ? data.derivation_type.trim()
      : typeof data.derivationType === "string"
        ? data.derivationType.trim()
        : "";

  return {
    slug: typeof data.id === "string" && data.id.trim() ? data.id.trim() : undefined,
    parentQuestionId,
    derivationType,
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
 * Serializes structured question data into canonical YAML Frontmatter + Markdown body.
 */
export function buildQuestionMarkdown(params: {
  slug?: string;
  parentQuestionId?: number | null;
  derivationType?: string;
  questionType: QuestionType | string;
  subject: string;
  source?: string;
  year?: number | null;
  difficulty: "easy" | "medium" | "hard" | string;
  tags: string[];
  relatedArticleSlugs?: string[];
  relatedPoint?: string;
  optionsJson?: QuestionOption[] | null;
  answerJson?: unknown;
  rubricJson?: RubricStep[] | null;
  stemMd: string;
  solutionsMd?: string;
  pitfallsMd?: string;
}): string {
  const meta: Record<string, unknown> = {
    type: params.questionType,
    subject: params.subject || "高等数学",
    difficulty: params.difficulty || "medium",
    tags: params.tags ?? [],
  };

  if (params.slug) meta.id = params.slug;
  if (params.parentQuestionId) meta.parent_id = params.parentQuestionId;
  if (params.derivationType) meta.derivation_type = params.derivationType;
  if (params.source?.trim()) meta.source = params.source.trim();
  if (typeof params.year === "number" && Number.isFinite(params.year)) meta.year = params.year;
  if (params.relatedArticleSlugs && params.relatedArticleSlugs.length > 0) {
    meta.related_notes = params.relatedArticleSlugs;
  }
  if (params.relatedPoint?.trim()) {
    meta.related_point = params.relatedPoint.trim();
  }
  if (params.optionsJson && params.optionsJson.length > 0) {
    meta.options = params.optionsJson;
  }
  if (params.answerJson !== null && params.answerJson !== undefined && params.answerJson !== "") {
    meta.answer = params.answerJson;
  }
  if (params.rubricJson && params.rubricJson.length > 0) {
    meta.rubric = params.rubricJson;
  }

  const bodyParts = [(params.stemMd || "").trim()];
  if (params.solutionsMd?.trim()) {
    const sol = params.solutionsMd.trim();
    if (/<!--\s*(?:solution|explanation)/i.test(sol)) {
      bodyParts.push(sol);
    } else {
      const headingMatch = /^###\s+([^\r\n]+)(?:\r?\n|$)/.exec(sol);
      if (headingMatch) {
        const headingTitle = headingMatch[1].trim();
        const restSol = sol.slice(headingMatch[0].length).trim();
        const marker =
          headingTitle === "参考解析"
            ? "<!-- solution -->"
            : `<!-- solution: ${headingTitle} -->`;
        bodyParts.push(restSol ? `${marker}\n\n${restSol}` : marker);
      } else {
        bodyParts.push(`<!-- solution: 参考解析 -->\n\n${sol}`);
      }
    }
  }
  if (params.pitfallsMd?.trim()) {
    bodyParts.push(`<!-- pitfalls -->\n\n${params.pitfallsMd.trim()}`);
  }

  return matter.stringify(bodyParts.filter(Boolean).join("\n\n"), meta).trim();
}

export function hasUnbalancedMath(text: string): boolean {
  const withoutCode = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`]*`/g, "");
  const withoutBlocks = withoutCode.replace(/\$\$[\s\S]*?\$\$/g, "");
  if (withoutBlocks.includes("$$")) return true;
  const singles = withoutBlocks.match(/(?<!\\)\$/g);
  return Boolean(singles && singles.length % 2 !== 0);
}

/**
 * Splits bulk Markdown / multi-frontmatter text into individual question chunks.
 */
export function splitBulkMarkdownChunks(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Explicit delimiter: === or ---next--- or ---question---
  if (/^\s*(?:={3,}|---(?:next|question)---)\s*$/m.test(trimmed)) {
    return trimmed
      .split(/^\s*(?:={3,}|---(?:next|question)---)\s*$/m)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  // 2. Multiple YAML frontmatter blocks (each starting with --- on its own line followed by key: value)
  const fmStarts = [...trimmed.matchAll(/(?:^|\n)(---\r?\n[a-zA-Z0-9_]+\s*:)/g)];
  if (fmStarts.length > 1) {
    const chunks: string[] = [];
    for (let i = 0; i < fmStarts.length; i++) {
      const startIdx = fmStarts[i].index! + (fmStarts[i][0].startsWith("\n") ? 1 : 0);
      const endIdx = i + 1 < fmStarts.length ? fmStarts[i + 1].index! : trimmed.length;
      const chunk = trimmed.slice(startIdx, endIdx).trim();
      if (chunk) chunks.push(chunk);
    }
    return chunks;
  }

  return [trimmed];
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
