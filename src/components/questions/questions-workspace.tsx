"use client";

import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Layers,
  ListFilter,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useSeedStarterData } from "@/hooks/use-knowledge-base";
import {
  type QuestionMode,
  type QuestionSummaryItem,
  useInfiniteQuestions,
  useQuestionStats,
} from "@/hooks/use-questions";
import {
  getQuestionTypeLabel,
  MISTAKE_REASONS,
  QUESTION_TYPES,
} from "@/lib/questions";
import { usePracticeStore } from "@/stores/practice-store";
import { QuestionCreatorModal } from "./question-creator-modal";
import { QuestionRunner } from "./question-runner";

const SUBJECT_OPTIONS = [
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "数据结构",
  "计算机组成原理",
  "操作系统",
  "计算机网络",
  "专业课",
];

function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

interface QuestionsWorkspaceProps {
  initialMode?: QuestionMode;
  initialQuestionId?: number | null;
  initialSubject?: string;
  initialArticleSlug?: string;
  initialPoint?: string;
}

export function QuestionsWorkspace({
  initialMode = "all",
  initialQuestionId = null,
  initialSubject = "",
  initialArticleSlug = "",
  initialPoint = "",
}: QuestionsWorkspaceProps) {
  const router = useRouter();
  const mode = initialMode;
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [subject, setSubject] = useState(initialSubject);
  const [articleSlugFilter, setArticleSlugFilter] = useState(initialArticleSlug);
  const [pointFilter, setPointFilter] = useState(initialPoint);
  const [questionType, setQuestionType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [mistakeReason, setMistakeReason] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(initialQuestionId);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  const [mockMinutes, setMockMinutes] = useState(180);
  const [mockCount, setMockCount] = useState(10);
  const [startingMock, setStartingMock] = useState(false);

  const {
    mockActive,
    mockFinished,
    mockQuestions,
    mockRemainingSeconds,
    draftAnswers,
    submittedOutcomes,
    startMockExam,
    tickMockTimer,
    finishMockExam,
    exitMockExam,
  } = usePracticeStore();

  const statsQuery = useQuestionStats();
  const seedStarter = useSeedStarterData();

  useEffect(() => {
    setArticleSlugFilter(initialArticleSlug);
    setPointFilter(initialPoint);
  }, [initialArticleSlug, initialPoint]);

  useEffect(() => {
    if (initialQuestionId) {
      setSelectedId(initialQuestionId);
    }
  }, [initialQuestionId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!mockActive || mockFinished) return;
    const interval = setInterval(() => {
      tickMockTimer();
    }, 1000);
    return () => clearInterval(interval);
  }, [mockActive, mockFinished, tickMockTimer]);

  const listQuery = useInfiniteQuestions(
    {
      mode: mode === "mock" ? "all" : mode,
      q: debouncedQuery || undefined,
      subject: subject || undefined,
      questionType: questionType || undefined,
      difficulty: difficulty || undefined,
      articleSlug: articleSlugFilter || undefined,
      point: pointFilter || undefined,
      mistakeReason: mode === "mistakes" && mistakeReason ? mistakeReason : undefined,
    },
    !mockActive && mode !== "mock",
  );

  const regularItems = useMemo(
    () => listQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [listQuery.data],
  );

  const activeItems = mockActive ? mockQuestions : regularItems;

  // Auto-select first item only when nothing is selected (preserves ?id= deep-links)
  useEffect(() => {
    if (activeItems.length === 0) {
      if (!initialQuestionId) setSelectedId(null);
      return;
    }
    if (!selectedId) {
      setSelectedId(activeItems[0].id);
    }
  }, [activeItems, selectedId, initialQuestionId]);

  const currentIndex = useMemo(
    () => activeItems.findIndex((item) => item.id === selectedId),
    [activeItems, selectedId],
  );

  async function handleLaunchMock() {
    setStartingMock(true);
    try {
      const params = new URLSearchParams({
        mode: "mock",
        limit: String(mockCount),
      });
      if (subject) params.set("subject", subject);
      if (difficulty) params.set("difficulty", difficulty);
      const res = await fetch(`/api/questions?${params.toString()}`);
      const data = (await res.json()) as { items?: QuestionSummaryItem[] };
      const picked = data.items ?? [];
      if (picked.length > 0) {
        startMockExam(picked, mockMinutes);
        setSelectedId(picked[0].id);
      }
    } finally {
      setStartingMock(false);
    }
  }

  const tabs: Array<{
    id: QuestionMode;
    href: string;
    label: string;
    count?: number;
    icon: typeof Layers;
  }> = [
    { id: "all", href: "/questions", label: "题库刷题", count: statsQuery.data?.total, icon: Layers },
    { id: "due", href: "/questions/due", label: "今日待复习", count: statsQuery.data?.due, icon: RotateCcw },
    { id: "mistakes", href: "/questions/mistakes", label: "错题本", count: statsQuery.data?.mistakes, icon: AlertTriangle },
    { id: "bookmarked", href: "/questions/bookmarked", label: "收藏夹", count: statsQuery.data?.bookmarked, icon: Bookmark },
    { id: "mock", href: "/questions/mock", label: "限时模考", icon: Clock },
  ];

  const mockCorrectCount = Object.values(submittedOutcomes).filter(Boolean).length;
  const mockSubmittedCount = Object.keys(submittedOutcomes).length;

  return (
    <div className="mx-auto max-w-7xl space-y-3.5 px-3 py-4 sm:space-y-4 sm:px-4 sm:py-6">
      {/* Top Mode Tabs & Actions */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-3">
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = (mockActive ? "mock" : mode) === tab.id;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                onClick={(e) => {
                  if (mockActive && tab.id !== "mock") {
                    if (!window.confirm("当前正在限时模考中，确定退出模考并切换模式？")) {
                      e.preventDefault();
                      return;
                    }
                    exitMockExam();
                  }
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                  active
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active
                        ? "bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCreatorOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>录入题目</span>
        </button>
      </div>

      {/* Active Timed Mock Exam Banner */}
      {mockActive && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs dark:border-blue-900 dark:bg-blue-950/30">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-blue-700 dark:text-blue-300">
              <Clock className="h-4 w-4" />
              <span>{formatDuration(mockRemainingSeconds)}</span>
            </div>
            <span className="text-slate-700 dark:text-slate-300">
              已判题 {mockSubmittedCount} / {mockQuestions.length} · 正确 {mockCorrectCount}
            </span>
            {mockFinished && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                模考已结束，可继续逐题复盘解析
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!mockFinished && (
              <button
                type="button"
                onClick={finishMockExam}
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                结束计时交卷
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                exitMockExam();
                router.push("/questions");
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              退出模考
            </button>
          </div>
        </div>
      )}

      {/* Mock Launcher View when mock tab selected and not yet started */}
      {mode === "mock" && !mockActive ? (
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-5 flex items-center gap-2.5">
            <Target className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-semibold">限时全真模拟考场</h2>
              <p className="text-xs text-slate-500">
                按科目/难度随机抽题组卷，训练 3 小时考场时间分配与高压准确率。
              </p>
            </div>
          </div>

          <div className="grid gap-4 text-xs sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">限定科目</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">全科混合抽题</option>
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">题目难度</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">全部难度</option>
                <option value="easy">基础</option>
                <option value="medium">中等</option>
                <option value="hard">压轴</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">模考时长</span>
              <select
                value={mockMinutes}
                onChange={(e) => setMockMinutes(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value={30}>30 分钟（专题快测）</option>
                <option value={60}>60 分钟（强化训练）</option>
                <option value={120}>120 分钟（半卷模拟）</option>
                <option value={180}>180 分钟（考研标准整卷）</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">抽题数量</span>
              <select
                value={mockCount}
                onChange={(e) => setMockCount(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value={5}>5 题</option>
                <option value={10}>10 题</option>
                <option value={20}>20 题</option>
                <option value={30}>30 题</option>
              </select>
            </label>
          </div>

          <div className="mt-6 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              当前题库共 {statsQuery.data?.total ?? 0} 题
            </span>
            <button
              type="button"
              disabled={startingMock || (statsQuery.data?.total ?? 0) === 0}
              onClick={handleLaunchMock}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {startingMock ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>开始限时模考</span>
            </button>
          </div>
        </div>
      ) : (
        /* Main Split Practice Layout */
        <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[320px_1fr] xl:grid-cols-[350px_1fr]">
          {/* Mobile/Tablet Question List & Filter Trigger Bar */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileListOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ListFilter className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{mockActive ? "打开模考答题卡" : "题目列表与筛选"}</span>
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeItems.length > 0 && currentIndex >= 0
                ? `第 ${currentIndex + 1} / ${activeItems.length} 题`
                : `共 ${activeItems.length} 题`}
            </span>
          </div>

          {/* Mobile/Tablet Backdrop */}
          {mobileListOpen && (
            <div
              aria-hidden="true"
              onClick={() => setMobileListOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
            />
          )}

          {/* Left Question List / Mock Answer Card */}
          <aside
            className={`${
              mobileListOpen
                ? "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(88vw,360px)] flex-col gap-3 border-r border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-950"
                : "hidden"
            } lg:sticky lg:top-20 lg:z-auto lg:flex lg:h-auto lg:max-h-[calc(100dvh-7.5rem)] lg:w-auto lg:flex-col lg:gap-3 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-4 lg:shadow-none lg:dark:border-slate-800 lg:dark:bg-slate-950`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800 lg:hidden">
              <span className="text-sm font-semibold">
                {mockActive ? "模考答题卡" : "题目列表与筛选"}
              </span>
              <button
                type="button"
                aria-label="关闭题目列表"
                onClick={() => setMobileListOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mockActive ? (
              <div className="space-y-3 overflow-y-auto">
                <div className="hidden text-xs font-semibold text-slate-600 dark:text-slate-300 lg:block">
                  模考答题卡
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {mockQuestions.map((q, idx) => {
                    const active = q.id === selectedId;
                    const outcome = submittedOutcomes[q.id];
                    const hasDraft =
                      draftAnswers[q.id] !== undefined && draftAnswers[q.id] !== "";

                    let statusClass =
                      "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
                    if (outcome === true) {
                      statusClass =
                        "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300";
                    } else if (outcome === false) {
                      statusClass =
                        "border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300";
                    } else if (hasDraft) {
                      statusClass =
                        "border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300";
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(q.id);
                          setMobileListOpen(false);
                        }}
                        className={`rounded-lg border py-2 font-mono text-xs font-semibold transition ${statusClass} ${
                          active ? "ring-2 ring-blue-500" : ""
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                {/* Search & Filters */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="搜题干、来源或考点..."
                      className="w-full bg-transparent text-xs outline-none"
                    />
                    {searchInput && (
                      <button type="button" onClick={() => setSearchInput("")}>
                        <X className="h-3 w-3 text-slate-400" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                    >
                      <option value="">全部科目</option>
                      {SUBJECT_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>

                    <select
                      value={questionType}
                      onChange={(e) => setQuestionType(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                    >
                      <option value="">全部题型</option>
                      {QUESTION_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                    >
                      <option value="">全部难度</option>
                      <option value="easy">基础</option>
                      <option value="medium">中等</option>
                      <option value="hard">压轴</option>
                    </select>

                    {mode === "mistakes" && (
                      <select
                        value={mistakeReason}
                        onChange={(e) => setMistakeReason(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                      >
                        <option value="">全部错因</option>
                        {MISTAKE_REASONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {(articleSlugFilter || pointFilter) && (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-blue-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-300">
                      <span className="truncate font-medium">
                        {pointFilter ? `知识点：${pointFilter}` : `笔记关联题`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setArticleSlugFilter("");
                          setPointFilter("");
                          router.push("/questions");
                        }}
                        className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 hover:bg-blue-100 dark:hover:bg-blue-900/60"
                      >
                        <X className="h-3 w-3" />
                        <span>清除</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Question List */}
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                  {listQuery.isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>加载题库中...</span>
                    </div>
                  ) : regularItems.length === 0 ? (
                    <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800">
                      <p>当前条件下暂无题目</p>
                      {(statsQuery.data?.total ?? 0) === 0 && (
                        <button
                          type="button"
                          disabled={seedStarter.isPending}
                          onClick={() => seedStarter.mutate()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{seedStarter.isPending ? "导入中..." : "导入清北理工示例题"}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {regularItems.map((item) => {
                        const active = item.id === selectedId;
                        const itemHref =
                          mode === "due" || mode === "mistakes" || mode === "bookmarked"
                            ? `/questions/${mode}/${item.id}`
                            : `/questions/${item.id}`;
                        return (
                          <Link
                            key={item.id}
                            href={itemHref}
                            onClick={() => setMobileListOpen(false)}
                            className={`block w-full rounded-lg border p-3 text-left transition ${
                              active
                                ? "border-blue-500 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30"
                                : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-blue-700 dark:text-blue-300">
                                {item.subject} · {getQuestionTypeLabel(item.questionType)}
                              </span>
                              <span className="flex items-center gap-1">
                                {item.studyRecord.isBookmarked && (
                                  <Bookmark className="h-3 w-3 text-amber-500" />
                                )}
                                {item.studyRecord.isCorrect === true && (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                )}
                                {item.studyRecord.isCorrect === false && (
                                  <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                )}
                              </span>
                            </div>
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                              {item.stemPreview}
                            </p>
                          </Link>
                        );
                      })}

                      {listQuery.hasNextPage && (
                        <button
                          type="button"
                          disabled={listQuery.isFetchingNextPage}
                          onClick={() => listQuery.fetchNextPage()}
                          className="w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                        >
                          {listQuery.isFetchingNextPage ? "加载中..." : "加载更多题目"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </aside>

          {/* Right Question Runner */}
          <main className="min-w-0">
            <QuestionRunner
              questionId={selectedId}
              hasPrev={currentIndex > 0}
              hasNext={currentIndex >= 0 && currentIndex < activeItems.length - 1}
              onPrev={() => {
                if (currentIndex > 0) {
                  const targetId = activeItems[currentIndex - 1].id;
                  if (mode === "mock" && mockActive) {
                    setSelectedId(targetId);
                  } else {
                    const href =
                      mode === "due" || mode === "mistakes" || mode === "bookmarked"
                        ? `/questions/${mode}/${targetId}`
                        : `/questions/${targetId}`;
                    router.push(href);
                  }
                }
              }}
              onNext={() => {
                if (currentIndex >= 0 && currentIndex < activeItems.length - 1) {
                  const targetId = activeItems[currentIndex + 1].id;
                  if (mode === "mock" && mockActive) {
                    setSelectedId(targetId);
                  } else {
                    const href =
                      mode === "due" || mode === "mistakes" || mode === "bookmarked"
                        ? `/questions/${mode}/${targetId}`
                        : `/questions/${targetId}`;
                    router.push(href);
                  }
                }
              }}
              onDeleted={() => {
                setSelectedId(null);
                if (mode !== "mock") {
                  router.push(mode === "all" ? "/questions" : `/questions/${mode}`);
                }
              }}
            />
          </main>
        </div>
      )}

      <QuestionCreatorModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={(newId) => {
          router.push(`/questions/${newId}`);
        }}
      />
    </div>
  );
}
