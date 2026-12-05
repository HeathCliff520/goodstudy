"use client";

import katex from "katex";
import { useMemo } from "react";
import { STEM_KATEX_MACROS } from "@/lib/katex-macros";
import { normalizeMathDelimiters } from "@/lib/markdown";

interface InlineMathTextProps {
  text: string;
  className?: string;
}

type Segment =
  | { kind: "text"; value: string }
  | { kind: "math"; expr: string };

const MATH_SEGMENT_RE = /(\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n\\])+\$)/g;

/**
 * Lightweight KaTeX renderer for list cards, previews, and titles containing inline $...$ math.
 * Plain text segments stay as React text nodes; only KaTeX-generated HTML is injected per math span.
 */
export function InlineMathText({ text, className = "" }: InlineMathTextProps) {
  const segments = useMemo<Segment[]>(() => {
    if (!text) return [];
    const normalized = normalizeMathDelimiters(text);
    const parts = normalized.split(MATH_SEGMENT_RE);
    const result: Segment[] = [];

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (i % 2 === 1) {
        const expr = part.startsWith("$$")
          ? part.slice(2, -2).trim()
          : part.slice(1, -1).trim();
        if (expr) {
          result.push({ kind: "math", expr });
        }
      } else {
        result.push({ kind: "text", value: part });
      }
    }
    return result;
  }, [text]);

  return (
    <span className={`inline-math-text ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === "text") {
          return <span key={idx}>{seg.value}</span>;
        }
        try {
          const html = katex.renderToString(seg.expr, {
            displayMode: false,
            strict: false,
            throwOnError: false,
            macros: STEM_KATEX_MACROS,
          });
          return (
            <span
              key={idx}
              className="mx-0.5 inline-block align-baseline"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <span key={idx}>{`$${seg.expr}$`}</span>;
        }
      })}
    </span>
  );
}
