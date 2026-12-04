"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type {
  GeneratedQuestionDraft,
  GenerationStagePreset,
} from "@/app/api/articles/[id]/generate-questions/route";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import {
  getQuestionTypeLabel,
  parseQuestionMarkdown,
  QUESTION_TYPES,
  type QuestionType,
} from "@/lib/questions";

export interface PointGenerationTarget {
  mode: "point" | "selection" | "note";
  pointTitle: string;
  pointPath: string;
  sectionMd: string;
  selectedText?: string;
  existingCount: number;
  mistakeCount: number;
}

interface PointQuestionGeneratorModalProps {
  open: boolean;
  articleId: number;
  articleSlug: string;
  articleTitle: string;
  target: PointGenerationTarget | null;
  onClose: () => void;
  onCommitted?: (createdCount: number, pointTitle: string) => void;
}

const STAGE_PRESETS: Array<{
  id: Exclude<GenerationStagePreset, "custom">;
  title: string;
  desc: string;
  defaultCount: number;
  defaultDifficulty: "easy" | "medium" | "hard";
  defaultReasoner: boolean;
}> = [
  {
    id: "round1_concept",
    title: "一轮 · 概念检验",
    desc: "单选/判断/填空，巩固定义与前提条件",
    defaultCount: 2,
    defaultDifficulty: "easy",
    defaultReasoner: false,
  },
  {
    id: "round2_trap",
    title: "二轮 · 变形与坑点",
    desc: "变形计算/多选/易错边界与反例陷阱",
    defaultCount: 2,
    defaultDifficulty: "medium",
    defaultReasoner: false,
  },
  {
    id: "round3_hard",
    title: "三轮 · 压轴综合",
    desc: "高难证明/综合计算/算法 + 踩点 Rubric",
    defaultCount: 1,
    defaultDifficulty: "hard",
    defaultReasoner: true,
  },
  {
    id: "mistake_variant",
    title: "错题变式巩固",
    desc: "结合该点历史错题与错因生成同核变式",
    defaultCount: 2,
    defaultDifficulty: "medium",
    defaultReasoner: false,
  },
];

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: "基础",
  medium: "中等",
  hard: "压轴",
};

interface EditableDraft extends GeneratedQuestionDraft {
  selected: boolean;
  editingSource: boolean;
}

