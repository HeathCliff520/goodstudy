import {
  computeContentHash,
  normalizeMathDelimiters,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "./markdown";

const SUBJECT_ALIAS_MAP: Record<string, string> = {
  高数: "高等数学",
  高等数学一: "高等数学",
  数一: "高等数学",
  数二: "高等数学",
  线代: "线性代数",
  线性代数基础: "线性代数",
  概率: "概率论与数理统计",
  概率论: "概率论与数理统计",
  数理统计: "概率论与数理统计",
  数据结构与算法: "数据结构",
  ds: "数据结构",
  计组: "计算机组成原理",
  组成原理: "计算机组成原理",
  os: "操作系统",
  计网: "计算机网络",
  网络: "计算机网络",
};

export function normalizeSubjectAlias(rawSubject: string): string {
  const trimmed = rawSubject.trim();
  if (!trimmed) return "高等数学";
  const lower = trimmed.toLowerCase();
  return SUBJECT_ALIAS_MAP[trimmed] ?? SUBJECT_ALIAS_MAP[lower] ?? trimmed;
}

export interface CursorHeadingContext {
  currentHeadingLevel: number;
  currentHeadingText: string;
  remainingHeadingDepth: number;
  outline: string[];
}

/**
 * Extracts document heading outline and the active heading level right before cursor,
 * ignoring fenced code blocks (` ``` ` / `~~~`).
 */
export function getHeadingContextAtCursor(
  fullMarkdownBody: string,
  beforeCursorBody: string,
): CursorHeadingContext {
  const stripCode = (text: string) =>
    text.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, "");

  const outline: string[] = [];
  for (const line of stripCode(fullMarkdownBody).split(/\r?\n/)) {
    const m = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (m) {
      outline.push(`${m[1]} ${m[2].trim()}`);
    }
  }

  let currentHeadingLevel = 0;
  let currentHeadingText = "";
  for (const line of stripCode(beforeCursorBody).split(/\r?\n/)) {
    const m = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (m) {
      currentHeadingLevel = m[1].length;
      currentHeadingText = m[2].trim();
    }
  }

  return {
    currentHeadingLevel,
    currentHeadingText,
    remainingHeadingDepth: Math.max(0, 6 - currentHeadingLevel),
    outline,
  };
}

