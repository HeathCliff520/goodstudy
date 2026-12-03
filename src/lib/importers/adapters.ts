import JSZip from "jszip";
import mammoth from "mammoth";
import Papa from "papaparse";
import { extractText } from "unpdf";
import * as XLSX from "xlsx";
import { extractMarkdownSummary } from "@/lib/content-helpers";
import {
  computeContentHash,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "@/lib/markdown";
import { parseQuestionMarkdown, QUESTION_TYPES } from "@/lib/questions";
import type {
  StagedImportItem,
  TabularColumnMapping,
  TabularPreview,
} from "./types";

const QUESTION_TYPE_SET = new Set<string>(QUESTION_TYPES.map((t) => t.value));

function makeUid(prefix = "imp"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function cleanBaseName(filepath: string): string {
  const name = filepath.split(/[\\/]/).pop() ?? filepath;
  return name.replace(/\.[^.]+$/, "");
}

function folderAsChapter(filepath: string): string {
  const parts = filepath.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 1) return "";
  return parts.slice(0, -1).join(" / ");
}

/**
 * Normalizes Obsidian/Notion markdown flavor (wikilinks, callouts) into clean Markdown.
 */
export function normalizeNoteFlavor(markdown: string): string {
  return markdown
    .replace(/!\[\[([^\]]+)\]\]/g, (_m, inner: string) => `[附件: ${inner}]`)
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_m, _target: string, alias: string) => alias)
    .replace(/\[\[([^\]]+)\]\]/g, (_m, target: string) => target)
    .replace(/^>\s*\[!(\w+)\]\s*(.*)$/gm, (_m, kind: string, title: string) =>
      title ? `> **${kind.toUpperCase()} — ${title}**` : `> **${kind.toUpperCase()}**`,
    );
}

export function parseMarkdownFileToStaged(
  filename: string,
  rawText: string,
  defaultSubject = "高等数学",
): StagedImportItem {
  const normalized = normalizeNoteFlavor(rawText);
  const parsed = parseMarkdownDocument(normalized);
  const fmType = String(parsed.metadata.type ?? "").trim();

  const looksLikeQuestion =
    QUESTION_TYPE_SET.has(fmType) ||
    fmType === "question" ||
    Array.isArray(parsed.metadata.options) ||
    Array.isArray(parsed.metadata.rubric) ||
    /<!--\s*(?:solution|explanation|pitfalls)/i.test(parsed.body);

  if (looksLikeQuestion) {
    const q = parseQuestionMarkdown(normalized);
    const title =
      (typeof parsed.metadata.title === "string" && parsed.metadata.title.trim()) ||
      extractMarkdownSummary(q.stemMd, 40) ||
      cleanBaseName(filename);

    const ensuredRaw = normalized.trimStart().startsWith("---")
      ? normalized
      : serializeMarkdownDocument(
          {
            ...parsed.metadata,
            title,
            type: "question",
            subject: q.subject || defaultSubject,
            tags: q.tags,
            difficulty: q.difficulty,
          },
          parsed.body,
        );

    return {
      uid: makeUid("q"),
      targetKind: "question",
      sourceFile: filename,
      title,
      subject: q.subject || defaultSubject,
      stage: parsed.metadata.stage || "强化",
      chapter: parsed.metadata.chapter || folderAsChapter(filename),
      difficulty: q.difficulty,
      tags: q.tags,
      questionType: q.questionType,
      rawMd: ensuredRaw,
      contentHash: computeContentHash(ensuredRaw),
    };
  }

  const chapter = parsed.metadata.chapter || folderAsChapter(filename);
  const title =
    parsed.metadata.title !== "未命名理工科笔记"
      ? parsed.metadata.title
      : cleanBaseName(filename);
  const subject = parsed.metadata.subject || defaultSubject;

  const ensuredRaw = serializeMarkdownDocument(
    {
      ...parsed.metadata,
      title,
      subject,
      chapter,
      type: "note",
    },
    parsed.body,
  );

  return {
    uid: makeUid("n"),
    targetKind: "article",
    sourceFile: filename,
    title,
    subject,
    stage: parsed.metadata.stage || "强化",
    chapter,
    difficulty: parsed.metadata.difficulty,
    tags: parsed.metadata.tags,
    rawMd: ensuredRaw,
    contentHash: computeContentHash(ensuredRaw),
  };
}

