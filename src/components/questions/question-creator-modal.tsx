"use client";

import { Loader2, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import { useCreateQuestion } from "@/hooks/use-questions";
import { parseQuestionMarkdown } from "@/lib/questions";
import { QUESTION_MD_TEMPLATES } from "@/mocks";

interface QuestionCreatorModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (newId: number) => void;
  initialRawMd?: string;
}

export function QuestionCreatorModal({
  open,
  onClose,
  onCreated,
  initialRawMd,
}: QuestionCreatorModalProps) {
  const createQuestion = useCreateQuestion();
  const [rawMd, setRawMd] = useState(initialRawMd ?? QUESTION_MD_TEMPLATES.choice);
  const [errorMsg, setErrorMsg] = useState("");
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");

  const preview = useMemo(() => {
    try {
      return parseQuestionMarkdown(rawMd);
    } catch {
      return null;
    }
  }, [rawMd]);

  if (!open) return null;

  async function handleSubmit() {
    setErrorMsg("");
    try {
      const res = await createQuestion.mutateAsync({ rawMd });
      onCreated(res.question.id);
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "创建题目失败");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:p-4">
      <div className="flex h-dvh w-full max-w-6xl flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl dark:bg-slate-950 sm:h-[88dvh] sm:rounded-2xl sm:border sm:border-slate-200 sm:dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h2 className="text-sm font-semibold">录入纯文本题目</h2>
            <button
              type="button"
              onClick={() => setRawMd(QUESTION_MD_TEMPLATES.choice)}
              className="rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
            >
              客观题模板
            </button>
            <button
              type="button"
              onClick={() => setRawMd(QUESTION_MD_TEMPLATES.proof)}
              className="rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
            >
              证明/大题模板
            </button>
          </div>

          <div className="flex items-center gap-2">
            {errorMsg && <span className="text-xs text-rose-600">{errorMsg}</span>}
            <button
              type="button"
              disabled={createQuestion.isPending}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {createQuestion.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>保存入库</span>
            </button>
            <button
              type="button"
              aria-label="关闭弹窗"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Tab Switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/40 lg:hidden">
          <div className="inline-flex w-full rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setMobileTab("edit")}
              className={`flex-1 rounded-md py-1.5 font-medium transition ${
                mobileTab === "edit"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Markdown 源码
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("preview")}
              className={`flex-1 rounded-md py-1.5 font-medium transition ${
                mobileTab === "preview"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              实时预览
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <textarea
            value={rawMd}
            onChange={(e) => setRawMd(e.target.value)}
            spellCheck={false}
            className={`${
              mobileTab === "edit" ? "block" : "hidden"
            } min-h-0 flex-1 resize-none bg-transparent p-3.5 font-mono text-sm leading-relaxed outline-none sm:p-4 sm:text-xs lg:block`}
          />

          <div
            className={`${
              mobileTab === "preview" ? "block" : "hidden"
            } min-h-0 overflow-y-auto p-4 sm:p-5 lg:block`}
          >
            {preview ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    {preview.subject}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {preview.questionType}
                  </span>
                </div>
                <div>
                  <div className="mb-1 text-xs font-semibold text-slate-400">题干预览</div>
                  <MarkdownRenderer content={preview.stemMd} />
                </div>
                {preview.optionsJson && preview.optionsJson.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-400">选项预览</div>
                    {preview.optionsJson.map((opt) => (
                      <div
                        key={opt.key}
                        className="flex items-start gap-2 rounded border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                      >
                        <span className="font-semibold">{opt.key}.</span>
                        <div className="[&_.markdown-body_p]:my-0">
                          <MarkdownRenderer content={opt.text} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {preview.solutionsMd && (
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-400">参考解法预览</div>
                    <MarkdownRenderer content={preview.solutionsMd} />
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-amber-600">Frontmatter YAML 格式暂未闭合或有误</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
