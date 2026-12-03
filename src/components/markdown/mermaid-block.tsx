"use client";

import { AlertTriangle, Code2, Eye } from "lucide-react";
import { useEffect, useId, useState } from "react";

interface MermaidBlockProps {
  chart: string;
}

export function MermaidBlock({ chart }: MermaidBlockProps) {
  const rawId = useId();
  const safeId = `mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const trimmed = chart.trim();
    if (!trimmed) {
      setSvg("");
      setError(null);
      return;
    }

    async function renderChart() {
      try {
        const mermaid = (await import("mermaid")).default;
        const isDark =
          typeof window !== "undefined" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
        });

        const result = await mermaid.render(safeId, trimmed);
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : "Mermaid 语法解析失败";
          setError(message);
        }
      }
    }

    renderChart();

    return () => {
      cancelled = true;
    };
  }, [chart, safeId]);

  if (error) {
    return (
      <div className="my-4 rounded-lg border border-amber-300/70 bg-amber-50/70 p-3 text-xs dark:border-amber-700/60 dark:bg-amber-950/30">
        <div className="mb-1.5 flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Mermaid 图表语法待完善</span>
        </div>
        <p className="mb-2 text-amber-700 dark:text-amber-400">{error}</p>
        <pre className="overflow-x-auto rounded bg-white/80 p-2 font-mono text-[11px] text-slate-700 dark:bg-slate-900/80 dark:text-slate-300">
          {chart}
        </pre>
      </div>
    );
  }

  return (
    <div className="my-4 rounded-lg border border-slate-200 bg-white/60 p-3 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="font-mono uppercase tracking-wider">Mermaid</span>
        <button
          type="button"
          onClick={() => setShowSource((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          {showSource ? <Eye className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
          <span>{showSource ? "查看图表" : "查看源码"}</span>
        </button>
      </div>

      {showSource ? (
        <pre className="overflow-x-auto rounded bg-slate-100 p-3 font-mono text-xs text-slate-800 dark:bg-slate-950 dark:text-slate-200">
          {chart}
        </pre>
      ) : svg ? (
        <div
          className="flex justify-center overflow-x-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="py-6 text-center text-xs text-slate-400">正在渲染图表...</div>
      )}
    </div>
  );
}
