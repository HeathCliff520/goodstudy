"use client";

import { Component, type ReactNode, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { STEM_KATEX_MACROS } from "@/lib/katex-macros";
import { normalizeMathDelimiters } from "@/lib/markdown";
import { CodeBlock } from "./code-block";
import { MermaidBlock } from "./mermaid-block";

interface MarkdownRendererProps {
  content: string;
  customMacros?: Record<string, string>;
  className?: string;
}

interface BoundaryState {
  hasError: boolean;
}

class MarkdownErrorBoundary extends Component<{ children: ReactNode; fallbackText: string }, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { fallbackText: string }) {
    if (prevProps.fallbackText !== this.props.fallbackText && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300">
          Markdown 渲染遇到异常，请检查公式或语法闭合。
        </div>
      );
    }
    return this.props.children;
  }
}

export function MarkdownRenderer({ content, customMacros, className = "" }: MarkdownRendererProps) {
  const normalized = useMemo(() => normalizeMathDelimiters(content), [content]);

  const katexOptions = useMemo(
    () => ({
      strict: false,
      throwOnError: false,
      macros: {
        ...STEM_KATEX_MACROS,
        ...customMacros,
      },
    }),
    [customMacros],
  );

  const components = useMemo<Components>(
    () => ({
      pre({ children }) {
        return <>{children}</>;
      },
      code({ className: codeClassName, children, ...props }) {
        const match = /language-([^\s]+)/.exec(codeClassName || "");
        const language = match?.[1];
        const rawText = String(children).replace(/\n$/, "");

        if (language === "mermaid") {
          return <MermaidBlock chart={rawText} />;
        }

        // Render fenced blocks (or multiline code) with CodeBlock, inline spans as <code>
        if (language || rawText.includes("\n")) {
          return <CodeBlock language={language} code={rawText} />;
        }

        return (
          <code
            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.875em] text-slate-800 dark:bg-slate-800 dark:text-slate-200"
            {...props}
          >
            {children}
          </code>
        );
      },
      table({ children }) {
        return (
          <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full border-collapse text-left text-sm">{children}</table>
          </div>
        );
      },
    }),
    [],
  );

  return (
    <MarkdownErrorBoundary fallbackText={normalized}>
      <div className={`markdown-body ${className}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[[rehypeKatex, katexOptions]]}
          components={components}
        >
          {normalized}
        </ReactMarkdown>
      </div>
    </MarkdownErrorBoundary>
  );
}