/**
 * Deterministic LaTeX (.tex) to Markdown + KaTeX converter preserving math blocks.
 */
export function convertLatexToMarkdown(filename: string, tex: string): StagedImportItem {
  let title = cleanBaseName(filename);
  const titleMatch = /\\title\{([^}]*)\}/.exec(tex);
  if (titleMatch?.[1]) {
    title = titleMatch[1].trim();
  }

  // Strip preamble if \begin{document} exists
  const docMatch = /\\begin\{document\}([\s\S]*?)\\end\{document\}/.exec(tex);
  let body = docMatch ? docMatch[1] : tex;

  body = body
    .replace(/\\maketitle/g, "")
    .replace(/\\tableofcontents/g, "")
    .replace(/\\section\*?\{([^}]*)\}/g, "\n# $1\n")
    .replace(/\\subsection\*?\{([^}]*)\}/g, "\n## $1\n")
    .replace(/\\subsubsection\*?\{([^}]*)\}/g, "\n### $1\n")
    .replace(/\\textbf\{([^}]*)\}/g, "**$1**")
    .replace(/\\textit\{([^}]*)\}/g, "*$1*")
    .replace(/\\emph\{([^}]*)\}/g, "*$1*")
    .replace(/\\begin\{proof\}/g, "\n> **证明**：\n")
    .replace(/\\end\{proof\}/g, "\n> $\\blacksquare$\n")
    .replace(/\\begin\{(?:itemize|enumerate)\}/g, "\n")
    .replace(/\\end\{(?:itemize|enumerate)\}/g, "\n")
    .replace(/^\s*\\item\s+/gm, "- ")
    .replace(/\\begin\{equation\*?\}/g, "\n$$\n")
    .replace(/\\end\{equation\*?\}/g, "\n$$\n")
    .replace(/\\begin\{(align\*?|aligned)\}/g, "\n$$\n\\begin{aligned}")
    .replace(/\\end\{(align\*?|aligned)\}/g, "\\end{aligned}\n$$\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const rawMd = serializeMarkdownDocument(
    {
      title,
      type: "note",
      subject: "高等数学",
      stage: "强化",
      chapter: "",
      difficulty: "medium",
      tags: ["LaTeX导入"],
    },
    body,
  );

  return {
    uid: makeUid("tex"),
    targetKind: "article",
    sourceFile: filename,
    title,
    subject: "高等数学",
    stage: "强化",
    chapter: "",
    difficulty: "medium",
    tags: ["LaTeX导入"],
    rawMd,
    contentHash: computeContentHash(rawMd),
  };
}

