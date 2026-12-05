"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  Loader2,
  Save,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import { useBulkCreateQuestions } from "@/hooks/use-questions";
import type { AiQuestionDraft } from "@/lib/question-ai";
import { getDerivationTypeLabel, getQuestionTypeLabel } from "@/lib/questions";

export interface StagedDraftItem extends AiQuestionDraft {
  selected: boolean;
  editingSource: boolean;
}

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: "基础",
  medium: "中等",
  hard: "压轴",
};

interface QuestionDraftsStagingProps {
  drafts: StagedDraftItem[];
  onChange: (next: StagedDraftItem[]) => void;
  parentQuestionId?: number | null;
  derivationType?: string;
  defaultSubject?: string;
  defaultSource?: string;
  onCommitted: (result: {
    createdCount: number;
    skippedCount: number;
    createdIds: number[];
  }) => void;
}

export function toStagedDrafts(items: AiQuestionDraft[]): StagedDraftItem[] {
  return items.map((d) => ({
    ...d,
    selected: !d.isDuplicate,
    editingSource: false,
  }));
}

export function QuestionDraftsStaging({
  drafts,
  onChange,
  parentQuestionId = null,
  derivationType = "",
  defaultSubject,
  defaultSource,
  onCommitted,
}: QuestionDraftsStagingProps) {
  const bulkCreate = useBulkCreateQuestions();
  const [duplicatePolicy, setDuplicatePolicy] = useState<"skip" | "keep_both">("skip");
  const [commitError, setCommitError] = useState("");

  const selectedDrafts = drafts.filter((d) => d.selected);

  async function handleCommit() {
    if (selectedDrafts.length === 0) return;
    setCommitError("");
    try {
      const res = await bulkCreate.mutateAsync({
        items: selectedDrafts.map((d) => ({
          rawMd: d.rawMd,
          parentQuestionId: parentQuestionId ?? d.parentQuestionId ?? null,
          derivationType: derivationType || d.derivationType || "",
        })),
        duplicatePolicy,
        defaultSubject,
        defaultSource,
        parentQuestionId,
        derivationType,
      });
      onCommitted(res);
    } catch (error) {
      setCommitError(error instanceof Error ? error.message : "批量入库失败");
    }
  }

  if (drafts.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            待入库校对列表（已选 {selectedDrafts.length} / {drafts.length} 题）
          </span>
          <button
            type="button"
            onClick={() => onChange(drafts.map((d) => ({ ...d, selected: true })))}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
          >
            全选
          </button>
          <button
            type="button"
            onClick={() => onChange(drafts.map((d) => ({ ...d, selected: false })))}
            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
          >
            全不选
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(
                drafts.map((d) => ({
                  ...d,
                  selected: !d.isDuplicate && d.warnings.length === 0,
                })),
              )
            }
            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
          >
            仅选无异常题
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={duplicatePolicy}
            onChange={(e) => setDuplicatePolicy(e.target.value as "skip" | "keep_both")}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] outline-none dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="skip">重复题自动跳过</option>
            <option value="keep_both">允许保留两份</option>
          </select>

          <button
            type="button"
            disabled={bulkCreate.isPending || selectedDrafts.length === 0}
            onClick={handleCommit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {bulkCreate.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>批量入库 ({selectedDrafts.length})</span>
          </button>
        </div>
      </div>

      {commitError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {commitError}
        </div>
      )}

      <div className="space-y-3">
        {drafts.map((draft, idx) => (
          <div
            key={draft.uid}
            className={`rounded-xl border p-3.5 transition ${
              draft.selected
                ? "border-blue-300 bg-white dark:border-blue-800 dark:bg-slate-950"
                : "border-slate-200 bg-slate-50/50 opacity-75 dark:border-slate-800 dark:bg-slate-900/30"
            }`}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={draft.selected}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChange(
                      drafts.map((item) =>
                        item.uid === draft.uid ? { ...item, selected: checked } : item,
                      ),
                    );
                  }}
                />
                <span className="font-mono font-semibold text-slate-500">#{idx + 1}</span>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {draft.subject}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {getQuestionTypeLabel(draft.questionType)}
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                  {DIFFICULTY_LABEL[draft.difficulty] ?? draft.difficulty}
                </span>
                {(derivationType || draft.derivationType) && (
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">
                    {getDerivationTypeLabel(derivationType || draft.derivationType || "")}
                  </span>
                )}
                {draft.isDuplicate && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                    疑似重复
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    onChange(
                      drafts.map((item) =>
                        item.uid === draft.uid
                          ? { ...item, editingSource: !item.editingSource }
                          : item,
                      ),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  {draft.editingSource ? (
                    <>
                      <Eye className="h-3 w-3" />
                      <span>预览</span>
                    </>
                  ) : (
                    <>
                      <Code2 className="h-3 w-3" />
                      <span>改源码</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onChange(drafts.filter((item) => item.uid !== draft.uid))}
                  className="rounded border border-slate-200 p-1 text-slate-400 hover:border-rose-200 hover:text-rose-600 dark:border-slate-700"
                  title="移除此题"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {draft.warnings.length > 0 && (
              <div className="mb-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{draft.warnings.join("；")}</span>
              </div>
            )}

            {draft.editingSource ? (
              <textarea
                rows={10}
                value={draft.rawMd}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(
                    drafts.map((item) =>
                      item.uid === draft.uid ? { ...item, rawMd: val } : item,
                    ),
                  );
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
              />
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg bg-slate-50/70 p-3 dark:bg-slate-900/50">
                  <MarkdownRenderer content={draft.stemMd} />
                </div>
                {draft.optionsJson && draft.optionsJson.length > 0 && (
                  <div className="grid gap-1 sm:grid-cols-2">
                    {draft.optionsJson.map((opt) => (
                      <div
                        key={opt.key}
                        className="flex items-start gap-1.5 rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
                      >
                        <span className="font-semibold text-blue-600">{opt.key}.</span>
                        <div className="min-w-0 flex-1 [&_.markdown-body_p]:my-0">
                          <MarkdownRenderer content={opt.text} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {draft.answerJson !== null && draft.answerJson !== undefined && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      参考答案：
                      {Array.isArray(draft.answerJson)
                        ? draft.answerJson.join("、")
                        : String(draft.answerJson)}
                    </span>
                  </div>
                )}
                {draft.solutionsMd && (
                  <details className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                    <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
                      查看解析与评分点
                    </summary>
                    <div className="mt-2 space-y-2">
                      <MarkdownRenderer content={draft.solutionsMd} />
                      {draft.rubricJson && draft.rubricJson.length > 0 && (
                        <ul className="space-y-1 rounded bg-blue-50/50 p-2 dark:bg-blue-950/30">
                          {draft.rubricJson.map((r, rIdx) => (
                            <li key={rIdx} className="flex justify-between gap-2">
                              <span>• {r.step}</span>
                              <span className="font-mono text-blue-600">+{r.score}分</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
