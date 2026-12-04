export interface NotePoint {
  id: string;
  index: number;
  level: number;
  rawHeading: string;
  title: string;
  headingPath: string;
  /** Direct body lines belonging to this heading before the next heading */
  bodyMd: string;
  /** Full section content including nested sub-headings for richer AI context */
  fullSectionMd: string;
}

export interface ParsedNotePoints {
  introMd: string;
  points: NotePoint[];
}

function cleanHeadingTitle(raw: string): string {
  return raw
    .replace(/\s+#+\s*$/, "")
    .replace(/[*_`~]/g, "")
    .trim();
}

export function normalizePointKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Splits a Markdown note into deterministic knowledge-point sections based on
 * H2/H3/H4 headings (falling back to H1 if no H2-H4 exist), while safely
 * ignoring '#' comments inside fenced code blocks.
 */
export function parseNotePoints(markdownBody: string): ParsedNotePoints {
  const lines = markdownBody.split(/\r?\n/);

  interface HeadingMatch {
    lineIndex: number;
    level: number;
    rawHeading: string;
    title: string;
  }

  const allHeadings: HeadingMatch[] = [];
  let inFence = false;
  let fenceChar = "";

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const char = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = char;
      } else if (char === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }
    if (inFence) continue;

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawHeading = headingMatch[2].trim();
      const title = cleanHeadingTitle(rawHeading);
      if (title) {
        allHeadings.push({ lineIndex: i, level, rawHeading, title });
      }
    }
  }

  const targetHeadings = allHeadings;

  if (targetHeadings.length === 0) {
    return {
      introMd: markdownBody.trim(),
      points: [],
    };
  }

  const introMd = lines.slice(0, targetHeadings[0].lineIndex).join("\n").trim();

  const stack: Array<{ level: number; title: string }> = [];

  const points: NotePoint[] = [];

  for (let idx = 0; idx < targetHeadings.length; idx++) {
    const curr = targetHeadings[idx];
    const nextHeadingLine =
      idx + 1 < targetHeadings.length ? targetHeadings[idx + 1].lineIndex : lines.length;

    // Maintain heading hierarchy stack
    while (stack.length > 0 && stack[stack.length - 1].level >= curr.level) {
      stack.pop();
    }
    stack.push({ level: curr.level, title: curr.title });

    const headingPath = stack.map((item) => item.title).join(" > ");
    const bodyMd = lines.slice(curr.lineIndex + 1, nextHeadingLine).join("\n").trim();

    // Compute full subtree section end (up to next heading with level <= curr.level)
    let subtreeEndLine = lines.length;
    for (let j = idx + 1; j < targetHeadings.length; j++) {
      if (targetHeadings[j].level <= curr.level) {
        subtreeEndLine = targetHeadings[j].lineIndex;
        break;
      }
    }
    const fullSectionMd = lines.slice(curr.lineIndex, subtreeEndLine).join("\n").trim();

    points.push({
      id: `note-point-${idx}`,
      index: idx,
      level: curr.level,
      rawHeading: curr.rawHeading,
      title: curr.title,
      headingPath,
      bodyMd,
      fullSectionMd,
    });
  }

  return { introMd, points };
}

/**
 * Matches a question's `relatedPoint` string back to a parsed NotePoint id.
 * Supports exact title, full headingPath, or leaf-segment matching so minor
 * restructuring keeps questions anchored cleanly.
 */
export function matchQuestionToPointId(
  relatedPoint: string | null | undefined,
  points: NotePoint[],
): string | null {
  const key = normalizePointKey(relatedPoint || "");
  if (!key || points.length === 0) return null;

  // 1. Exact title or headingPath match
  for (const pt of points) {
    if (normalizePointKey(pt.title) === key || normalizePointKey(pt.headingPath) === key) {
      return pt.id;
    }
  }

  // 2. Match last segment of a stored path (e.g. "A > B" matches point "B")
  const leaf = key.split(">").pop()?.trim() || key;
  for (const pt of points) {
    if (normalizePointKey(pt.title) === leaf) {
      return pt.id;
    }
  }

  return null;
}
