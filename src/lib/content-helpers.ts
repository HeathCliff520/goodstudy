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
 * Extracts a concise summary from Markdown content for list cards while preserving
 * compact inline $...$ formulas so STEM previews render real math instead of placeholders.
 */
export function extractMarkdownSummary(markdownBody: string, maxLength = 150): string {
  const compact = markdownBody
    .replace(/```[\s\S]*?```/g, " [代码/图表] ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, expr: string) => ` $${expr.replace(/\s+/g, " ").trim()}$ `)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, expr: string) => `$${expr.replace(/\s+/g, " ").trim()}$`)
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, expr: string) => ` $${expr.replace(/\s+/g, " ").trim()}$ `)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Strip markdown emphasis/quote markers ONLY outside $...$ spans
    .split(/(\$(?:\\.|[^$\n\\])+\$)/g)
    .map((part, idx) =>
      idx % 2 === 1 ? part : part.replace(/[*_~`>#]/g, " "),
    )
    .join("")
    .replace(/\s+/g, " ")
    .trim();

  if (compact.length <= maxLength) {
    return compact;
  }

  // Never slice in the middle of an inline $...$ formula
  const tokens = compact.split(/(\$(?:\\.|[^$\n\\])+\$)/g);
  let out = "";
  for (const token of tokens) {
    if (!token) continue;
    const isMath = token.startsWith("$") && token.endsWith("$") && token.length >= 2;
    if (out.length + token.length <= maxLength) {
      out += token;
    } else if (isMath) {
      // Include short math token if it fits closely, otherwise stop cleanly before it
      if (out.length === 0 || out.length + token.length <= maxLength + 24) {
        out += token;
      }
      break;
    } else {
      const remain = Math.max(0, maxLength - out.length);
      out += token.slice(0, remain);
      break;
    }
  }

  return `${out.trim()}...`;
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
