import { parseMarkdownDocument } from "./markdown";

/**
 * Generates a URL-safe slug that works with both English and Chinese titles.
 */
export function slugifyTitle(title: string, fallbackPrefix = "item"): string {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

  const suffix = Math.random().toString(36).slice(2, 7);
  return base ? `${base}-${suffix}` : `${fallbackPrefix}-${Date.now().toString(36)}-${suffix}`;
}

/**
 * Extracts a concise plain-text summary from Markdown content for list cards.
 */
export function extractMarkdownSummary(markdownBody: string, maxLength = 150): string {
  const plain = markdownBody
    .replace(/```[\s\S]*?```/g, " [代码/图表] ")
    .replace(/\$\$[\s\S]*?\$\$/g, " [公式] ")
    .replace(/\$[^$\n]+\$/g, " [公式] ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~`>#]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLength) {
    return plain;
  }
  return `${plain.slice(0, maxLength)}...`;
}

export function extractBodyForStorage(rawOrBody: string): {
  body: string;
  metadata: ReturnType<typeof parseMarkdownDocument>["metadata"];
} {
  const parsed = parseMarkdownDocument(rawOrBody);
  return {
    body: parsed.body.trim(),
    metadata: parsed.metadata,
  };
}