function recordToQuestionMarkdown(
  rec: Record<string, unknown>,
  fallbackSubject = "高等数学",
): { rawMd: string; title: string; subject: string; questionType: string; difficulty: "easy" | "medium" | "hard"; tags: string[] } {
  const stem = String(
    rec.stemMd ?? rec.stem ?? rec.question ?? rec.prompt ?? rec.front ?? rec.title ?? "",
  ).trim();
  const title =
    String(rec.title ?? "").trim() || extractMarkdownSummary(stem, 40) || "导入题目";
  const subject = String(rec.subject ?? rec.category ?? fallbackSubject).trim() || fallbackSubject;
  const rawType = String(rec.questionType ?? rec.type ?? "single_choice").trim();
  const questionType = QUESTION_TYPE_SET.has(rawType) ? rawType : "single_choice";
  const diffRaw = String(rec.difficulty ?? "medium").trim();
  const difficulty: "easy" | "medium" | "hard" =
    diffRaw === "easy" || diffRaw === "hard" ? diffRaw : "medium";
  const tags = Array.isArray(rec.tags)
    ? rec.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof rec.tags === "string"
      ? rec.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
      : [];

  let options: unknown = rec.optionsJson ?? rec.options ?? rec.choices;
  if (typeof options === "string" && options.trim()) {
    const rawOptionsStr = options;
    try {
      options = JSON.parse(rawOptionsStr);
    } catch {
      options = rawOptionsStr
        .split(/\r?\n|\|/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, idx) => {
          const m = /^([A-Fa-f])[.、:：)\s]+(.+)$/.exec(line);
          return m
            ? { key: m[1].toUpperCase(), text: m[2].trim() }
            : { key: String.fromCharCode(65 + idx), text: line };
        });
    }
  }

  const solution = String(
    rec.solutionsMd ?? rec.solution ?? rec.explanation ?? rec.analysis ?? rec.back ?? "",
  ).trim();
  const pitfalls = String(rec.pitfallsMd ?? rec.pitfalls ?? "").trim();

  const meta: Record<string, unknown> = {
    title,
    type: questionType,
    subject,
    source: String(rec.source ?? "").trim() || undefined,
    year: typeof rec.year === "number" ? rec.year : undefined,
    difficulty,
    tags,
    options: Array.isArray(options) ? options : undefined,
    answer: rec.answerJson ?? rec.answer ?? undefined,
    rubric: Array.isArray(rec.rubricJson ?? rec.rubric)
      ? rec.rubricJson ?? rec.rubric
      : undefined,
  };

  for (const key of Object.keys(meta)) {
    if (meta[key] === undefined) delete meta[key];
  }

  const bodyParts = [stem];
  if (solution) {
    bodyParts.push(`<!-- solution: 参考解析 -->\n\n${solution}`);
  }
  if (pitfalls) {
    bodyParts.push(`<!-- pitfalls -->\n\n${pitfalls}`);
  }

  const rawMd = serializeMarkdownDocument(
    meta as Parameters<typeof serializeMarkdownDocument>[0],
    bodyParts.join("\n\n"),
  );

  return { rawMd, title, subject, questionType, difficulty, tags };
}

export function parseJsonToStaged(
  filename: string,
  text: string,
  defaultSubject = "高等数学",
): StagedImportItem[] {
  const trimmed = text.trim();
  let records: Record<string, unknown>[] = [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      records = Array.isArray(parsed)
        ? (parsed.filter((x) => x && typeof x === "object") as Record<string, unknown>[])
        : parsed && typeof parsed === "object"
          ? [parsed as Record<string, unknown>]
          : [];
    } catch {
      // Fall through to JSONL parsing
    }
  }

  if (records.length === 0) {
    for (const line of trimmed.split(/\r?\n/)) {
      const l = line.trim();
      if (!l) continue;
      const obj = JSON.parse(l) as unknown;
      if (obj && typeof obj === "object") {
        records.push(obj as Record<string, unknown>);
      }
    }
  }

  return records.map((rec) => {
    const isArticle =
      rec.targetKind === "article" ||
      (typeof rec.contentMd === "string" && !rec.stemMd && !rec.question);

    if (isArticle) {
      const title = String(rec.title ?? cleanBaseName(filename));
      const subject = String(rec.subject ?? defaultSubject);
      const difficulty =
        rec.difficulty === "easy" || rec.difficulty === "hard" ? rec.difficulty : "medium";
      const tags = Array.isArray(rec.tags)
        ? rec.tags.map((t) => String(t).trim()).filter(Boolean)
        : [];
      const rawMd = serializeMarkdownDocument(
        {
          title,
          type: "note",
          subject,
          stage: String(rec.stage ?? "强化"),
          chapter: String(rec.chapter ?? ""),
          difficulty,
          tags,
        },
        String(rec.contentMd ?? rec.content ?? ""),
      );
      return {
        uid: makeUid("json"),
        targetKind: "article",
        sourceFile: filename,
        title,
        subject,
        stage: String(rec.stage ?? "强化"),
        chapter: String(rec.chapter ?? ""),
        difficulty,
        tags,
        rawMd,
        contentHash: computeContentHash(rawMd),
      };
    }

    const q = recordToQuestionMarkdown(rec, defaultSubject);
    return {
      uid: makeUid("jsonq"),
      targetKind: "question",
      sourceFile: filename,
      title: q.title,
      subject: q.subject,
      stage: "强化",
      chapter: "",
      difficulty: q.difficulty,
      tags: q.tags,
      questionType: q.questionType,
      rawMd: q.rawMd,
      contentHash: computeContentHash(q.rawMd),
    };
  });
}