function normalizeHeadingTitleText(text: string): string {
  return text.replace(/[`*_~\s]+/g, "").toLowerCase();
}

/**
 * Normalizes a non-code text segment:
 * - normalizes math delimiters (\(...\) -> $...$, \[...\] -> $$...$$)
 * - normalizes unordered list bullets (* / + -> -)
 * - ensures blank lines around $$ display math blocks
 */
function normalizeTextSegment(segment: string): string {
  const withMath = normalizeMathDelimiters(segment);
  const lines = withMath.split(/\r?\n/);
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Normalize unordered list markers (`* item` or `+ item` -> `- item`) preserving indentation
    line = line.replace(/^(\s*)[*+]\s+/, "$1- ");

    // Ensure a blank line before standalone `$$` opener
    if (line.trim() === "$$" && out.length > 0 && out[out.length - 1].trim() !== "") {
      // Only add blank line if this is an opener (odd count of $$ so far in out)
      const prevFenceCount = out.filter((l) => l.trim() === "$$").length;
      if (prevFenceCount % 2 === 0) {
        out.push("");
      }
    }

    out.push(line);

    // Ensure a blank line after closing `$$`
    if (line.trim() === "$$") {
      const totalFenceCount = out.filter((l) => l.trim() === "$$").length;
      const nextLine = lines[i + 1];
      if (totalFenceCount % 2 === 0 && nextLine !== undefined && nextLine.trim() !== "") {
        out.push("");
      }
    }
  }

  return out.join("\n");
}

/**
 * Normalizes Markdown body structure and heading hierarchy while preserving fenced code blocks:
 * 1. Strips leading duplicate H1/H2 if identical to Frontmatter `docTitle` (saving heading depth!).
 * 2. In standalone mode (`anchorLevel = 0`), shifts headings so top-level begins at `#` (H1)
 *    and compresses skipped levels (e.g. `#` -> `###` becomes `#` -> `##`), leaving max 6 levels for deep study.
 * 3. In cursor-insertion mode (`anchorLevel >= 1`), shifts headings so top-level begins at `anchorLevel + 1`.
 *    Any heading deeper than level 6 (`######`) gracefully degrades to bold subheading `**...**`
 *    instead of broken `#######`.
 */
export function normalizeMarkdownBody(
  body: string,
  options?: {
    docTitle?: string;
    anchorLevel?: number;
  },
): string {
  const anchorLevel = Math.max(0, Math.min(6, options?.anchorLevel ?? 0));
  const docTitleKey = options?.docTitle ? normalizeHeadingTitleText(options.docTitle) : "";

  // Split preserving fenced code blocks (``` or ~~~)
  const parts = body.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g);

  // First pass on non-code parts: normalize math/lists & optionally strip duplicate leading title heading
  let strippedDuplicateTitle = false;
  const preprocessed = parts.map((part, idx) => {
    if (idx % 2 === 1) {
      return `\n${part.trim()}\n`;
    }

    let text = normalizeTextSegment(part);
    if (!strippedDuplicateTitle && docTitleKey && anchorLevel === 0) {
      const lines = text.split(/\r?\n/);
      const firstNonEmptyIdx = lines.findIndex((l) => l.trim().length > 0);
      if (firstNonEmptyIdx !== -1) {
        const headingMatch = /^(#{1,2})\s+(.+)$/.exec(lines[firstNonEmptyIdx].trim());
        if (headingMatch && normalizeHeadingTitleText(headingMatch[2]) === docTitleKey) {
          lines.splice(firstNonEmptyIdx, 1);
          strippedDuplicateTitle = true;
          text = lines.join("\n");
        }
      }
    }
    return text;
  });

  const targetBaseLevel = anchorLevel > 0 ? anchorLevel + 1 : 1;

  // Map consecutive heading depths without skipped levels (e.g. [2, 4, 5] -> [targetBase, targetBase+1, targetBase+2])
  const stack: number[] = [];
  const rewriteHeadingsInSegment = (segment: string) =>
    segment
      .split(/\r?\n/)
      .map((line) => {
        const m = /^(#{1,8})\s+(.+)$/.exec(line.trim());
        if (!m) return line;

        const origLevel = m[1].length;
        const titleText = m[2].trim();

        while (stack.length > 0 && stack[stack.length - 1] >= origLevel) {
          stack.pop();
        }
        stack.push(origLevel);

        const targetLevel = targetBaseLevel + (stack.length - 1);
        if (targetLevel <= 6) {
          return `${"#".repeat(targetLevel)} ${titleText}`;
        }

        // Graceful overflow beyond H6: render as a clear bold sub-section instead of broken `#######`
        return `**${titleText}**`;
      })
      .join("\n");

  const rebuilt = preprocessed
    .map((part, idx) => (idx % 2 === 1 ? part : rewriteHeadingsInSegment(part)))
    .join("\n");

  return rebuilt.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Normalizes a complete Markdown document (Frontmatter + Body) and returns
 * the standardized raw Markdown and contentHash.
 */
export function normalizeFullMarkdownDocument(raw: string): {
  rawMd: string;
  contentHash: string;
  changed: boolean;
} {
  const parsed = parseMarkdownDocument(raw);
  const normalizedMeta = {
    ...parsed.metadata,
    subject: normalizeSubjectAlias(parsed.metadata.subject),
    tags: Array.from(new Set(parsed.metadata.tags.map((t) => t.trim()).filter(Boolean))),
  };

  const normalizedBody = normalizeMarkdownBody(parsed.body, {
    docTitle: normalizedMeta.title,
    anchorLevel: 0,
  });

  const rawMd = serializeMarkdownDocument(normalizedMeta, normalizedBody);
  return {
    rawMd,
    contentHash: computeContentHash(rawMd),
    changed: rawMd.trim() !== raw.trim(),
  };
}
