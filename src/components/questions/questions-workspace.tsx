"use client";

import {
  AlertTriangle,
  Award,
  Bookmark,
  CheckCircle2,
  Clock,
  GitBranch,
  History,
  Layers,
  ListFilter,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InlineMathText } from "@/components/markdown/inline-math-text";
import { useSeedStarterData } from "@/hooks/use-knowledge-base";
import {
  type QuestionDetailItem,
  type QuestionMode,
  type QuestionSummaryItem,
  useInfiniteQuestions,
  useMockBatchSubmit,
  usePrefetchQuestion,
  useQuestionStats,
} from "@/hooks/use-questions";
import {
  getDerivationTypeLabel,
  getQuestionTypeLabel,
  MISTAKE_REASONS,
  QUESTION_TYPES,
} from "@/lib/questions";
import { usePracticeStore } from "@/stores/practice-store";
import { QuestionCreatorModal } from "./question-creator-modal";
import { QuestionDeriveModal } from "./question-derive-modal";
import { QuestionRunner } from "./question-runner";

const DEFAULT_SUBJECT_OPTIONS = [
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "数据结构",
  "计算机组成原理",
  "操作系统",
  "计算机网络",
  "专业课",
];

const DIFFICULTY_BADGE: Record<string, { label: string; cls: string }> = {
  easy: {
    label: "基础",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  medium: {
    label: "中等",
    cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  },
  hard: {
    label: "压轴",
    cls: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  },
};

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function isAnswerProvided(val: unknown): boolean {
  if (val === undefined || val === null || val === "") return false;
  if (Array.isArray(val)) return val.length > 0;
  return true;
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
  const [statusFilter, setStatusFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("recent");
  const [mistakeReason, setMistakeReason] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(initialQuestionId);

  // Modals
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionDetailItem | null>(null);
  const [manualDerivedParent, setManualDerivedParent] = useState<{
    id: number;
    subject: string;
    tags?: string[];
  } | null>(null);
  const [deriveTarget, setDeriveTarget] = useState<QuestionDetailItem | null>(null);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Due-mode session pinning so completed items don't vanish mid-review
  const [dueSessionItems, setDueSessionItems] = useState<QuestionSummaryItem[]>([]);
  const [dueCompletedMap, setDueCompletedMap] = useState<Record<number, boolean>>({});

  // Mock launcher configuration state
  const [mockTitleInput, setMockTitleInput] = useState("全真限时模拟考场");
  const [mockSubjects, setMockSubjects] = useState<string[]>([]);
  const [mockTypes, setMockTypes] = useState<string[]>([]);
  const [mockScope, setMockScope] = useState<"all" | "unanswered" | "mistakes" | "due" | "bookmarked">("all");
  const [mockDifficulty, setMockDifficulty] = useState("");
  const [mockMinutes, setMockMinutes] = useState(180);
  const [mockCount, setMockCount] = useState(10);
  const [matchingMockCount, setMatchingMockCount] = useState<number | null>(null);
  const [countingMock, setCountingMock] = useState(false);
  const [startingMock, setStartingMock] = useState(false);
  const [mockLaunchError, setMockLaunchError] = useState("");
  const [answerCardFilter, setAnswerCardFilter] = useState<"all" | "unanswered" | "flagged" | "wrong">("all");

  const [hydrated, setHydrated] = useState(false);
  const [urlHydrated, setUrlHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const {
    focusMode: rawFocusMode,
    toggleFocusMode,
    mockActive: rawMockActive,
    mockFinished: rawMockFinished,
    mockTitle,
    mockQuestions: rawMockQuestions,
    mockRemainingSeconds,
    mockAnswers,
    mockFlags,
    mockOutcomes,
    mockSummary: rawMockSummary,
    mockHistory: rawMockHistory,
    startMockExam,
    syncMockTimer,
    completeMockExam,
    exitMockExam,
    clearMockHistory,
  } = usePracticeStore();

  const focusMode = hydrated && rawFocusMode;
  const mockActive = hydrated && rawMockActive;
  const mockFinished = hydrated && rawMockFinished;
  const mockQuestions = hydrated ? rawMockQuestions : [];
  const mockSummary = hydrated ? rawMockSummary : null;
  const mockHistory = hydrated ? rawMockHistory : [];

  const statsQuery = useQuestionStats();
  const seedStarter = useSeedStarterData();
  const mockBatchSubmit = useMockBatchSubmit();
  const prefetchQuestion = usePrefetchQuestion();
  const autoSubmittingRef = useRef(false);
  const directJumpIdRef = useRef<number | null>(initialQuestionId);

  // Hydrate filters from URL query string on initial client mount (preserves filters on refresh)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const qVal = sp.get("q");
    const subVal = sp.get("subject");
    const typeVal = sp.get("type");
    const diffVal = sp.get("difficulty");
    const statusVal = sp.get("status");
    const sortVal = sp.get("sort");
    const tagVal = sp.get("tag");
    const reasonVal = sp.get("mistakeReason");
    const idVal = sp.get("id");

    if (qVal) {
      setSearchInput(qVal);
      setDebouncedQuery(qVal);
    }
    if (subVal) setSubject(subVal);
    if (typeVal) setQuestionType(typeVal);
    if (diffVal) setDifficulty(diffVal);
    if (statusVal) setStatusFilter(statusVal);
    if (sortVal) setSortOrder(sortVal);
    if (tagVal) setTagFilter(tagVal);
    if (reasonVal) setMistakeReason(reasonVal);
    if (idVal && !initialQuestionId) {
      const n = Number(idVal);
      if (Number.isInteger(n) && n > 0) {
        directJumpIdRef.current = n;
        setSelectedId(n);
      }
    }
    setUrlHydrated(true);
  }, [initialQuestionId]);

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
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync URL query params in-place without triggering route unmount
  const syncUrlParams = useCallback(
    (nextSelectedId: number | null) => {
      if (typeof window === "undefined" || !urlHydrated || mockActive || mode === "mock") return;
      const basePath = mode === "all" ? "/questions" : `/questions/${mode}`;
      const params = new URLSearchParams();
      if (nextSelectedId) params.set("id", String(nextSelectedId));
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (subject) params.set("subject", subject);
      if (questionType) params.set("type", questionType);
      if (difficulty) params.set("difficulty", difficulty);
      if (statusFilter) params.set("status", statusFilter);
      if (sortOrder && sortOrder !== "recent") params.set("sort", sortOrder);
      if (tagFilter) params.set("tag", tagFilter);
      if (mode === "mistakes" && mistakeReason) params.set("mistakeReason", mistakeReason);
      if (articleSlugFilter) params.set("articleSlug", articleSlugFilter);
      if (pointFilter) params.set("point", pointFilter);

      const qs = params.toString();
      const targetUrl = qs ? `${basePath}?${qs}` : basePath;
      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.replaceState(null, "", targetUrl);
      }
    },
    [
      urlHydrated,
      mockActive,
      mode,
      debouncedQuery,
      subject,
      questionType,
      difficulty,
      statusFilter,
      sortOrder,
      tagFilter,
      mistakeReason,
      articleSlugFilter,
      pointFilter,
    ],
  );

  useEffect(() => {
    syncUrlParams(selectedId);
  }, [selectedId, syncUrlParams]);

  // Batch submit mock exam handler
  const handleSubmitMockExam = useCallback(
    async (isAutoTimeout = false) => {
      if (!mockActive || mockFinished || mockBatchSubmit.isPending) return;
      if (!isAutoTimeout) {
        const unansweredCount = mockQuestions.filter(
          (q) => !isAnswerProvided(mockAnswers[q.id]),
        ).length;
        if (
          unansweredCount > 0 &&
          !window.confirm(
            `还有 ${unansweredCount} 道题未作答，确定提前交卷并批改吗？`,
          )
        ) {
          return;
        }
      }

      const serializedAnswers: Record<string, unknown> = {};
      for (const q of mockQuestions) {
        if (mockAnswers[q.id] !== undefined) {
          serializedAnswers[String(q.id)] = mockAnswers[q.id];
        }
      }

      const res = await mockBatchSubmit.mutateAsync({
        questionIds: mockQuestions.map((q) => q.id),
        answers: serializedAnswers,
      });

      completeMockExam(res.outcomes, res.summary);
      setAnswerCardFilter(res.summary.wrongCount > 0 ? "wrong" : "all");
    },
    [mockActive, mockFinished, mockBatchSubmit, mockQuestions, mockAnswers, completeMockExam],
  );

  // Accurate timestamp-based timer loop + auto-submit on timeout
  useEffect(() => {
    if (!mockActive || mockFinished) {
      autoSubmittingRef.current = false;
      return;
    }
    const check = () => {
      const rem = syncMockTimer();
      if (rem <= 0 && !autoSubmittingRef.current) {
        autoSubmittingRef.current = true;
        handleSubmitMockExam(true);
      }
    };
    check();
    const interval = setInterval(check, 500);
    return () => clearInterval(interval);
  }, [mockActive, mockFinished, syncMockTimer, handleSubmitMockExam]);

  // Warn before accidental browser refresh/tab close during closed-book mock exam
  useEffect(() => {
    if (!mockActive || mockFinished) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [mockActive, mockFinished]);

  // Live count preview in mock launcher
  useEffect(() => {
    if (mode !== "mock" || mockActive) return;
    let cancelled = false;
    setCountingMock(true);
    const params = new URLSearchParams({
      mode: "mock",
      dryRun: "1",
      sourceScope: mockScope,
    });
    if (mockSubjects.length > 0) params.set("subjects", mockSubjects.join(","));
    if (mockTypes.length > 0) params.set("questionTypes", mockTypes.join(","));
    if (mockDifficulty) params.set("difficulty", mockDifficulty);

    fetch(`/api/questions?${params.toString()}`)
      .then((r) => r.json())
      .then((data: { totalCount?: number }) => {
        if (!cancelled) setMatchingMockCount(data.totalCount ?? 0);
      })
      .catch(() => {
        if (!cancelled) setMatchingMockCount(null);
      })
      .finally(() => {
        if (!cancelled) setCountingMock(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, mockActive, mockScope, mockSubjects, mockTypes, mockDifficulty]);

  const listQuery = useInfiniteQuestions(
    {
      mode: mode === "mock" ? "all" : mode,
      q: debouncedQuery || undefined,
      subject: subject || undefined,
      questionType: questionType || undefined,
      difficulty: difficulty || undefined,
      tag: tagFilter || undefined,
      articleSlug: articleSlugFilter || undefined,
      point: pointFilter || undefined,
      mistakeReason: mode === "mistakes" && mistakeReason ? mistakeReason : undefined,
      status: statusFilter || undefined,
      sort: sortOrder || undefined,
    },
    !mockActive && mode !== "mock",
  );

  const rawFetchedItems = useMemo(
    () => listQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [listQuery.data],
  );

  const filterSignature = useMemo(
    () =>
      JSON.stringify({
        mode,
        debouncedQuery,
        subject,
        questionType,
        difficulty,
        statusFilter,
        sortOrder,
        tagFilter,
        mistakeReason,
        articleSlugFilter,
        pointFilter,
      }),
    [
      mode,
      debouncedQuery,
      subject,
      questionType,
      difficulty,
      statusFilter,
      sortOrder,
      tagFilter,
      mistakeReason,
      articleSlugFilter,
      pointFilter,
    ],
  );
  const lastFilterSignatureRef = useRef<string>(filterSignature);
  const pendingFilterSelectRef = useRef(false);

  // Reset pinned due session items when filters or mode change
  useEffect(() => {
    setDueSessionItems([]);
    setDueCompletedMap({});
  }, [filterSignature]);

  // Pin due items within the same filter session so completed items don't vanish mid-review
  useEffect(() => {
    if (mode !== "due") return;
    setDueSessionItems((prev) => {
      if (prev.length === 0) return rawFetchedItems;
      const fetchedMap = new Map(rawFetchedItems.map((i) => [i.id, i]));
      const merged = prev.map((oldItem) => fetchedMap.get(oldItem.id) ?? oldItem);
      const existingIds = new Set(merged.map((m) => m.id));
      for (const item of rawFetchedItems) {
        if (!existingIds.has(item.id)) merged.push(item);
      }
      return merged;
    });
  }, [mode, rawFetchedItems]);

  const regularItems = mode === "due" ? dueSessionItems : rawFetchedItems;

  const filteredMockQuestions = useMemo(() => {
    if (!mockActive) return [];
    return mockQuestions.filter((q) => {
      if (answerCardFilter === "unanswered") return !isAnswerProvided(mockAnswers[q.id]);
      if (answerCardFilter === "flagged") return Boolean(mockFlags[q.id]);
      if (answerCardFilter === "wrong") {
        const outcome = mockOutcomes[q.id];
        return outcome?.isObjective && outcome.isCorrect === false;
      }
      return true;
    });
  }, [mockActive, mockQuestions, answerCardFilter, mockAnswers, mockFlags, mockOutcomes]);

  const activeItems = mockActive ? mockQuestions : regularItems;

  useEffect(() => {
    const filtersChanged = lastFilterSignatureRef.current !== filterSignature;
    if (filtersChanged) {
      lastFilterSignatureRef.current = filterSignature;
      pendingFilterSelectRef.current = true;
      directJumpIdRef.current = null;
    }

    if (listQuery.isLoading || listQuery.isFetching) {
      return;
    }

    if (activeItems.length === 0) {
      pendingFilterSelectRef.current = false;
      if (!directJumpIdRef.current) {
        setSelectedId(null);
      }
      return;
    }

    const shouldReselectAfterFilter = pendingFilterSelectRef.current;
    pendingFilterSelectRef.current = false;

    // Preserve explicit direct jumps (parent/derived/newly created/deep link) unless filters changed
    if (
      selectedId !== null &&
      !shouldReselectAfterFilter &&
      (directJumpIdRef.current === selectedId || activeItems.some((i) => i.id === selectedId))
    ) {
      return;
    }

    if (
      selectedId === null ||
      (shouldReselectAfterFilter && !activeItems.some((i) => i.id === selectedId))
    ) {
      setSelectedId(activeItems[0].id);
    }
  }, [activeItems, selectedId, filterSignature, listQuery.isLoading, listQuery.isFetching]);

  const currentIndex = useMemo(
    () => activeItems.findIndex((item) => item.id === selectedId),
    [activeItems, selectedId],
  );

  // Prefetch next & previous questions for instant navigation
  useEffect(() => {
    if (currentIndex < 0) return;
    prefetchQuestion(activeItems[currentIndex + 1]?.id);
    prefetchQuestion(activeItems[currentIndex - 1]?.id);
  }, [currentIndex, activeItems, prefetchQuestion]);

  async function handleLaunchMock() {
    setStartingMock(true);
    setMockLaunchError("");
    try {
      const params = new URLSearchParams({
        mode: "mock",
        limit: String(mockCount),
        sourceScope: mockScope,
      });
      if (mockSubjects.length > 0) params.set("subjects", mockSubjects.join(","));
      if (mockTypes.length > 0) params.set("questionTypes", mockTypes.join(","));
      if (mockDifficulty) params.set("difficulty", mockDifficulty);

      const res = await fetch(`/api/questions?${params.toString()}`);
      const data = (await res.json()) as { items?: QuestionSummaryItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "抽题组卷失败");
      }
      const picked = data.items ?? [];
      if (picked.length === 0) {
        setMockLaunchError("当前筛选条件下没有可用题目，请放宽条件后重试。");
        return;
      }
      startMockExam(picked, mockMinutes, mockTitleInput.trim() || "全真限时模拟考场");
      setAnswerCardFilter("all");
      directJumpIdRef.current = picked[0].id;
      setSelectedId(picked[0].id);
    } catch (error) {
      setMockLaunchError(error instanceof Error ? error.message : "启动模考失败");
    } finally {
      setStartingMock(false);
    }
  }

  function clearAllFilters() {
    setSearchInput("");
    setDebouncedQuery("");
    setSubject("");
    setQuestionType("");
    setDifficulty("");
    setStatusFilter("");
    setSortOrder("recent");
    setTagFilter("");
    setMistakeReason("");
    setArticleSlugFilter("");
    setPointFilter("");
  }

  const hasAnyFilter = Boolean(
    debouncedQuery ||
      subject ||
      questionType ||
      difficulty ||
      statusFilter ||
      tagFilter ||
      mistakeReason ||
      articleSlugFilter ||
      pointFilter ||
      (sortOrder && sortOrder !== "recent"),
  );

  const dynamicSubjects = useMemo(() => {
    const merged = new Set([...DEFAULT_SUBJECT_OPTIONS, ...(statsQuery.data?.subjects ?? [])]);
    return Array.from(merged).filter(Boolean);
  }, [statsQuery.data?.subjects]);

  const dynamicTags = statsQuery.data?.tags ?? [];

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

  const answeredMockCount = mockQuestions.filter((q) => isAnswerProvided(mockAnswers[q.id])).length;
  const flaggedMockCount = mockQuestions.filter((q) => mockFlags[q.id]).length;
  const lowTime = mockActive && !mockFinished && mockRemainingSeconds <= 300;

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
                  if (mockActive && !mockFinished && tab.id !== "mock") {
                    if (!window.confirm("当前正在闭卷模考中，确定放弃并退出当前模考？")) {
                      e.preventDefault();
                      return;
                    }
                    exitMockExam();
                  } else if (mockActive && mockFinished && tab.id !== "mock") {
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

        <div className="flex items-center gap-2">
          {!(mode === "mock" && !mockActive) && (
            <button
              type="button"
              onClick={toggleFocusMode}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 lg:inline-flex"
              title={focusMode ? "展开左侧题目列表" : "收起左侧列表进入专注刷题"}
            >
              {focusMode ? (
                <>
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                  <span>展开列表</span>
                </>
              ) : (
                <>
                  <PanelLeftClose className="h-3.5 w-3.5" />
                  <span>专注模式</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingQuestion(null);
              setManualDerivedParent(null);
              setCreatorOpen(true);
            }}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>录入 / 批量造题</span>
          </button>
        </div>
      </div>

      {/* Active Timed Mock Exam Banner */}
      {mockActive && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            lowTime
              ? "border-rose-300 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/40"
              : "border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/30"
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {mockTitle}
            </span>
            <div
              className={`flex items-center gap-1.5 font-mono text-sm font-bold ${
                lowTime
                  ? "text-rose-600 dark:text-rose-300"
                  : "text-blue-700 dark:text-blue-300"
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatDuration(mockRemainingSeconds)}</span>
            </div>
            <span className="text-slate-700 dark:text-slate-300">
              已作答 {answeredMockCount} / {mockQuestions.length}
              {flaggedMockCount > 0 ? ` · 标星 ${flaggedMockCount}` : ""}
            </span>
            {mockFinished && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                已交卷 · 复盘模式
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!mockFinished && (
              <button
                type="button"
                disabled={mockBatchSubmit.isPending}
                onClick={() => handleSubmitMockExam(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
              >
                {mockBatchSubmit.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>交卷并批改</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (
                  !mockFinished &&
                  !window.confirm("确定放弃当前未交卷的模考并退出？")
                ) {
                  return;
                }
                exitMockExam();
                router.push("/questions");
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              退出考场
            </button>
          </div>
        </div>
      )}

      {/* Post-Exam Scoreboard Card */}
      {mockActive && mockFinished && mockSummary && (
        <div className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs dark:border-emerald-900 dark:bg-emerald-950/20 sm:grid-cols-4">
          <div className="flex items-center gap-2.5 sm:col-span-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                模考成绩单
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                用时 {formatDuration(mockSummary.durationUsedSeconds)}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-white/80 px-3 py-2 dark:bg-slate-900/60">
            <div className="text-[11px] text-slate-500">客观题正确率</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
              {mockSummary.objectiveCount > 0
                ? `${mockSummary.correctCount} / ${mockSummary.objectiveCount} (${Math.round(
                    (mockSummary.correctCount / mockSummary.objectiveCount) * 100,
                  )}%)`
                : "无客观题"}
            </div>
          </div>

          <div className="rounded-lg bg-white/80 px-3 py-2 dark:bg-slate-900/60">
            <div className="text-[11px] text-slate-500">主观大题</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
              {mockSummary.subjectiveCount} 题（可逐题踩点自评）
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setAnswerCardFilter("wrong")}
              className={`rounded-lg px-2.5 py-1.5 font-medium ${
                answerCardFilter === "wrong"
                  ? "bg-rose-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              只看错题 ({mockSummary.wrongCount})
            </button>
            <button
              type="button"
              onClick={() => setAnswerCardFilter("all")}
              className={`rounded-lg px-2.5 py-1.5 font-medium ${
                answerCardFilter === "all"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              全部 ({mockSummary.totalCount})
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Filter Toolbar for Daily Practice Modes */}
      {!mockActive && mode !== "mock" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950 sm:p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="搜题干、来源、标签或考点..."
                className="w-full bg-transparent text-xs outline-none"
              />
              {searchInput && (
                <button type="button" onClick={() => setSearchInput("")}>
                  <X className="h-3 w-3 text-slate-400" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFilterOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-600 sm:hidden dark:border-slate-800 dark:text-slate-300"
            >
              <ListFilter className="h-3.5 w-3.5" />
              <span>{mobileFilterOpen ? "收起筛选" : "筛选"}</span>
            </button>

            <div
              className={`${
                mobileFilterOpen ? "flex" : "hidden"
              } w-full flex-wrap items-center gap-1.5 sm:flex sm:w-auto`}
            >
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="">全部科目</option>
                {dynamicSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="">全部难度</option>
                <option value="easy">基础</option>
                <option value="medium">中等</option>
                <option value="hard">压轴</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="">全部状态</option>
                <option value="unanswered">全新未做</option>
                <option value="wrong">最近做错</option>
                <option value="correct">已做对</option>
              </select>

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
              >
                <option value="recent">最新更新</option>
                <option value="random">随机乱序刷题</option>
                <option value="wrong_desc">错题次数优先</option>
                <option value="difficulty_asc">由易到难</option>
                <option value="difficulty_desc">由难到易</option>
              </select>

              {dynamicTags.length > 0 && (
                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                >
                  <option value="">全部标签</option>
                  {dynamicTags.map((tg) => (
                    <option key={tg} value={tg}>
                      #{tg}
                    </option>
                  ))}
                </select>
              )}

              {mode === "mistakes" && (
                <select
                  value={mistakeReason}
                  onChange={(e) => setMistakeReason(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none dark:border-slate-800 dark:bg-slate-900"
                >
                  <option value="">全部错因</option>
                  {MISTAKE_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              )}

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <X className="h-3 w-3" />
                  <span>重置</span>
                </button>
              )}
            </div>
          </div>

          {(articleSlugFilter || pointFilter) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs text-blue-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-300">
              <span className="font-medium">
                {pointFilter ? `当前限定知识点：${pointFilter}` : "当前限定：笔记关联题"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setArticleSlugFilter("");
                  setPointFilter("");
                }}
                className="ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <X className="h-3 w-3" />
                <span>清除限定</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mock Launcher View when mock tab selected and not yet started */}
      {mode === "mock" && !mockActive ? (
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950 sm:p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <Target className="h-5 w-5 text-blue-600" />
              <div>
                <h2 className="text-base font-semibold">限时全真闭卷模拟考场</h2>
                <p className="text-xs text-slate-500">
                  支持多科混排、错题突击卷与闭卷隔离，交卷后自动批改客观题并生成复盘成绩单。
                </p>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-600 dark:text-slate-300">场次名称</span>
                  <input
                    type="text"
                    value={mockTitleInput}
                    onChange={(e) => setMockTitleInput(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-600 dark:text-slate-300">抽题范围</span>
                  <select
                    value={mockScope}
                    onChange={(e) =>
                      setMockScope(
                        e.target.value as "all" | "unanswered" | "mistakes" | "due" | "bookmarked",
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="all">全部题库随机</option>
                    <option value="unanswered">优先全新未做题</option>
                    <option value="mistakes">错题本专项突击</option>
                    <option value="due">今日待复习抽测</option>
                    <option value="bookmarked">收藏夹好题重测</option>
                  </select>
                </label>
              </div>

              <div>
                <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                  多选科目（不选则全科混合）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dynamicSubjects.map((s) => {
                    const active = mockSubjects.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          setMockSubjects((prev) =>
                            prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                  题型限定（不选则全题型混合）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUESTION_TYPES.map((t) => {
                    const active = mockTypes.includes(t.value);
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() =>
                          setMockTypes((prev) =>
                            prev.includes(t.value)
                              ? prev.filter((x) => x !== t.value)
                              : [...prev, t.value],
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                            : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-slate-600 dark:text-slate-300">题目难度</span>
                  <select
                    value={mockDifficulty}
                    onChange={(e) => setMockDifficulty(e.target.value)}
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
                    <option value={20}>20 分钟（极限快测）</option>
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
                    <option value={15}>15 题</option>
                    <option value={20}>20 题</option>
                    <option value={30}>30 题</option>
                  </select>
                </label>
              </div>
            </div>

            {mockLaunchError && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                {mockLaunchError}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="text-xs text-slate-500">
                {countingMock ? (
                  "正在统计匹配题目数量..."
                ) : (
                  <>
                    当前条件匹配{" "}
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {matchingMockCount ?? 0}
                    </span>{" "}
                    题
                    {matchingMockCount !== null &&
                      matchingMockCount > 0 &&
                      matchingMockCount < mockCount && (
                        <span className="ml-1 text-amber-600">
                          （不足 {mockCount} 题，将抽取全部 {matchingMockCount} 题）
                        </span>
                      )}
                  </>
                )}
              </div>
              <button
                type="button"
                disabled={startingMock || (matchingMockCount ?? 0) === 0}
                onClick={handleLaunchMock}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {startingMock ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>开始闭卷模考</span>
              </button>
            </div>
          </div>

          {/* Past Mock Exam History */}
          {mockHistory.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <History className="h-4 w-4 text-blue-600" />
                  <span>近期模考记录（本地保存）</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("确认清空近期模考记录？")) clearMockHistory();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>清空</span>
                </button>
              </div>
              <div className="space-y-2">
                {mockHistory.slice(0, 6).map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div>
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {h.title}
                      </span>
                      <span className="ml-2 text-[11px] text-slate-500">
                        {h.subjectSummary} · {new Date(h.finishedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px]">
                      <span>
                        客观 {h.correctCount}/{h.objectiveCount}
                      </span>
                      <span>主观 {h.subjectiveCount} 题</span>
                      <span className="text-slate-500">
                        用时 {formatDuration(h.durationUsedSeconds)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Main Split Practice Layout */
        <div
          className={`grid grid-cols-1 gap-4 sm:gap-5 ${
            focusMode && !mockActive
              ? "lg:grid-cols-1"
              : "lg:grid-cols-[300px_1fr] xl:grid-cols-[320px_1fr]"
          }`}
        >
          {/* Mobile/Tablet Question List Trigger Bar */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileListOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ListFilter className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{mockActive ? "打开模考答题卡" : "打开题目列表"}</span>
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
                ? "max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:flex max-lg:h-dvh max-lg:w-[min(88vw,340px)] max-lg:flex-col max-lg:gap-3 max-lg:border-r max-lg:border-slate-200 max-lg:bg-white max-lg:p-4 max-lg:shadow-2xl max-lg:dark:border-slate-800 max-lg:dark:bg-slate-950"
                : "max-lg:hidden"
            } ${
              focusMode && !mockActive
                ? "lg:hidden"
                : "lg:sticky lg:top-[4.5rem] lg:z-auto lg:flex lg:h-[calc(100dvh-6rem)] lg:w-auto lg:self-start lg:flex-col lg:gap-2.5 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-3.5 lg:shadow-none lg:dark:border-slate-800 lg:dark:bg-slate-950"
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800 lg:hidden">
              <span className="text-sm font-semibold">
                {mockActive ? "模考答题卡" : "题目列表"}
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
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>模考答题卡</span>
                  <span className="font-mono text-[11px] font-normal text-slate-400">
                    {answeredMockCount}/{mockQuestions.length}
                  </span>
                </div>

                {/* Answer Card Filter Tabs */}
                <div className="flex flex-wrap gap-1 text-[11px]">
                  {[
                    { id: "all", label: "全部" },
                    { id: "unanswered", label: "未答" },
                    { id: "flagged", label: `标星(${flaggedMockCount})` },
                    ...(mockFinished ? [{ id: "wrong", label: "错题" }] : []),
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setAnswerCardFilter(tab.id as "all" | "unanswered" | "flagged" | "wrong")
                      }
                      className={`rounded-md px-2 py-1 font-medium transition ${
                        answerCardFilter === tab.id
                          ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {filteredMockQuestions.map((q) => {
                    const realIdx = mockQuestions.findIndex((item) => item.id === q.id);
                    const active = q.id === selectedId;
                    const outcome = mockFinished ? mockOutcomes[q.id] : undefined;
                    const hasDraft = isAnswerProvided(mockAnswers[q.id]);
                    const isFlagged = Boolean(mockFlags[q.id]);

                    let statusClass =
                      "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
                    if (outcome?.isCorrect === true) {
                      statusClass =
                        "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300";
                    } else if (outcome?.isCorrect === false) {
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
                        className={`relative rounded-lg border py-2 font-mono text-xs font-semibold transition ${statusClass} ${
                          active ? "ring-2 ring-blue-500" : ""
                        }`}
                      >
                        {realIdx + 1}
                        {isFlagged && (
                          <span
                            className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-950"
                            title="已标星疑难"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs dark:border-slate-800">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    题目列表
                    <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-400">
                      {currentIndex >= 0
                        ? `${currentIndex + 1} / ${regularItems.length}`
                        : `共 ${regularItems.length} 题`}
                    </span>
                  </span>
                  {mode === "due" && (
                    <button
                      type="button"
                      onClick={() => {
                        setDueSessionItems([]);
                        setDueCompletedMap({});
                        listQuery.refetch();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>刷新队列</span>
                    </button>
                  )}
                </div>

                {/* Question List */}
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                  {listQuery.isLoading && regularItems.length === 0 ? (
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
                        const diffBadge = DIFFICULTY_BADGE[item.difficulty];
                        const dueDone = mode === "due" && dueCompletedMap[item.id] !== undefined;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(item.id);
                              setMobileListOpen(false);
                            }}
                            className={`block w-full rounded-lg border p-3 text-left transition ${
                              active
                                ? "border-blue-500 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30"
                                : dueDone
                                  ? "border-slate-200 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/40"
                                  : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                            }`}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-medium text-blue-700 dark:text-blue-300">
                                {item.subject} · {getQuestionTypeLabel(item.questionType)}
                              </span>
                              <span className="flex shrink-0 items-center gap-1">
                                {diffBadge && (
                                  <span className={`rounded px-1.5 py-0.5 text-[10px] ${diffBadge.cls}`}>
                                    {diffBadge.label}
                                  </span>
                                )}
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
                              <InlineMathText text={item.stemPreview} />
                            </p>
                            {(item.source ||
                              item.derivationType ||
                              (item.derivedCount ?? 0) > 0 ||
                              dueDone) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                                {item.source && <span className="truncate">{item.source}</span>}
                                {item.derivationType && (
                                  <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
                                    {getDerivationTypeLabel(item.derivationType)}
                                  </span>
                                )}
                                {(item.derivedCount ?? 0) > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-violet-600 dark:text-violet-300">
                                    <GitBranch className="h-2.5 w-2.5" />
                                    {item.derivedCount}衍生
                                  </span>
                                )}
                                {dueDone && (
                                  <span className="ml-auto font-medium text-emerald-600 dark:text-emerald-400">
                                    本次已复习 ✓
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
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
          <main
            className={`min-w-0 ${
              focusMode && !mockActive ? "mx-auto w-full max-w-4xl" : ""
            }`}
          >
            <QuestionRunner
              questionId={selectedId}
              mode={mode}
              hasPrev={currentIndex > 0}
              hasNext={currentIndex >= 0 && currentIndex < activeItems.length - 1}
              disableShortcuts={creatorOpen || Boolean(deriveTarget)}
              onPrev={() => {
                if (currentIndex > 0) {
                  directJumpIdRef.current = null;
                  setSelectedId(activeItems[currentIndex - 1].id);
                }
              }}
              onNext={() => {
                if (currentIndex >= 0 && currentIndex < activeItems.length - 1) {
                  directJumpIdRef.current = null;
                  setSelectedId(activeItems[currentIndex + 1].id);
                }
              }}
              onDeleted={() => {
                directJumpIdRef.current = null;
                setSelectedId(null);
              }}
              onSelectQuestion={(targetId) => {
                directJumpIdRef.current = targetId;
                setSelectedId(targetId);
              }}
              onEditQuestion={(q) => {
                setManualDerivedParent(null);
                setEditingQuestion(q);
                setCreatorOpen(true);
              }}
              onOpenDerive={(q) => {
                setDeriveTarget(q);
              }}
              onManualAddDerived={(q) => {
                setEditingQuestion(null);
                setManualDerivedParent({ id: q.id, subject: q.subject, tags: q.tags });
                setCreatorOpen(true);
              }}
              onAttemptCompleted={(qId, ok) => {
                if (mode === "due") {
                  setDueCompletedMap((prev) => ({ ...prev, [qId]: ok }));
                }
              }}
            />
          </main>
        </div>
      )}

      <QuestionCreatorModal
        open={creatorOpen}
        onClose={() => {
          setCreatorOpen(false);
          setEditingQuestion(null);
          setManualDerivedParent(null);
        }}
        onCreated={(newId) => {
          directJumpIdRef.current = newId;
          setSelectedId(newId);
        }}
        editingQuestion={editingQuestion}
        initialParentQuestion={manualDerivedParent}
        subjectOptions={dynamicSubjects}
      />

      <QuestionDeriveModal
        open={Boolean(deriveTarget)}
        question={deriveTarget}
        onClose={() => setDeriveTarget(null)}
        onDerivedSaved={() => {
          // React Query invalidation in useBulkCreateQuestions refreshes derived list automatically
        }}
        onJumpToQuestion={(targetId) => {
          directJumpIdRef.current = targetId;
          setSelectedId(targetId);
        }}
      />
    </div>
  );
}