export function PointQuestionGeneratorModal({
  open,
  articleId,
  articleSlug,
  articleTitle,
  target,
  onClose,
  onCommitted,
}: PointQuestionGeneratorModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [preset, setPreset] = useState<GenerationStagePreset>("round1_concept");
  const [count, setCount] = useState(2);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("easy");
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([]);
  const [customInstruction, setCustomInstruction] = useState("");
  const [useReasoner, setUseReasoner] = useState(false);
  const [verifyWithReasoner, setVerifyWithReasoner] = useState(false);
  const [anchorPointTitle, setAnchorPointTitle] = useState("");

  const [generating, setGenerating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [modelUsed, setModelUsed] = useState<string>("");

  // Reset modal defaults whenever a new target opens
  useEffect(() => {
    if (!open || !target) return;
    setErrorMsg(null);
    setDrafts([]);
    setModelUsed("");
    setCustomInstruction("");
    setSelectedTypes([]);
    setAnchorPointTitle(target.pointTitle);

    // Smart default preset based on revision progress on this point
    if (target.mistakeCount > 0) {
      setPreset("mistake_variant");
      setCount(2);
      setDifficulty("medium");
      setUseReasoner(false);
    } else if (target.existingCount === 0) {
      setPreset("round1_concept");
      setCount(2);
      setDifficulty("easy");
      setUseReasoner(false);
    } else if (target.existingCount <= 2) {
      setPreset("round2_trap");
      setCount(2);
      setDifficulty("medium");
      setUseReasoner(false);
    } else {
      setPreset("round3_hard");
      setCount(1);
      setDifficulty("hard");
      setUseReasoner(true);
    }
    setVerifyWithReasoner(false);
  }, [open, target]);

  if (!open || !target) return null;

  function applyPreset(id: Exclude<GenerationStagePreset, "custom">) {
    const found = STAGE_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPreset(id);
    setCount(found.defaultCount);
    setDifficulty(found.defaultDifficulty);
    setUseReasoner(found.defaultReasoner);
    setSelectedTypes([]);
  }

  function toggleType(type: QuestionType) {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  async function handleGenerate(append = false) {
    if (!target) return;
    setErrorMsg(null);
    setGenerating(true);

    try {
      const res = await fetch(`/api/articles/${articleId}/generate-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pointTitle: anchorPointTitle.trim() || target.pointTitle,
          pointPath: target.pointPath,
          sectionMd: target.sectionMd,
          selectedText: target.selectedText,
          stagePreset: selectedTypes.length > 0 ? "custom" : preset,
          count,
          difficulty,
          questionTypes: selectedTypes.length > 0 ? selectedTypes : undefined,
          customInstruction: customInstruction.trim() || undefined,
          useReasoner,
          verifyWithReasoner,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        drafts?: GeneratedQuestionDraft[];
        modelUsed?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `命题失败 (${res.status})`);
      }

      const incoming: EditableDraft[] = (data.drafts ?? []).map((d) => ({
        ...d,
        selected: !d.isDuplicate,
        editingSource: false,
      }));

      setModelUsed(data.modelUsed || "");
      setDrafts((prev) => (append ? [...prev, ...incoming] : incoming));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "自动命题出现异常");
    } finally {
      setGenerating(false);
    }
  }

  function updateDraftRawMd(uid: string, nextRaw: string) {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.uid !== uid) return d;
        try {
          const parsed = parseQuestionMarkdown(nextRaw);
          return {
            ...d,
            rawMd: nextRaw,
            questionType: parsed.questionType,
            difficulty: parsed.difficulty,
            stemMd: parsed.stemMd,
            optionsJson: parsed.optionsJson,
            answerJson: parsed.answerJson,
            solutionsMd: parsed.solutionsMd,
            rubricJson: parsed.rubricJson,
            pitfallsMd: parsed.pitfallsMd,
            tags: parsed.tags,
            relatedPoint: parsed.relatedPoint || d.relatedPoint,
          };
        } catch {
          return { ...d, rawMd: nextRaw };
        }
      }),
    );
  }

  async function handleCommit(practiceImmediately: boolean) {
    const chosen = drafts.filter((d) => d.selected && d.rawMd.trim());
    if (chosen.length === 0) return;

    setErrorMsg(null);
    setCommitting(true);
    try {
      const effectivePoint = anchorPointTitle.trim() || target?.pointTitle || "";
      const res = await fetch(`/api/articles/${articleId}/questions/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pointTitle: effectivePoint,
          items: chosen.map((c) => ({
            rawMd: c.rawMd,
            relatedPoint: effectivePoint || c.relatedPoint,
          })),
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        createdCount?: number;
        skippedCount?: number;
        createdIds?: number[];
      };

      if (!res.ok) {
        throw new Error(data.error || `批量入库失败 (${res.status})`);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["article", articleId] }),
        queryClient.invalidateQueries({ queryKey: ["questions"] }),
        queryClient.invalidateQueries({ queryKey: ["question-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);

      onCommitted?.(data.createdCount ?? 0, effectivePoint);
      onClose();

      if (practiceImmediately && data.createdIds && data.createdIds.length > 0) {
        const params = new URLSearchParams({
          articleSlug,
          id: String(data.createdIds[0]),
        });
        if (effectivePoint) {
          params.set("point", effectivePoint);
        }
        router.push(`/questions?${params.toString()}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "批量入库失败");
    } finally {
      setCommitting(false);
    }
  }

  const selectedCount = drafts.filter((d) => d.selected).length;

  const modeBadge =
    target.mode === "selection"
      ? "划选文本出题"
      : target.mode === "point"
        ? "知识点逐点出题"
        : "整篇笔记出题";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:p-4">
      <div className="flex h-dvh w-full max-w-5xl flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl dark:bg-slate-950 sm:h-[90dvh] sm:rounded-2xl sm:border sm:border-slate-200 sm:dark:border-slate-800">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 font-medium text-white">
                <Sparkles className="h-3 w-3" />
                <span>{modeBadge}</span>
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                本点已有 {target.existingCount} 题
              </span>
              {target.mistakeCount > 0 && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  含 {target.mistakeCount} 道错题
                </span>
              )}
            </div>
            <h2 className="truncate text-sm font-semibold sm:text-base">
              {target.pointTitle || articleTitle}
            </h2>
          </div>

          <button
            type="button"
            aria-label="关闭出题弹窗"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Selected Text Snippet Banner */}
          {target.mode === "selection" && target.selectedText && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs dark:border-blue-900 dark:bg-blue-950/20">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-blue-700 dark:text-blue-300">
                  已划选目标文本（AI 将紧扣此片段命题）
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>归属知识点：</span>
                  <input
                    type="text"
                    value={anchorPointTitle}
                    onChange={(e) => setAnchorPointTitle(e.target.value)}
                    placeholder="自动挂载至该小节"
                    className="w-40 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>
              <p className="line-clamp-3 whitespace-pre-wrap rounded bg-white/80 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
                {target.selectedText}
              </p>
            </div>
          )}

          {/* Stage Preset Selector */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/30 sm:p-4">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {STAGE_PRESETS.map((item) => {
                const active = preset === item.id && selectedTypes.length === 0;
                const highlightMistake = item.id === "mistake_variant" && target.mistakeCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyPreset(item.id)}
                    className={`flex flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-blue-500 bg-blue-50/80 dark:border-blue-500 dark:bg-blue-950/40"
                        : highlightMistake
                          ? "border-rose-200 bg-white hover:border-rose-400 dark:border-rose-900 dark:bg-slate-950"
                          : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.title}
                    </span>
                    <span className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Fine-grained Controls */}
            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">出题数量</span>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value={1}>1 题（精炼单题）</option>
                  <option value={2}>2 题（推荐）</option>
                  <option value={3}>3 题（小节全覆盖）</option>
                  <option value={4}>4 题</option>
                  <option value={5}>5 题（专题强化）</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">目标难度</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="easy">基础（概念与直接应用）</option>
                  <option value="medium">中等（强化变形与坑点）</option>
                  <option value="hard">压轴（清北真题深度）</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  补充要求（可选）
                </span>
                <input
                  type="text"
                  value={customInstruction}
                  onChange={(e) => setCustomInstruction(e.target.value)}
                  placeholder="如：侧重反例判断 / 考时间复杂度证明"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
            </div>

            {/* Optional Question Type Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-medium text-slate-500">指定题型（可不选，按预设自动搭配）：</span>
              {QUESTION_TYPES.map((t) => {
                const active = selectedTypes.includes(t.value);
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => toggleType(t.value)}
                    className={`rounded-full border px-2 py-0.5 transition ${
                      active
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Model Options & Generate CTA */}
            <div className="flex flex-col gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={useReasoner}
                    onChange={(e) => setUseReasoner(e.target.checked)}
                  />
                  <span>使用 DeepSeek-R1 深度命题</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={verifyWithReasoner}
                    onChange={(e) => setVerifyWithReasoner(e.target.checked)}
                  />
                  <span>R1 二次验算答案一致性</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                {drafts.length > 0 && (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerate(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-900 dark:bg-slate-950 dark:text-blue-300 sm:flex-none"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>再追加一批</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerate(false)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:flex-none"
                >
                  {generating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : drafts.length > 0 ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {generating
                      ? verifyWithReasoner
                        ? "正在命题并验算..."
                        : "正在精准命题..."
                      : drafts.length > 0
                        ? "重新生成"
                        : "开始生成题目"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Staged Drafts Review List */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  待入库校对台（共 {drafts.length} 题，已勾选 {selectedCount} 题）
                </span>
                {modelUsed && (
                  <span className="font-mono text-[11px] text-slate-400">
                    模型：{modelUsed} · 已自动避开本点已有考法
                  </span>
                )}
              </div>

              {drafts.map((draft, idx) => (
                <div
                  key={draft.uid}
                  className={`rounded-xl border transition ${
                    draft.selected
                      ? "border-blue-300 bg-white dark:border-blue-800 dark:bg-slate-950"
                      : "border-slate-200 bg-slate-50/50 opacity-65 dark:border-slate-800 dark:bg-slate-900/30"
                  }`}
                >
                  {/* Draft Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={draft.selected}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.uid === draft.uid ? { ...d, selected: e.target.checked } : d,
                              ),
                            )
                          }
                        />
                        <span>第 {idx + 1} 题</span>
                      </label>

                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                        {getQuestionTypeLabel(draft.questionType)}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        {DIFFICULTY_LABEL[draft.difficulty] ?? draft.difficulty}
                      </span>
                      {draft.knowledgePoint && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          考点：{draft.knowledgePoint}
                        </span>
                      )}

                      {draft.warnings.length === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>结构校验通过</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          <AlertTriangle className="h-3 w-3" />
                          <span>{draft.warnings.length} 条提醒</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDrafts((prev) =>
                            prev.map((d) =>
                              d.uid === draft.uid
                                ? { ...d, editingSource: !d.editingSource }
                                : d,
                            ),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        {draft.editingSource ? (
                          <>
                            <Eye className="h-3 w-3" />
                            <span>预览渲染</span>
                          </>
                        ) : (
                          <>
                            <Code2 className="h-3 w-3" />
                            <span>微调源码</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        title="移出本次入库"
                        onClick={() => setDrafts((prev) => prev.filter((d) => d.uid !== draft.uid))}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Warnings Banner */}
                  {draft.warnings.length > 0 && (
                    <div className="border-b border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                      {draft.warnings.map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                    </div>
                  )}

                  {/* Draft Content: Preview or Source Editor */}
                  <div className="p-3.5 sm:p-4">
                    {draft.editingSource ? (
                      <textarea
                        rows={12}
                        value={draft.rawMd}
                        onChange={(e) => updateDraftRawMd(draft.uid, e.target.value)}
                        spellCheck={false}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                    ) : (
                      <div className="space-y-3 text-sm">
                        <MarkdownRenderer content={draft.stemMd} />

                        {draft.optionsJson && draft.optionsJson.length > 0 && (
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {draft.optionsJson.map((opt) => {
                              const isAns = Array.isArray(draft.answerJson)
                                ? draft.answerJson
                                    .map((a) => String(a).toUpperCase())
                                    .includes(opt.key.toUpperCase())
                                : String(draft.answerJson ?? "").toUpperCase() ===
                                  opt.key.toUpperCase();
                              return (
                                <div
                                  key={opt.key}
                                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                    isAns
                                      ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30"
                                      : "border-slate-200 dark:border-slate-800"
                                  }`}
                                >
                                  <span className="mt-0.5 font-semibold">{opt.key}.</span>
                                  <div className="min-w-0 flex-1 [&_.markdown-body_p]:my-0">
                                    <MarkdownRenderer content={opt.text} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {draft.answerJson !== null &&
                          draft.answerJson !== undefined &&
                          draft.answerJson !== "" && (
                            <div className="rounded-lg bg-slate-100/70 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              标准答案：
                              <span className="font-mono">
                                {Array.isArray(draft.answerJson)
                                  ? draft.answerJson.join("、")
                                  : String(draft.answerJson)}
                              </span>
                            </div>
                          )}

                        {draft.rubricJson && draft.rubricJson.length > 0 && (
                          <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 p-2.5 text-xs dark:border-blue-900 dark:bg-blue-950/20">
                            <div className="mb-1 font-semibold text-blue-800 dark:text-blue-300">
                              踩点评分清单（Rubric）
                            </div>
                            <ul className="space-y-1">
                              {draft.rubricJson.map((r, i) => (
                                <li key={i} className="flex justify-between gap-2">
                                  <span>
                                    {i + 1}. {r.step}
                                  </span>
                                  <span className="shrink-0 font-mono text-blue-600 dark:text-blue-400">
                                    +{r.score}分
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {draft.solutionsMd && (
                          <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                            <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
                              展开查看参考解析与易错提示
                            </summary>
                            <div className="mt-2 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                              <MarkdownRenderer content={draft.solutionsMd} />
                              {draft.pitfallsMd && (
                                <div className="rounded bg-amber-50/70 p-2.5 dark:bg-amber-950/20">
                                  <div className="mb-1 font-semibold text-amber-800 dark:text-amber-300">
                                    易错点与反例
                                  </div>
                                  <MarkdownRenderer content={draft.pitfallsMd} />
                                </div>
                              )}
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        {drafts.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <span className="text-xs text-slate-500">
              入库后将自动关联至当前笔记
              {anchorPointTitle.trim() ? `「${anchorPointTitle.trim()}」` : ""}，并纳入复习调度
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={() => void handleCommit(false)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 sm:flex-none"
              >
                {committing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>确认入库 ({selectedCount})</span>
              </button>

              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={() => void handleCommit(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 sm:flex-none"
              >
                {committing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>入库并立刻刷题</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
