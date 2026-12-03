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

/**
 * Normalizes \(...\) and \[...\] math delimiters outside fenced/inline code
 * into $...$ and $$...$$ so remark-math renders pasted LaTeX/AI output cleanly.
 */
export function normalizeMathDelimiters(markdown: string): string {
  // Split by fenced code blocks (``` or ~~~) or inline backtick code spans
  const segments = markdown.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g);

  return segments
    .map((segment, index) => {
      // Odd indices are code blocks / inline code — keep untouched
      if (index % 2 === 1) {
        return segment;
      }
      return segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_match, expr: string) => `\n$$\n${expr.trim()}\n$$\n`)
        .replace(/\\\((.+?)\\\)/g, (_match, expr: string) => `$${expr.trim()}$`);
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
