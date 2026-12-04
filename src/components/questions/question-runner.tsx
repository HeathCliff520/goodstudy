"use client";

import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Save,
  Stethoscope,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import {
  useDeleteQuestion,
  useQuestion,
  useSubmitAttempt,
} from "@/hooks/use-questions";
import {
  getQuestionTypeLabel,
  isObjectiveQuestion,
  MISTAKE_REASONS,
} from "@/lib/questions";
import { useAiStore } from "@/stores/ai-store";
import { usePracticeStore } from "@/stores/practice-store";

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "基础",
  medium: "中等",
  hard: "压轴",
};

interface QuestionRunnerProps {
  questionId: number | null;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onDeleted: () => void;
}

export function QuestionRunner({
  questionId,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onDeleted,
}: QuestionRunnerProps) {
  const { data, isLoading, isError, error } = useQuestion(questionId);
  const submitAttempt = useSubmitAttempt();
  const deleteQuestion = useDeleteQuestion();

  const { mockActive, draftAnswers, setDraftAnswer, recordOutcome } = usePracticeStore();
  const { openDrawer, triggerAction } = useAiStore();

  const question = data?.question;
  const [revealed, setRevealed] = useState(false);
  const [checkedRubric, setCheckedRubric] = useState<Record<number, boolean>>({});
  const [mistakeReason, setMistakeReason] = useState<string>("");
  const [notesMd, setNotesMd] = useState("");
  const [localOutcome, setLocalOutcome] = useState<boolean | null>(null);
  const [metaSavedTip, setMetaSavedTip] = useState(false);

  // Reset per-question interactive state when switching questions
  useEffect(() => {
    setRevealed(false);
    setCheckedRubric({});
    setLocalOutcome(null);
    setMetaSavedTip(false);
  }, [questionId]);

  useEffect(() => {
    if (question?.studyRecord) {
      setMistakeReason(question.studyRecord.mistakeReason ?? "");
      setNotesMd(question.studyRecord.notesMd ?? "");
    }
  }, [question]);

  const currentAnswer = questionId ? draftAnswers[questionId] : undefined;

  const totalRubricScore = useMemo(() => {
    if (!question?.rubricJson) return 0;
    return question.rubricJson.reduce((acc, item) => acc + item.score, 0);
  }, [question]);

  const earnedRubricScore = useMemo(() => {
    if (!question?.rubricJson) return 0;
    return question.rubricJson.reduce(
      (acc, item, idx) => (checkedRubric[idx] ? acc + item.score : acc),
      0,
    );
  }, [question, checkedRubric]);

  if (!questionId) {
    return (
      <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400 dark:border-slate-800 sm:min-h-[420px] sm:p-8">
        <span className="hidden lg:inline">从左侧列表选择一道题目开始刷题与推导训练</span>
        <span className="lg:hidden">点击上方「题目列表与筛选」选择一道题目开始刷题</span>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>正在加载题目...</span>
      </div>
    );
  }

  if (isError || !question) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
        加载题目失败：{error instanceof Error ? error.message : "题目不存在"}
      </div>
    );
  }

  const objective = isObjectiveQuestion(question.questionType);
  const options =
    question.questionType === "true_false" && (!question.optionsJson || question.optionsJson.length === 0)
      ? [
          { key: "T", text: "正确" },
          { key: "F", text: "错误" },
        ]
      : question.optionsJson ?? [];

  function toggleMultiOption(key: string) {
    if (!question) return;
    const prev = Array.isArray(currentAnswer) ? (currentAnswer as string[]) : [];
    const next = prev.includes(key)
      ? prev.filter((item) => item !== key)
      : [...prev, key];
    setDraftAnswer(question.id, next);
  }

  async function handleObjectiveSubmit() {
    if (!question) return;
    const res = await submitAttempt.mutateAsync({
      id: question.id,
      submittedAnswer: currentAnswer,
      notesMd,
    });
    const ok = Boolean(res.isCorrect);
    setLocalOutcome(ok);
    setRevealed(true);
    if (mockActive) {
      recordOutcome(question.id, ok);
    }
  }

  async function handleSubjectiveSubmit(isCorrect: boolean) {
    if (!question) return;
    await submitAttempt.mutateAsync({
      id: question.id,
      isCorrect,
      selfScore: question.rubricJson ? earnedRubricScore : null,
      mistakeReason: isCorrect ? null : mistakeReason || "stuck",
      notesMd,
    });
    setLocalOutcome(isCorrect);
    setRevealed(true);
    if (mockActive) {
      recordOutcome(question.id, isCorrect);
    }
  }

  async function handleSaveMetaOnly(nextReason?: string) {
    if (!question) return;
    await submitAttempt.mutateAsync({
      id: question.id,
      metaOnly: true,
      mistakeReason: nextReason ?? (mistakeReason || null),
      notesMd,
    });
    setMetaSavedTip(true);
    setTimeout(() => setMetaSavedTip(false), 1800);
  }

  async function handleBookmarkToggle() {
    if (!question) return;
    await submitAttempt.mutateAsync({
      id: question.id,
      bookmarkOnly: true,
      isBookmarked: !question.studyRecord.isBookmarked,
    });
  }

  function formatStandardAnswer(answer: unknown): string {
    if (answer === null || answer === undefined) return "见下方解析";
    if (Array.isArray(answer)) return answer.join("、");
    return String(answer);
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:gap-5 sm:p-6">
      {/* Header Metadata & Actions */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            {question.subject}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {getQuestionTypeLabel(question.questionType)}
          </span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
            {DIFFICULTY_LABELS[question.difficulty] ?? question.difficulty}
          </span>
          {question.source && (
            <span className="text-slate-500 dark:text-slate-400">
              {question.source}
              {question.year ? ` · ${question.year}` : ""}
            </span>
          )}
          {question.studyRecord.wrongCount > 0 && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              错 {question.studyRecord.wrongCount} 次
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() =>
              triggerAction(
                {
                  kind: "question",
                  subject: question.subject,
                  questionType: getQuestionTypeLabel(question.questionType),
                  stemMd: question.stemMd,
                  solutionsMd: question.solutionsMd,
                  userDraft: typeof currentAnswer === "string" ? currentAnswer : undefined,
                },
                "hint",
                "我做这道题暂时卡住了，请给我第一步切入提示，不要直接给答案。",
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>卡点 Hint</span>
          </button>

          {!objective && (
            <button
              type="button"
              onClick={() =>
                triggerAction(
                  {
                    kind: "question",
                    subject: question.subject,
                    questionType: getQuestionTypeLabel(question.questionType),
                    stemMd: question.stemMd,
                    solutionsMd: question.solutionsMd,
                    userDraft: typeof currentAnswer === "string" ? currentAnswer : undefined,
                  },
                  "check_steps",
                  typeof currentAnswer === "string" && currentAnswer.trim()
                    ? "请帮我逐行核查我的草稿推导是否有逻辑漏洞或边界遗漏。"
                    : "请指出做这类大题的关键得分点与隐含条件陷阱。",
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              <span>AI 纠错</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              openDrawer({
                kind: "question",
                subject: question.subject,
                questionType: getQuestionTypeLabel(question.questionType),
                stemMd: question.stemMd,
                solutionsMd: question.solutionsMd,
                userDraft: typeof currentAnswer === "string" ? currentAnswer : undefined,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>AI 问问</span>
          </button>

          <button
            type="button"
            onClick={handleBookmarkToggle}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition ${
              question.studyRecord.isBookmarked
                ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>{question.studyRecord.isBookmarked ? "已收藏" : "收藏"}</span>
          </button>

          <button
            type="button"
            title="删除题目"
            onClick={async () => {
              if (window.confirm("确认删除这道题目及其做题记录？")) {
                await deleteQuestion.mutateAsync(question.id);
                onDeleted();
              }
            }}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Stem */}
      <div className="rounded-lg bg-slate-50/50 p-4 dark:bg-slate-900/30">
        <MarkdownRenderer content={question.stemMd} />
        {question.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {question.tags.map((tag) => (
              <span
                key={tag}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Answer Input */}
      {objective ? (
        <div className="space-y-3">
          {(question.questionType === "single_choice" ||
            question.questionType === "true_false") && (
            <div className="grid gap-2">
              {options.map((opt) => {
                const selected = currentAnswer === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDraftAnswer(question.id, opt.key)}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition ${
                      selected
                        ? "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                        selected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.key}
                    </span>
                    <div className="min-w-0 flex-1 [&_.markdown-body_p]:my-0">
                      <MarkdownRenderer content={opt.text} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {question.questionType === "multiple_choice" && (
            <div className="grid gap-2">
              {options.map((opt) => {
                const selectedList = Array.isArray(currentAnswer)
                  ? (currentAnswer as string[])
                  : [];
                const selected = selectedList.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleMultiOption(opt.key)}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition ${
                      selected
                        ? "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border text-xs font-semibold ${
                        selected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.key}
                    </span>
                    <div className="min-w-0 flex-1 [&_.markdown-body_p]:my-0">
                      <MarkdownRenderer content={opt.text} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {question.questionType === "fill_blank" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                填写答案
              </label>
              <input
                type="text"
                value={typeof currentAnswer === "string" ? currentAnswer : ""}
                onChange={(e) => setDraftAnswer(question.id, e.target.value)}
                placeholder="输入最终数值或表达式..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-base outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:text-sm"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            草稿推导 / 思路演算区（支持记录关键公式与代码框架）
          </label>
          <textarea
            rows={5}
            value={typeof currentAnswer === "string" ? currentAnswer : ""}
            onChange={(e) => setDraftAnswer(question.id, e.target.value)}
            placeholder="先写出辅助函数构造思路、关键边界条件或算法核心逻辑，再对照参考解法踩点自评..."
            className="w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:text-xs"
          />
        </div>
      )}

      {/* Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {objective ? (
            <button
              type="button"
              disabled={submitAttempt.isPending || currentAnswer === undefined || currentAnswer === ""}
              onClick={handleObjectiveSubmit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitAttempt.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>提交判题</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{revealed ? "收起参考解法与评分点" : "展开参考解法与踩点自评"}</span>
            </button>
          )}

          {objective && (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{revealed ? "隐藏解析" : "直接看解析"}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>上一题</span>
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <span>下一题</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Outcome Banner */}
      {localOutcome !== null && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium sm:px-4 ${
            localOutcome
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {localOutcome ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>
              {localOutcome
                ? "回答正确，已按间隔重复推进至下一复习周期"
                : "已记入错题本并安排明日优先复习"}
            </span>
          </div>
          {objective && (
            <span className="font-mono">
              参考答案：{formatStandardAnswer(question.answerJson)}
            </span>
          )}
        </div>
      )}

      {/* Solutions, Rubric Self-Evaluation, Pitfalls & Reflection */}
      {revealed && (
        <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
          {/* Subjective Rubric Self-Scoring */}
          {!objective && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900 dark:bg-blue-950/20">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-300">
                <span>主观大题踩点自评</span>
                {question.rubricJson && question.rubricJson.length > 0 && (
                  <span className="font-mono">
                    自评得分：{earnedRubricScore} / {totalRubricScore}
                  </span>
                )}
              </div>

              {question.rubricJson && question.rubricJson.length > 0 && (
                <div className="mb-3 space-y-1.5">
                  {question.rubricJson.map((item, idx) => (
                    <label
                      key={idx}
                      className="flex cursor-pointer items-start gap-2 rounded bg-white/80 px-2.5 py-1.5 text-xs dark:bg-slate-900/70"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checkedRubric[idx])}
                        onChange={(e) =>
                          setCheckedRubric((prev) => ({
                            ...prev,
                            [idx]: e.target.checked,
                          }))
                        }
                        className="mt-0.5"
                      />
                      <span className="flex-1">{item.step}</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        +{item.score}分
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitAttempt.isPending}
                  onClick={() => handleSubjectiveSubmit(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>完全掌握（推进复习）</span>
                </button>
                <button
                  type="button"
                  disabled={submitAttempt.isPending}
                  onClick={() => handleSubjectiveSubmit(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>有卡壳/遗漏（记入错题）</span>
                </button>
              </div>
            </div>
          )}

          {objective && question.answerJson !== null && question.answerJson !== undefined && (
            <div className="rounded-lg bg-slate-100/70 px-4 py-2 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              标准答案：<span className="font-mono">{formatStandardAnswer(question.answerJson)}</span>
            </div>
          )}

          {question.solutionsMd && (
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <MarkdownRenderer content={question.solutionsMd} />
            </div>
          )}

          {question.pitfallsMd && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900 dark:bg-amber-950/20">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <AlertCircle className="h-4 w-4" />
                <span>易错点与反例提示</span>
              </div>
              <MarkdownRenderer content={question.pitfallsMd} />
            </div>
          )}

          {/* Related Theorem Notes */}
          {question.relatedArticles.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                <span>前置定理与关联笔记直达</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {question.relatedArticles.map((art) => (
                  <Link
                    key={art.id}
                    href={`/notes/${art.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100/70 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                  >
                    <span>{art.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Mistake Reason & Personal Reflection Note */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                错因归类与个人复盘批注
              </span>
              {metaSavedTip && (
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  复盘记录已保存
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MISTAKE_REASONS.map((reason) => {
                const active = mistakeReason === reason.value;
                return (
                  <button
                    key={reason.value}
                    type="button"
                    onClick={() => {
                      const next = active ? "" : reason.value;
                      setMistakeReason(next);
                      handleSaveMetaOnly(next);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs transition ${
                      active
                        ? "border-rose-500 bg-rose-50 font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {reason.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={notesMd}
                onChange={(e) => setNotesMd(e.target.value)}
                placeholder="写下这道题的卡点反思、替代解法或下次注意细节..."
                className="flex-1 rounded-lg border border-slate-200 bg-white p-2.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 sm:text-xs"
              />
              <button
                type="button"
                disabled={submitAttempt.isPending}
                onClick={() => handleSaveMetaOnly()}
                className="inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:w-auto sm:self-end"
              >
                <Save className="h-3.5 w-3.5" />
                <span>保存批注</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