export function extractTabularPreview(
  filename: string,
  buffer: Buffer,
): TabularPreview {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const firstSheet = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheet];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
    const stringRows = rows.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, String(v ?? "")])),
    );
    const headers = stringRows.length > 0 ? Object.keys(stringRows[0]) : [];
    return { filename, headers, rows: stringRows };
  }

  const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");

  // Handle Anki tab-separated .txt exports (lines without header, or #separator:tab)
  if (lower.endsWith(".txt") && text.includes("\t")) {
    const cleanLines = text
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.startsWith("#"));
    const rows = cleanLines.map((line) => {
      const cols = line.split("\t");
      return {
        Front: (cols[0] ?? "").trim(),
        Back: (cols[1] ?? "").trim(),
        Tags: (cols[2] ?? "").trim(),
      };
    });
    return {
      filename,
      headers: ["Front", "Back", "Tags"],
      rows,
    };
  }

  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  const headers = parsed.meta.fields ?? [];
  return {
    filename,
    headers,
    rows: parsed.data,
  };
}

export function guessTabularMapping(headers: string[]): TabularColumnMapping {
  const pick = (candidates: string[]) =>
    headers.find((h) => candidates.some((c) => h.toLowerCase().includes(c)));

  return {
    targetKind: "question",
    subjectFallback: "高等数学",
    titleOrStemCol: pick(["stem", "question", "题干", "题目", "front", "title", "问题"]) ?? headers[0] ?? "",
    optionsCol: pick(["options", "选项", "choices"]),
    optionACol: pick(["option_a", "选项a", "a"]),
    optionBCol: pick(["option_b", "选项b", "b"]),
    optionCCol: pick(["option_c", "选项c", "c"]),
    optionDCol: pick(["option_d", "选项d", "d"]),
    answerCol: pick(["answer", "答案", "ans"]),
    solutionCol: pick(["solution", "explanation", "解析", "back", "解答"]),
    subjectCol: pick(["subject", "学科", "科目", "category"]),
    typeCol: pick(["type", "题型"]),
    difficultyCol: pick(["difficulty", "难度"]),
    tagsCol: pick(["tags", "标签"]),
  };
}

