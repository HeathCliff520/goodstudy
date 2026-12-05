import matter from "gray-matter";

export type NoteDifficulty = "easy" | "medium" | "hard";
export type ContentType = "note" | "course" | "question";

export interface DocumentMetadata {
  title: string;
  type: ContentType;
  subject: string;
  stage: string;
  chapter: string;
  difficulty: NoteDifficulty;
  tags: string[];
  source?: string;
  year?: number;
  order?: number;
  [key: string]: unknown;
}

export interface ParsedDocument {
  metadata: DocumentMetadata;
  body: string;
  raw: string;
}

export const DEFAULT_METADATA: DocumentMetadata = {
  title: "未命名理工科笔记",
  type: "note",
  subject: "高等数学",
  stage: "强化",
  chapter: "",
  difficulty: "medium",
  tags: [],
};

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item).trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeDifficulty(value: unknown): NoteDifficulty {
  if (value === "easy" || value === "medium" || value === "hard") {
    return value;
  }
  return "medium";
}

function normalizeType(value: unknown): ContentType {
  if (value === "note" || value === "course" || value === "question") {
    return value;
  }
  return "note";
}

/**
 * Parses a raw Markdown string (with optional YAML Frontmatter) into structured
 * metadata + Markdown body while preserving unknown custom Frontmatter keys.
 */
export function parseMarkdownDocument(raw: string): ParsedDocument {
  try {
    const parsed = matter(raw);
    const data = (parsed.data ?? {}) as Record<string, unknown>;

    const metadata: DocumentMetadata = {
      ...data,
      title: typeof data.title === "string" && data.title.trim() ? data.title : DEFAULT_METADATA.title,
      type: normalizeType(data.type),
      subject: typeof data.subject === "string" && data.subject.trim() ? data.subject : DEFAULT_METADATA.subject,
      stage: typeof data.stage === "string" && data.stage.trim() ? data.stage : DEFAULT_METADATA.stage,
      chapter: typeof data.chapter === "string" ? data.chapter : "",
      difficulty: normalizeDifficulty(data.difficulty),
      tags: normalizeTags(data.tags),
    };

    if (typeof data.source === "string") {
      metadata.source = data.source;
    }
    if (typeof data.year === "number") {
      metadata.year = data.year;
    }
    if (typeof data.order === "number") {
      metadata.order = data.order;
    }

    return {
      metadata,
      body: parsed.content,
      raw,
    };
  } catch {
    // Graceful fallback when the user is mid-typing invalid YAML frontmatter
    return {
      metadata: { ...DEFAULT_METADATA },
      body: raw,
      raw,
    };
  }
}

/**
 * Updates or injects YAML Frontmatter into a raw Markdown document.
 */
export function serializeMarkdownDocument(metadata: DocumentMetadata, body: string): string {
  const cleanMeta: Record<string, unknown> = { ...metadata };

  // Remove empty optional fields to keep frontmatter concise
  for (const key of ["chapter", "source"] as const) {
    if (!cleanMeta[key]) {
      delete cleanMeta[key];
    }
  }
  if (cleanMeta.year === undefined || Number.isNaN(cleanMeta.year)) {
    delete cleanMeta.year;
  }
  if (cleanMeta.order === undefined || Number.isNaN(cleanMeta.order)) {
    delete cleanMeta.order;
  }

  return matter.stringify(body.replace(/^\r?\n/, ""), cleanMeta);
}

const BARE_MATH_ENV_RE =
  /\\begin\{(aligned|align\*?|equation\*?|gather\*?|cases|dcases|bmatrix|pmatrix|vmatrix|Vmatrix|matrix|array|split)\}([\s\S]*?)\\end\{\1\}/g;

function normalizeNonCodeMathSegment(segment: string): string {
  // 1. Convert \[...\] (preserving optional leading blockquote `> ` prefix)
  let out = segment.replace(
    /^([ \t]*(?:>[ \t]*)*)\\\[([\s\S]*?)\\\]/gm,
    (_m, quotePrefix: string, expr: string) => {
      const innerLines = expr.trim().split(/\r?\n/);
      if (quotePrefix.trim()) {
        return [
          `${quotePrefix}$$`,
          ...innerLines.map((l) => `${quotePrefix}${l}`),
          `${quotePrefix}$$`,
        ].join("\n");
      }
      return `\n$$\n${expr.trim()}\n$$\n`;
    },
  );
  out = out.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_match, expr: string) => `\n$$\n${expr.trim()}\n$$\n`,
  );

  // 2. Convert \(...\) including multiline expressions
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_match, expr: string) => `$${expr.trim()}$`);

  // 3. Protect already-delimited $$...$$ and $...$ spans while wrapping bare \begin{...}...\end{...}
  const mathTokenRe = /(\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n\\])+\$)/g;
  const parts = out.split(mathTokenRe);
  out = parts
    .map((part, idx) => {
      if (idx % 2 === 1) {
        // Normalize inline $$...$$ embedded inside a sentence
        if (part.startsWith("$$") && part.endsWith("$$")) {
          const inner = part.slice(2, -2).trim();
          const isMultilineOrEnv =
            inner.includes("\n") || /\\begin\{|\\\\/.test(inner);
          if (!isMultilineOrEnv) {
            // Check if this $$...$$ is sitting inline with text on the same line
            const prevChar = parts[idx - 1]?.slice(-1) ?? "";
            const nextChar = parts[idx + 1]?.[0] ?? "";
            const inlineWithText =
              (prevChar && prevChar !== "\n" && prevChar !== ">" && !/^\s$/.test(prevChar)) ||
              (nextChar && nextChar !== "\n" && !/^\s$/.test(nextChar));
            // Also check same line non-whitespace in prev/next segments
            const prevLineText = (parts[idx - 1] ?? "").split(/\r?\n/).pop()?.trim() ?? "";
            const nextLineText = (parts[idx + 1] ?? "").split(/\r?\n/)[0]?.trim() ?? "";
            if (inlineWithText || (prevLineText && !/^>+$/.test(prevLineText)) || nextLineText) {
              return `$\\displaystyle ${inner}$`;
            }
          }
          if (isMultilineOrEnv) {
            const prevLineText = (parts[idx - 1] ?? "").split(/\r?\n/).pop()?.trim() ?? "";
            const nextLineText = (parts[idx + 1] ?? "").split(/\r?\n/)[0]?.trim() ?? "";
            if ((prevLineText && !/^>+$/.test(prevLineText)) || nextLineText) {
              return `\n$$\n${inner}\n$$\n`;
            }
          }
        }
        return part;
      }

      // Outside math delimiters: wrap bare \begin{env}...\end{env} in $$...$$
      return part.replace(
        BARE_MATH_ENV_RE,
        (fullMatch) => `\n$$\n${fullMatch.trim()}\n$$\n`,
      );
    })
    .join("");

  return out;
}

/**
 * Normalizes \(...\), \[...\], bare LaTeX environments, and inline $$...$$
 * outside fenced/inline code so remark-math + KaTeX renders all STEM formulas cleanly.
 */
export function normalizeMathDelimiters(markdown: string): string {
  if (!markdown) return "";
  // Split by fenced code blocks (``` or ~~~) or inline backtick code spans
  const segments = markdown.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g);

  return segments
    .map((segment, index) => {
      // Odd indices are code blocks / inline code — keep untouched
      if (index % 2 === 1) {
        return segment;
      }
      return normalizeNonCodeMathSegment(segment);
    })
    .join("");
}

/**
 * Deterministic lightweight hash for client/server content deduplication.
 */
export function computeContentHash(content: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < content.length; i++) {
    const ch = content.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
