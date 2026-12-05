"use client";

import {
  CheckCircle2,
  GitBranch,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  type QuestionDetailItem,
  useDeriveQuestions,
} from "@/hooks/use-questions";
import {
  DERIVATION_TYPES,
  QUESTION_TYPES,
  type QuestionType,
} from "@/lib/questions";
import {
  QuestionDraftsStaging,
  type StagedDraftItem,
  toStagedDrafts,
} from "./question-drafts-staging";

interface QuestionDeriveModalProps {
  open: boolean;
  question: QuestionDetailItem | null;
  onClose: () => void;
  onDerivedSaved: (createdIds: number[]) => void;
  onJumpToQuestion?: (questionId: number) => void;
}

export function QuestionDeriveModal({
  open,
  question,
  onClose,
  onDerivedSaved,
  onJumpToQuestion,
}: QuestionDeriveModalProps) {
  const deriveMutation = useDeriveQuestions();

  const [derivationType, setDerivationType] = useState<string>("variant");
  const [count, setCount] = useState<number>(3);
  const [difficulty, setDifficulty] = useState<"auto" | "easy" | "medium" | "hard">("auto");
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    "single_choice",
    "fill_blank",
    "calculation",
  ]);
  const [customInstruction, setCustomInstruction] = useState("");
  const [useReasoner, setUseReasoner] = useState(false);
  const [verifyWithReasoner, setVerifyWithReasoner] = useState(false);

  const [drafts, setDrafts] = useState<StagedDraftItem[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedIds, setSavedIds] = useState<number[]>([]);

  if (!open || !question) return null;

  function toggleType(t: QuestionType) {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  async function handleGenerate() {
    if (!question) return;
    setErrorMsg("");
    setSavedIds([]);
    try {
      const res = await deriveMutation.mutateAsync({
        questionId: question.id,
        derivationType,
        count,
        difficulty,
        questionTypes: selectedTypes,
        customInstruction,
        useReasoner,
        verifyWithReasoner,
      });
      setDrafts(toStagedDrafts(res.drafts));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "衍生出题失败");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:p-4">
      <div className="flex h-dvh w-full max-w-5xl flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl dark:bg-slate-950 sm:h-[90dvh] sm:rounded-2xl sm:border sm:border-slate-200 sm:dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
              <GitBranch className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">以题生题 · 题目延伸与变式通道</h2>
              <p className="text-[11px] text-slate-500">
                基于母题 #{question.id}（{question.subject}）智能衍生关联新题，自动建立题族血缘关系
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Derivation Strategy Grid */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              1. 选择延伸方向
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DERIVATION_TYPES.filter((d) => d.value !== "manual").map((item) => {
                const active = derivationType === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setDerivationType(item.value)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? "border-violet-500 bg-violet-50/70 dark:border-violet-500 dark:bg-violet-950/30"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls */}
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/40 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">衍生数量</span>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    生成 {n} 道题
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">目标难度</span>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as "auto" | "easy" | "medium" | "hard")
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="auto">随延伸方向自适应</option>
                <option value="easy">基础巩固</option>
                <option value="medium">中等强化</option>
                <option value="hard">压轴拔高</option>
              </select>
            </label>

            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={useReasoner}
                  onChange={(e) => setUseReasoner(e.target.checked)}
                />
                <span>使用 R1 深度推理命题</span>
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={verifyWithReasoner}
                  onChange={(e) => setVerifyWithReasoner(e.target.checked)}
                />
                <span>R1 二次数学验算</span>
              </label>
            </div>

            <div className="sm:col-span-3">
              <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                允许题型（可多选）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUESTION_TYPES.map((t) => {
                  const active = selectedTypes.includes(t.value);
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => toggleType(t.value)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                          : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  补充延伸要求（可选）
                </span>
                <input
                  type="text"
                  value={customInstruction}
                  onChange={(e) => setCustomInstruction(e.target.value)}
                  placeholder="例如：把条件改成不连续情况、改为证明题、或结合洛必达失效陷阱出题..."
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {errorMsg ? (
              <span className="text-xs text-rose-600">{errorMsg}</span>
            ) : (
              <span className="text-xs text-slate-500">
                生成后支持逐题公式预览、源码修改与去重入库
              </span>
            )}
            <button
              type="button"
              disabled={deriveMutation.isPending}
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-60"
            >
              {deriveMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{deriveMutation.isPending ? "正在构思衍生题目..." : "开始 AI 衍生出题"}</span>
            </button>
          </div>

          {savedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>已成功入库 {savedIds.length} 道衍生新题并关联至当前母题！</span>
              </div>
              {onJumpToQuestion && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToQuestion(savedIds[0]);
                    onClose();
                  }}
                  className="rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-700"
                >
                  立即刷第一道新题
                </button>
              )}
            </div>
          )}

          <QuestionDraftsStaging
            drafts={drafts}
            onChange={setDrafts}
            parentQuestionId={question.id}
            derivationType={derivationType}
            defaultSubject={question.subject}
            onCommitted={(res) => {
              setSavedIds(res.createdIds);
              setDrafts((prev) => prev.filter((d) => !d.selected));
              onDerivedSaved(res.createdIds);
            }}
          />
        </div>
      </div>
    </div>
  );
}