export function convertTabularToStaged(
  preview: TabularPreview,
  mapping: TabularColumnMapping,
): StagedImportItem[] {
  return preview.rows
    .filter((row) => String(row[mapping.titleOrStemCol] ?? "").trim().length > 0)
    .map((row) => {
      const stemOrBody = String(row[mapping.titleOrStemCol] ?? "").trim();
      const subject =
        (mapping.subjectCol && row[mapping.subjectCol]?.trim()) ||
        mapping.subjectFallback ||
        "高等数学";
      const tags = mapping.tagsCol && row[mapping.tagsCol]
        ? row[mapping.tagsCol].split(/[,，\s]+/).map((t) => t.trim()).filter(Boolean)
        : [];
      const diffRaw = mapping.difficultyCol ? row[mapping.difficultyCol]?.trim() : "medium";
      const difficulty: "easy" | "medium" | "hard" =
        diffRaw === "easy" || diffRaw === "hard" ? diffRaw : "medium";

      if (mapping.targetKind === "article") {
        const solution = mapping.solutionCol ? row[mapping.solutionCol]?.trim() : "";
        const content = solution ? `${stemOrBody}\n\n${solution}` : stemOrBody;
        const title = extractMarkdownSummary(stemOrBody, 40) || preview.filename;
        const rawMd = serializeMarkdownDocument(
          {
            title,
            type: "note",
            subject,
            stage: "强化",
            chapter: "",
            difficulty,
            tags,
          },
          content,
        );
        return {
          uid: makeUid("tab"),
          targetKind: "article",
          sourceFile: preview.filename,
          title,
          subject,
          stage: "强化",
          chapter: "",
          difficulty,
          tags,
          rawMd,
          contentHash: computeContentHash(rawMd),
        };
      }

      const inlineOptions = [
        mapping.optionACol && row[mapping.optionACol]
          ? { key: "A", text: row[mapping.optionACol].trim() }
          : null,
        mapping.optionBCol && row[mapping.optionBCol]
          ? { key: "B", text: row[mapping.optionBCol].trim() }
          : null,
        mapping.optionCCol && row[mapping.optionCCol]
          ? { key: "C", text: row[mapping.optionCCol].trim() }
          : null,
        mapping.optionDCol && row[mapping.optionDCol]
          ? { key: "D", text: row[mapping.optionDCol].trim() }
          : null,
      ].filter(Boolean);

      const q = recordToQuestionMarkdown(
        {
          stem: stemOrBody,
          options:
            inlineOptions.length > 0
              ? inlineOptions
              : mapping.optionsCol
                ? row[mapping.optionsCol]
                : undefined,
          answer: mapping.answerCol ? row[mapping.answerCol]?.trim() : undefined,
          solution: mapping.solutionCol ? row[mapping.solutionCol]?.trim() : undefined,
          subject,
          type: mapping.typeCol ? row[mapping.typeCol]?.trim() : undefined,
          difficulty,
          tags,
        },
        subject,
      );

      return {
        uid: makeUid("tabq"),
        targetKind: "question",
        sourceFile: preview.filename,
        title: q.title,
        subject: q.subject,
        stage: "强化",
        chapter: "",
        difficulty: q.difficulty,
        tags: q.tags,
        questionType: q.questionType,
        rawMd: q.rawMd,
        contentHash: computeContentHash(q.rawMd),
      };
    });
}

export async function parseZipToStaged(
  buffer: Buffer,
  defaultSubject = "高等数学",
): Promise<StagedImportItem[]> {
  const zip = await JSZip.loadAsync(buffer);
  const items: StagedImportItem[] = [];

  for (const [entryPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const lower = entryPath.toLowerCase();

    if (lower.endsWith(".md") || lower.endsWith(".markdown") || lower.endsWith(".mdx")) {
      const text = await entry.async("string");
      items.push(parseMarkdownFileToStaged(entryPath, text, defaultSubject));
    } else if (lower.endsWith(".tex")) {
      const text = await entry.async("string");
      items.push(convertLatexToMarkdown(entryPath, text));
    } else if (lower.endsWith(".json") || lower.endsWith(".jsonl")) {
      const text = await entry.async("string");
      items.push(...parseJsonToStaged(entryPath, text, defaultSubject));
    } else if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
      const buf = await entry.async("nodebuffer");
      const preview = extractTabularPreview(entryPath, buf);
      const mapping = guessTabularMapping(preview.headers);
      mapping.subjectFallback = defaultSubject;
      items.push(...convertTabularToStaged(preview, mapping));
    }
  }

  return items;
}

export async function extractDocumentRawText(filename: string, buffer: Buffer): Promise<string> {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }

  if (lower.endsWith(".pdf")) {
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    return (result.text ?? "").trim();
  }

  return buffer.toString("utf-8").trim();
}
