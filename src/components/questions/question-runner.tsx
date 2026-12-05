"use client";

import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Bot,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Eye,
  Flag,
  GitBranch,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Stethoscope,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { InlineMathText } from "@/components/markdown/inline-math-text";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import {
  type QuestionDetailItem,
  type QuestionMode,
  useDeleteQuestion,
  useQuestion,
  useSubmitAttempt,
} from "@/hooks/use-questions";
import {
  getDerivationTypeLabel,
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
  mode: QuestionMode;
  hasPrev: boolean;
  hasNext: boolean;
  disableShortcuts?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onDeleted: () => void;
  onSelectQuestion: (id: number) => void;
  onEditQuestion: (q: QuestionDetailItem) => void;
  onOpenDerive: (q: QuestionDetailItem) => void;
  onManualAddDerived: (q: QuestionDetailItem) => void;
  onAttemptCompleted?: (questionId: number, isCorrect: boolean) => void;
}

export function QuestionRunner({
  questionId,
  mode,
  hasPrev,
  hasNext,
  disableShortcuts = false,
  onPrev,
  onNext,
  onDeleted,
  onSelectQuestion,
  onEditQuestion,
  onOpenDerive,
  onManualAddDerived,
  onAttemptCompleted,
}: QuestionRunnerProps) {
  const { data, isLoading, isError, error } = useQuestion(questionId);
  const submitAttempt = useSubmitAttempt();
  const deleteQuestion = useDeleteQuestion();

  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const {
    mockActive: rawMockActive,
    mockFinished: rawMockFinished,
    practiceDrafts,
    mockAnswers,
    mockFlags,
    mockOutcomes,
    setPracticeDraft,
    clearPracticeDraft,
    setMockAnswer,
    toggleMockFlag,
    updateMockOutcome,
  } = usePracticeStore();
  const { open: aiDrawerOpen, openDrawer, triggerAction } = useAiStore();

  const mockActive = hydrated && rawMockActive;
  const mockFinished = hydrated && rawMockFinished;
  const question = data?.question;
  const mockInProgress = mockActive && !mockFinished;
  const mockOutcome = questionId && mockActive && mockFinished ? mockOutcomes[questionId] : undefined;

  const [revealed, setRevealed] = useState(false);
  const [peekedBeforeSubmit, setPeekedBeforeSubmit] = useState(false);
  const [submittedInSession, setSubmittedInSession] = useState(false);
  const [checkedRubric, setCheckedRubric] = useState<Record<number, boolean>>({});
  const [mistakeReason, setMistakeReason] = useState<string>("");
  const [notesMd, setNotesMd] = useState("");
  const [localOutcome, setLocalOutcome] = useState<boolean | null>(null);
  const [metaSavedTip, setMetaSavedTip] = useState(false);
  const [draftPreviewMode, setDraftPreviewMode] = useState(false);
  const lastSyncedQuestionIdRef = useRef<number | null>(null);

  // Reset per-question interactive state when switching questions
  useEffect(() => {
    setRevealed(false);
    setPeekedBeforeSubmit(false);
    setSubmittedInSession(false);
    setCheckedRubric({});
    setLocalOutcome(null);
    setMetaSavedTip(false);
    setDraftPreviewMode(false);
    lastSyncedQuestionIdRef.current = null;
  }, [questionId]);

  useEffect(() => {
    if (question?.studyRecord && lastSyncedQuestionIdRef.current !== question.id) {
      lastSyncedQuestionIdRef.current = question.id;
      setMistakeReason(question.studyRecord.mistakeReason ?? "");
      setNotesMd(question.studyRecord.notesMd ?? "");
    }
  }, [question]);

  // Sync post-mock outcome display
  useEffect(() => {
    if (mockActive && mockFinished && mockOutcome && mockOutcome.isCorrect !== null) {
      setLocalOutcome(mockOutcome.isCorrect);
      setSubmittedInSession(true);
    }
  }, [mockActive, mockFinished, mockOutcome]);

  const currentAnswer =
    hydrated && questionId
      ? mockActive
        ? mockAnswers[questionId]
        : practiceDrafts[questionId]
      : undefined;

  const setAnswer = (qId: number, value: unknown) => {
    if (mockActive) {
      setMockAnswer(qId, value);
    } else {
      setPracticeDraft(qId, value);
    }
  };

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

  const objective = question ? isObjectiveQuestion(question.questionType) : false;
  const options = useMemo(() => {
    if (!question) return [];
    return question.questionType === "true_false" &&
      (!question.optionsJson || question.optionsJson.length === 0)
      ? [
          { key: "T", text: "正确" },
          { key: "F", text: "错误" },
        ]
      : question.optionsJson ?? [];
  }, [question]);

  // Keyboard shortcuts for fast practice flow
  useEffect(() => {
    if (!question || disableShortcuts || aiDrawerOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "ArrowLeft" && hasPrev) {
        e.preventDefault();
        onPrev();
        return;
      }
      if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        onNext();
        return;
      }
      if (e.key.toLowerCase() === "b" && !mockInProgress) {
        e.preventDefault();
        handleBookmarkToggle();
        return;
      }

      const locked = submittedInSession || mockFinished;
      if (!locked && objective && question) {
        const numIdx = ["1", "2", "3", "4", "5", "6"].indexOf(e.key);
        const letterKey = ["a", "b", "c", "d", "e", "f"].includes(e.key.toLowerCase())
          ? e.key.toUpperCase()
          : numIdx >= 0
            ? options[numIdx]?.key
            : undefined;

        if (letterKey) {
          const matchedOpt = options.find(
            (o) =>
              o.key.toUpperCase() === letterKey ||
              (question.questionType === "true_false" &&
                ((letterKey === "A" && o.key === "T") || (letterKey === "B" && o.key === "F"))),
          );
          if (matchedOpt) {
            e.preventDefault();
            if (question.questionType === "multiple_choice") {
              toggleMultiOption(matchedOpt.key);
            } else {
              setAnswer(question.id, matchedOpt.key);
            }
            return;
          }
        }
      }

      if (e.key === "Enter") {
        if (mockInProgress) {
          if (hasNext) {
            e.preventDefault();
            onNext();
          }
          return;
        }
        if (
          objective &&
          !submittedInSession &&
          currentAnswer !== undefined &&
          currentAnswer !== "" &&
          (!Array.isArray(currentAnswer) || currentAnswer.length > 0)
        ) {
          e.preventDefault();
          handleObjectiveSubmit();
        } else if (submittedInSession && hasNext) {
          e.preventDefault();
          onNext();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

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
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        <span>正在加载题目 #{questionId}...</span>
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

  const isFlagged = Boolean(mockFlags[question.id]);
  const optionsLocked = mockFinished || (!mockInProgress && submittedInSession);
  const canResolveMistake =
    !mockInProgress &&
    !question.studyRecord.resolvedMistake &&
    (question.studyRecord.wrongCount > 0 || question.studyRecord.isCorrect === false);

  function toggleMultiOption(key: string) {
    if (!question || optionsLocked) return;
    const prev = Array.isArray(currentAnswer) ? (currentAnswer as string[]) : [];
    const next = prev.includes(key)
      ? prev.filter((item) => item !== key)
      : [...prev, key];
    setAnswer(question.id, next);
  }

  async function handleObjectiveSubmit() {
    if (!question || submittedInSession) return;
    const res = await submitAttempt.mutateAsync({
      id: question.id,
      submittedAnswer: currentAnswer,
      notesMd,
    });
    const ok = Boolean(res.isCorrect);
    setLocalOutcome(ok);
    setSubmittedInSession(true);
    setRevealed(true);
    onAttemptCompleted?.(question.id, ok);
  }

  async function handleManualOverrideCorrect() {
    if (!question) return;
    await submitAttempt.mutateAsync({
      id: question.id,
      isCorrect: true,
      overrideJudgment: true,
      notesMd,
    });
    setLocalOutcome(true);
    if (mockActive) {
      updateMockOutcome(question.id, { isCorrect: true });
    }
    onAttemptCompleted?.(question.id, true);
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
    setSubmittedInSession(true);
    setRevealed(true);
    if (mockActive) {
      updateMockOutcome(question.id, {
        isCorrect,
        selfScore: question.rubricJson ? earnedRubricScore : null,
      });
    }
    onAttemptCompleted?.(question.id, isCorrect);
  }

  async function handleRedo() {
    if (!question) return;
    clearPracticeDraft(question.id);
    setSubmittedInSession(false);
    setLocalOutcome(null);
    setRevealed(false);
    setPeekedBeforeSubmit(false);
    setCheckedRubric({});
  }

  async function handleResolveMistake() {
    if (!question) return;
    await submitAttempt.mutateAsync({
      id: question.id,
      resolveMistake: true,
    });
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
          {question.derivationType && (
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 font-medium text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
              {getDerivationTypeLabel(question.derivationType)}
            </span>
          )}
          {question.source && (
            <span className="text-slate-500 dark:text-slate-400">
              {question.source}
              {question.year ? ` · ${question.year}` : ""}
            </span>
          )}
          {question.studyRecord.wrongCount > 0 && !mockInProgress && (
            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              错 {question.studyRecord.wrongCount} 次
            </span>
          )}
          {question.studyRecord.reviewStage > 0 && !mockInProgress && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              复习 L{question.studyRecord.reviewStage}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {mockInProgress ? (
            <>
              <button
                type="button"
                onClick={() => toggleMockFlag(question.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition ${
                  isFlagged
                    ? "border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300"
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{isFlagged ? "已标星疑难" : "标星复查"}</span>
              </button>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                闭卷模考中 · 交卷解锁解析与 AI
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenDerive(question)}
                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50/70 px-2.5 py-1.5 font-medium text-violet-700 hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>以题生题</span>
              </button>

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

              {canResolveMistake && (
                <button
                  type="button"
                  disabled={submitAttempt.isPending}
                  onClick={handleResolveMistake}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                  title="标记已彻底掌握并从错题本移出"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{mode === "mistakes" ? "移出错题本" : "已掌握"}</span>
                </button>
              )}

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
                title="编辑题目"
                onClick={() => onEditQuestion(question)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-blue-950/40"
              >
                <Pencil className="h-3.5 w-3.5" />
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
            </>
          )}
        </div>
      </div>

      {/* Parent Question Backlink */}
      {question.parentQuestion && !mockInProgress && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-200 bg-violet-50/50 px-3 py-2 text-xs dark:border-violet-900 dark:bg-violet-950/20">
          <div className="flex min-w-0 items-center gap-2 text-violet-800 dark:text-violet-300">
            <CornerUpLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="shrink-0 font-medium">
              源自母题 #{question.parentQuestion.id}：
            </span>
            <span className="truncate text-slate-600 dark:text-slate-300">
              <InlineMathText text={question.parentQuestion.stemPreview} />
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectQuestion(question.parentQuestion!.id)}
            className="shrink-0 rounded-md border border-violet-300 bg-white px-2.5 py-1 font-medium text-violet-700 hover:bg-violet-50 dark:border-violet-800 dark:bg-slate-900 dark:text-violet-300"
          >
            回看母题
          </button>
        </div>
      )}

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
                const showCorrectHighlight =
                  (mockFinished || submittedInSession) &&
                  String(question.answerJson ?? "").toUpperCase() === opt.key.toUpperCase();
                const showWrongHighlight =
                  (mockFinished || submittedInSession) && selected && !showCorrectHighlight;

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={optionsLocked}
                    onClick={() => setAnswer(question.id, opt.key)}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition ${
                      showCorrectHighlight
                        ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40"
                        : showWrongHighlight
                          ? "border-rose-500 bg-rose-50/70 dark:border-rose-500 dark:bg-rose-950/40"
                          : selected
                            ? "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    } ${optionsLocked ? "cursor-default" : ""}`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                        showCorrectHighlight
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : showWrongHighlight
                            ? "border-rose-600 bg-rose-600 text-white"
                            : selected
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
                const expectedArr = Array.isArray(question.answerJson)
                  ? question.answerJson.map((x) => String(x).toUpperCase())
                  : [];
                const isExpected =
                  (mockFinished || submittedInSession) &&
                  expectedArr.includes(opt.key.toUpperCase());

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={optionsLocked}
                    onClick={() => toggleMultiOption(opt.key)}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition ${
                      isExpected
                        ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/30"
                        : selected
                          ? "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    } ${optionsLocked ? "cursor-default" : ""}`}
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
                disabled={optionsLocked}
                value={typeof currentAnswer === "string" ? currentAnswer : ""}
                onChange={(e) => setAnswer(question.id, e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !mockInProgress &&
                    !submittedInSession &&
                    currentAnswer
                  ) {
                    e.preventDefault();
                    handleObjectiveSubmit();
                  }
                }}
                placeholder="输入最终数值或表达式..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-base outline-none focus:border-blue-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-900/50 sm:text-sm"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              草稿推导 / 思路演算区（支持 Markdown + LaTeX `$...$`）
            </label>
            <button
              type="button"
              onClick={() => setDraftPreviewMode((v) => !v)}
              className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              {draftPreviewMode ? "继续编辑草稿" : "公式渲染预览"}
            </button>
          </div>
          {draftPreviewMode ? (
            <div className="min-h-[120px] rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/40">
              <MarkdownRenderer
                content={
                  typeof currentAnswer === "string" && currentAnswer.trim()
                    ? currentAnswer
                    : "*（暂无草稿内容）*"
                }
              />
            </div>
          ) : (
            <textarea
              rows={5}
              value={typeof currentAnswer === "string" ? currentAnswer : ""}
              onChange={(e) => setAnswer(question.id, e.target.value)}
              placeholder="先写出辅助函数构造思路、关键边界条件或算法核心逻辑，再对照参考解法踩点自评..."
              className="w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:text-xs"
            />
          )}
        </div>
      )}

      {/* Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!mockInProgress && objective && (
            <>
              {!submittedInSession ? (
                <button
                  type="button"
                  disabled={
                    submitAttempt.isPending ||
                    currentAnswer === undefined ||
                    currentAnswer === "" ||
                    (Array.isArray(currentAnswer) && currentAnswer.length === 0)
                  }
                  onClick={handleObjectiveSubmit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitAttempt.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>提交判题 (Enter)</span>
                </button>
              ) : (
                !mockFinished && (
                  <button
                    type="button"
                    onClick={handleRedo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>再练一次</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => {
                  if (!revealed && !submittedInSession) setPeekedBeforeSubmit(true);
                  setRevealed((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{revealed ? "隐藏解析" : "查看解析"}</span>
              </button>
            </>
          )}

          {!mockInProgress && !objective && (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{revealed ? "收起参考解法与评分点" : "展开参考解法与踩点自评"}</span>
            </button>
          )}

          {mockInProgress && (
            <span className="text-xs text-slate-500">
              {currentAnswer !== undefined &&
              currentAnswer !== "" &&
              (!Array.isArray(currentAnswer) || currentAnswer.length > 0)
                ? "✓ 本题作答已暂存，交卷后统一批改"
                : "选择或填写答案后将自动保存"}
            </span>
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

      {/* Peek Warning */}
      {peekedBeforeSubmit && !submittedInSession && !mockInProgress && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
          提示：你已提前查看了解析，建议重练一遍巩固记忆。
        </div>
      )}

      {/* Outcome Banner */}
      {localOutcome !== null && !mockInProgress && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium sm:px-4 ${
            localOutcome
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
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
            {!localOutcome && question.questionType === "fill_blank" && (
              <button
                type="button"
                disabled={submitAttempt.isPending}
                onClick={handleManualOverrideCorrect}
                className="rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
              >
                答案等价？改判为正确
              </button>
            )}
          </div>
          {objective && (
            <span className="font-mono">
              参考答案：{formatStandardAnswer(question.answerJson)}
            </span>
          )}
        </div>
      )}

      {/* Solutions, Rubric Self-Evaluation, Pitfalls & Reflection */}
      {!mockInProgress && revealed && (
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

              <div className="flex flex-wrap items-center justify-between gap-2">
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
                {localOutcome === null && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    记得点击自评以保存本次进度
                  </span>
                )}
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

      {/* Question Extension & Derivation Channel (Compact bar when empty, card when derived children exist) */}
      {!mockInProgress && (
        <div className="space-y-2.5 rounded-xl border border-violet-200/80 bg-violet-50/30 px-3.5 py-2.5 dark:border-violet-900/70 dark:bg-violet-950/15">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-900 dark:text-violet-200">
              <GitBranch className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              <span>
                {question.derivedQuestions.length > 0
                  ? `题目扩展延伸（已衍生 ${question.derivedQuestions.length} 题）`
                  : "以题生题延伸通道"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => onOpenDerive(question)}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 font-medium text-white hover:bg-violet-700"
              >
                <Sparkles className="h-3 w-3" />
                <span>AI 衍生变式 / 进阶</span>
              </button>
              <button
                type="button"
                onClick={() => onManualAddDerived(question)}
                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 py-1 font-medium text-violet-700 hover:bg-violet-50 dark:border-violet-800 dark:bg-slate-900 dark:text-violet-300"
              >
                <Plus className="h-3 w-3" />
                <span>手动添加</span>
              </button>
            </div>
          </div>

          {question.derivedQuestions.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {question.derivedQuestions.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => onSelectQuestion(child.id)}
                  className="flex flex-col gap-1 rounded-lg border border-violet-200/80 bg-white p-2.5 text-left text-xs transition hover:border-violet-400 dark:border-violet-900 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-violet-700 dark:text-violet-300">
                      {getDerivationTypeLabel(child.derivationType || "variant")} ·{" "}
                      {getQuestionTypeLabel(child.questionType)}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="text-slate-400">
                        {DIFFICULTY_LABELS[child.difficulty] ?? child.difficulty}
                      </span>
                      {child.isCorrect === true && (
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      )}
                      {child.isCorrect === false && (
                        <XCircle className="h-3 w-3 text-rose-500" />
                      )}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-slate-600 dark:text-slate-300">
                    <InlineMathText text={child.stemPreview} />
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Quick Navigation Bar when solution is expanded */}
      {revealed && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            快捷键：A-D/1-4 选答案 · Enter 提交/下一题 · ←/→ 切题 · B 收藏
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={onPrev}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-300"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>上一题</span>
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
            >
              <span>下一题</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
