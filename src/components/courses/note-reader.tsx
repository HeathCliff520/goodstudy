"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Edit3,
  FilePlus2,
  ListTree,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InlineMathText } from "@/components/markdown/inline-math-text";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import {
  type ArticleRelatedQuestion,
  useArticle,
  useToggleArticleComplete,
} from "@/hooks/use-knowledge-base";
import {
  matchQuestionToPointId,
  type NotePoint,
  parseNotePoints,
} from "@/lib/note-points";
import { getQuestionTypeLabel } from "@/lib/questions";
import { useAiStore } from "@/stores/ai-store";
import {
  type PointGenerationTarget,
  PointQuestionGeneratorModal,
} from "./point-question-generator-modal";

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: "基础",
  medium: "中等",
  hard: "压轴",
};

interface SelectionPopupState {
  text: string;
  pointId: string | null;
  pointTitle: string;
  pointPath: string;
  sectionMd: string;
  top: number;
  left: number;
}

export function NoteReader({ articleId }: { articleId: number }) {
  const { data, isLoading, isError, error } = useArticle(articleId);
  const toggleComplete = useToggleArticleComplete();
  const { triggerAction } = useAiStore();

  const [mobileOutlineOpen, setMobileOutlineOpen] = useState(false);
  const [expandedPoints, setExpandedPoints] = useState<Record<string, boolean>>({});
  const [generatorTarget, setGeneratorTarget] = useState<PointGenerationTarget | null>(null);
  const [selectionPopup, setSelectionPopup] = useState<SelectionPopupState | null>(null);
  const [commitBanner, setCommitBanner] = useState<string | null>(null);

  const contentContainerRef = useRef<HTMLDivElement | null>(null);

  const article = data?.article;

  const parsedPoints = useMemo(
    () => (article ? parseNotePoints(article.contentMd) : { introMd: "", points: [] }),
    [article],
  );

  const minPointLevel = useMemo(
    () =>
      parsedPoints.points.length > 0
        ? Math.min(...parsedPoints.points.map((p) => p.level))
        : 1,
    [parsedPoints.points],
  );

  // Map every related question to its matching NotePoint (or unanchored fallback list)
  const { questionsByPointId, unanchoredQuestions, pointStatsById, coveredPointCount } = useMemo(() => {
    const map = new Map<string, ArticleRelatedQuestion[]>();
    const unanchored: ArticleRelatedQuestion[] = [];
    const allRelated = article?.relatedQuestions ?? [];

    for (const q of allRelated) {
      const matchedId = matchQuestionToPointId(q.relatedPoint, parsedPoints.points);
      if (matchedId) {
        const list = map.get(matchedId) ?? [];
        list.push(q);
        map.set(matchedId, list);
      } else {
        unanchored.push(q);
      }
    }

    const stats = new Map<
      string,
      { total: number; mistakes: number; mastered: number }
    >();
    let covered = 0;

    for (const pt of parsedPoints.points) {
      const list = map.get(pt.id) ?? [];
      if (list.length > 0) covered += 1;
      const mistakes = list.filter((q) => q.wrongCount > 0 || q.isCorrect === false).length;
      const mastered = list.filter((q) => q.isCorrect === true && q.wrongCount === 0).length;
      stats.set(pt.id, { total: list.length, mistakes, mastered });
    }

    return {
      questionsByPointId: map,
      unanchoredQuestions: unanchored,
      pointStatsById: stats,
      coveredPointCount: covered,
    };
  }, [article?.relatedQuestions, parsedPoints.points]);

  // Detect arbitrary text selection inside the note body for "选中任意文本出题"
  const inspectSelection = useCallback(() => {
    if (!article || !contentContainerRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionPopup(null);
      return;
    }

    const text = sel.toString().trim();
    if (text.length < 4) {
      setSelectionPopup(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const commonNode = range.commonAncestorContainer;
    const containerEl = contentContainerRef.current;
    const anchorEl =
      commonNode.nodeType === Node.ELEMENT_NODE
        ? (commonNode as HTMLElement)
        : commonNode.parentElement;

    if (!anchorEl || !containerEl.contains(anchorEl)) {
      setSelectionPopup(null);
      return;
    }

    // Ignore selections inside buttons or inline question cards
    if (anchorEl.closest("[data-ignore-selection='true']")) {
      setSelectionPopup(null);
      return;
    }

    const pointSectionEl = anchorEl.closest<HTMLElement>("[data-point-id]");
    const pointId = pointSectionEl?.dataset.pointId ?? null;
    const matchedPoint = pointId
      ? parsedPoints.points.find((p) => p.id === pointId) ?? null
      : null;

    const rect = range.getBoundingClientRect();
    const clampedLeft = Math.min(
      Math.max(rect.left + rect.width / 2, 120),
      window.innerWidth - 120,
    );
    const preferredTop = rect.top > 72 ? rect.top - 46 : rect.bottom + 10;

    setSelectionPopup({
      text: text.slice(0, 2000),
      pointId: matchedPoint?.id ?? null,
      pointTitle: matchedPoint?.title ?? "",
      pointPath: matchedPoint?.headingPath ?? article.title,
      sectionMd: matchedPoint?.fullSectionMd ?? article.contentMd,
      top: preferredTop,
      left: clampedLeft,
    });
  }, [article, parsedPoints.points]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleSelectionChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        inspectSelection();
      }, 120);
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [inspectSelection]);

  function openPointGenerator(point: NotePoint) {
    const stat = pointStatsById.get(point.id) ?? { total: 0, mistakes: 0, mastered: 0 };
    setGeneratorTarget({
      mode: "point",
      pointTitle: point.title,
      pointPath: point.headingPath,
      sectionMd: point.fullSectionMd || point.bodyMd,
      existingCount: stat.total,
      mistakeCount: stat.mistakes,
    });
  }

  function openSelectionGenerator() {
    if (!selectionPopup || !article) return;
    const stat = selectionPopup.pointId
      ? (pointStatsById.get(selectionPopup.pointId) ?? { total: 0, mistakes: 0, mastered: 0 })
      : {
          total: article.relatedQuestions?.length ?? 0,
          mistakes: (article.relatedQuestions ?? []).filter(
            (q) => q.wrongCount > 0 || q.isCorrect === false,
          ).length,
          mastered: 0,
        };

    setGeneratorTarget({
      mode: "selection",
      pointTitle: selectionPopup.pointTitle,
      pointPath: selectionPopup.pointPath,
      sectionMd: selectionPopup.sectionMd,
      selectedText: selectionPopup.text,
      existingCount: stat.total,
      mistakeCount: stat.mistakes,
    });
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
  }

  function openWholeNoteGenerator() {
    if (!article) return;
    const all = article.relatedQuestions ?? [];
    const mistakes = all.filter((q) => q.wrongCount > 0 || q.isCorrect === false).length;
    setGeneratorTarget({
      mode: "note",
      pointTitle: "",
      pointPath: article.title,
      sectionMd: article.contentMd,
      existingCount: all.length,
      mistakeCount: mistakes,
    });
  }

  function togglePointExpanded(pointId: string) {
    setExpandedPoints((prev) => ({ ...prev, [pointId]: !prev[pointId] }));
  }

  function scrollToPoint(pointId: string) {
    setMobileOutlineOpen(false);
    const el = document.getElementById(pointId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleExport() {
    if (!article) return;
    const safeTitle = (article.title || "note")
      .replace(/[\\/:*?"<>|]/g, "-")
      .slice(0, 64);
    const blob = new Blob([article.rawContent], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeTitle}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>正在加载笔记正文...</span>
      </div>
    );
  }

  if (isError || !article) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Link
          href="/courses"
          className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回课程笔记库</span>
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          {error instanceof Error ? error.message : "未找到该笔记"}
        </div>
      </div>
    );
  }

  const subjectLabel =
    article.courseSubject ||
    (typeof article.frontmatter?.subject === "string"
      ? article.frontmatter.subject
      : "理工基础");

  const totalRelatedCount = article.relatedQuestions?.length ?? 0;

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-3 py-4 sm:gap-6 sm:px-4 sm:py-6 lg:grid-cols-[1fr_256px] lg:gap-8 lg:py-8">
      <main className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-6 lg:p-8">
        {/* Top Breadcrumb & Actions */}
        <div className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link
              href="/courses"
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>全部课程</span>
            </Link>
            <span>/</span>
            <Link
              href={`/courses/subject/${encodeURIComponent(subjectLabel)}`}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              {subjectLabel}
            </Link>
            {article.courseId && article.courseTitle && (
              <>
                <span>/</span>
                <Link
                  href={`/courses/${article.courseId}`}
                  className="hover:text-slate-900 dark:hover:text-slate-100"
                >
                  {article.courseTitle}
                </Link>
              </>
            )}
            {article.courseId && article.chapter && (
              <>
                <span>/</span>
                <Link
                  href={`/courses/${article.courseId}/chapters/${encodeURIComponent(article.chapter)}`}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {article.chapter}
                </Link>
              </>
            )}
          </nav>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              disabled={toggleComplete.isPending}
              onClick={() =>
                toggleComplete.mutate({
                  id: article.id,
                  isCompleted: !article.isCompleted,
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition ${
                article.isCompleted
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
              }`}
            >
              {article.isCompleted ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
              <span>{article.isCompleted ? "已掌握" : "标记已掌握"}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerAction(
                  {
                    kind: "article",
                    title: article.title,
                    subject: subjectLabel,
                    articleContent: article.contentMd,
                  },
                  "summarize_note",
                  "请提炼这篇笔记的核心定理、适用条件、易错坑点与推荐标签。",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>AI 提炼</span>
            </button>

            <button
              type="button"
              onClick={openWholeNoteGenerator}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>AI 出题</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出 .md</span>
            </button>

            <Link
              href={
                article.courseId
                  ? `/courses/${article.courseId}/chapters/${encodeURIComponent(article.chapter || "__none__")}/notes/${article.id}/edit`
                  : `/notes/${article.id}/edit`
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>在线编辑</span>
            </Link>
          </div>
        </div>

        {/* Commit Success Banner */}
        {commitBanner && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{commitBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setCommitBanner(null)}
              className="rounded p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Note Header */}
        <header className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href={`/courses/subject/${encodeURIComponent(subjectLabel)}`}
              className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
            >
              {subjectLabel}
            </Link>
            {article.courseTitle &&
              (article.courseId ? (
                <Link
                  href={`/courses/${article.courseId}`}
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                >
                  {article.courseTitle}
                </Link>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {article.courseTitle}
                </span>
              ))}
            {article.chapter &&
              (article.courseId ? (
                <Link
                  href={`/courses/${article.courseId}/chapters/${encodeURIComponent(article.chapter)}`}
                  className="text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  {article.chapter}
                </Link>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">{article.chapter}</span>
              ))}
          </div>

          <h1 className="text-xl font-bold tracking-tight sm:text-2xl lg:text-3xl">
            {article.title}
          </h1>

          {article.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {article.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/courses/tag/${encodeURIComponent(tag)}`}
                  className="rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {/* Subtle Usage Hint for Per-Point & Text-Selection Question Generation */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              <span>
                点击任意小节右侧 <strong>「+ 出题」</strong>，或<strong>划选正文任意文本/公式</strong>，即可随复习进度逐点扩充题库
              </span>
            </span>
            {parsedPoints.points.length > 0 && (
              <span className="shrink-0 font-mono text-slate-600 dark:text-slate-300">
                知识点覆盖 {coveredPointCount}/{parsedPoints.points.length} · 共 {totalRelatedCount} 题
              </span>
            )}
          </div>
        </header>

        {/* Mobile / Tablet Collapsible Outline with Per-Point Coverage */}
        {parsedPoints.points.length > 0 && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/40 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOutlineOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <ListTree className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  推导大纲与出题进度（{coveredPointCount}/{parsedPoints.points.length} 点已出题）
                </span>
              </span>
              {mobileOutlineOpen ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
            {mobileOutlineOpen && (
              <ul className="space-y-1 border-t border-slate-200 px-3 py-2.5 text-xs dark:border-slate-800">
                {parsedPoints.points.map((pt) => {
                  const stat = pointStatsById.get(pt.id) ?? { total: 0, mistakes: 0, mastered: 0 };
                  return (
                    <li key={pt.id}>
                      <button
                        type="button"
                        onClick={() => scrollToPoint(pt.id)}
                        style={{ paddingLeft: `${Math.max(0, pt.level - minPointLevel) * 12}px` }}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <span className="truncate">{pt.title}</span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                            stat.mistakes > 0
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                              : stat.total > 0
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {stat.total}题
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Note Content: Structured by Knowledge Points for Per-Point Question Actions */}
        <div
          ref={contentContainerRef}
          onMouseUp={() => setTimeout(inspectSelection, 20)}
          onTouchEnd={() => setTimeout(inspectSelection, 80)}
          className="space-y-2"
        >
          {parsedPoints.points.length === 0 ? (
            <MarkdownRenderer content={article.contentMd} />
          ) : (
            <>
              {parsedPoints.introMd && <MarkdownRenderer content={parsedPoints.introMd} />}

              {parsedPoints.points.map((pt) => {
                const ptQuestions = questionsByPointId.get(pt.id) ?? [];
                const stat = pointStatsById.get(pt.id) ?? { total: 0, mistakes: 0, mastered: 0 };
                const isExpanded = Boolean(expandedPoints[pt.id]);

                const headingClass =
                  pt.level === 1
                    ? "text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100"
                    : pt.level === 2
                      ? "text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100"
                      : pt.level === 3
                        ? "text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100"
                        : "text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200";

                return (
                  <section
                    key={pt.id}
                    id={pt.id}
                    data-point-id={pt.id}
                    data-point-title={pt.title}
                    data-point-path={pt.headingPath}
                    className="scroll-mt-20 pt-3"
                  >
                    {/* Heading Bar with Inline Point Question Badge + "+ 出题" Button */}
                    <div
                      className={`group mb-2 flex flex-wrap items-center justify-between gap-2 ${
                        pt.level <= 2
                          ? "border-b border-slate-200/80 pb-1.5 dark:border-slate-800"
                          : ""
                      }`}
                    >
                      <h2 className={`min-w-0 flex-1 tracking-tight ${headingClass}`}>
                        {pt.title}
                      </h2>

                      <div
                        data-ignore-selection="true"
                        className="flex shrink-0 items-center gap-1.5 text-[11px]"
                      >
                        {stat.total > 0 ? (
                          <button
                            type="button"
                            onClick={() => togglePointExpanded(pt.id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition ${
                              stat.mistakes > 0
                                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                            }`}
                          >
                            <Target className="h-3 w-3" />
                            <span>
                              {stat.total} 题{stat.mistakes > 0 ? ` · 错${stat.mistakes}` : ""}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        ) : (
                          <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-400 dark:bg-slate-900 sm:inline">
                            0 题
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => openPointGenerator(pt)}
                          title={`针对「${pt.title}」生成题目`}
                          className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50/70 px-2 py-0.5 font-medium text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50"
                        >
                          <Plus className="h-3 w-3" />
                          <span>出题</span>
                        </button>
                      </div>
                    </div>

                    {/* Inline Expandable Questions Panel for This Exact Point */}
                    {isExpanded && ptQuestions.length > 0 && (
                      <div
                        data-ignore-selection="true"
                        className="mb-3 space-y-2 rounded-xl border border-blue-200/80 bg-blue-50/30 p-3 dark:border-blue-900/60 dark:bg-blue-950/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            本知识点配套题（{ptQuestions.length} 题）
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openPointGenerator(pt)}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>继续加题</span>
                            </button>
                            <Link
                              href={`/questions?articleSlug=${encodeURIComponent(article.slug)}&point=${encodeURIComponent(pt.title)}`}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                            >
                              <Play className="h-3 w-3" />
                              <span>刷本点全部题</span>
                            </Link>
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          {ptQuestions.map((q) => (
                            <Link
                              key={q.id}
                              href={`/questions?articleSlug=${encodeURIComponent(article.slug)}&point=${encodeURIComponent(pt.title)}&id=${q.id}`}
                              className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-600"
                            >
                              <div className="mb-1 flex items-center justify-between gap-1.5 text-[11px]">
                                <span className="font-medium text-blue-700 dark:text-blue-300">
                                  {getQuestionTypeLabel(q.questionType)} ·{" "}
                                  {DIFFICULTY_LABEL[q.difficulty] ?? q.difficulty}
                                </span>
                                <span className="flex items-center gap-1">
                                  {q.wrongCount > 0 && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      错{q.wrongCount}
                                    </span>
                                  )}
                                  {q.isCorrect === true && (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                  )}
                                  {q.isCorrect === false && (
                                    <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                  )}
                                </span>
                              </div>
                              <p className="line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-300">
                                <InlineMathText text={q.stemPreview} />
                              </p>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Section Markdown Body */}
                    {pt.bodyMd && <MarkdownRenderer content={pt.bodyMd} />}
                  </section>
                );
              })}
            </>
          )}
        </div>

        {/* Bottom Note Question Bank Summary & Fallback Unanchored Questions */}
        <section
          data-ignore-selection="true"
          className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Target className="h-4 w-4 text-blue-600" />
              <span>本笔记关联题库（共 {totalRelatedCount} 题）</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={openWholeNoteGenerator}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>针对整篇出题</span>
              </button>

              {totalRelatedCount > 0 && (
                <Link
                  href={`/questions?articleSlug=${encodeURIComponent(article.slug)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>刷本篇全部题</span>
                </Link>
              )}
            </div>
          </div>

          {totalRelatedCount === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800">
              这篇笔记还没有配套练习题。你可以点击上方任意知识点旁的 <strong>「+ 出题」</strong>，或直接划选任意公式/段落来逐点生成题目。
            </div>
          ) : (
            <div className="space-y-3">
              {unanchoredQuestions.length > 0 && parsedPoints.points.length > 0 && (
                <div className="text-xs font-medium text-slate-500">
                  整篇综合题 / 未归类小节（{unanchoredQuestions.length} 题）：
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                {(parsedPoints.points.length > 0 && unanchoredQuestions.length > 0
                  ? unanchoredQuestions
                  : article.relatedQuestions ?? []
                ).map((q) => (
                  <Link
                    key={q.id}
                    href={`/questions?articleSlug=${encodeURIComponent(article.slug)}&id=${q.id}`}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs transition hover:border-blue-400 hover:bg-blue-50/30 dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-medium text-blue-700 dark:text-blue-300">
                        {q.subject} · {getQuestionTypeLabel(q.questionType)}
                        {q.relatedPoint ? ` · ${q.relatedPoint}` : ""}
                      </span>
                      <span className="flex items-center gap-1">
                        {q.wrongCount > 0 && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                            错 {q.wrongCount} 次
                          </span>
                        )}
                        {q.isCorrect === true && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        )}
                      </span>
                    </div>
                    <p className="line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-300">
                      <InlineMathText text={q.stemPreview} />
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Right Sticky Outline with Per-Point Question Coverage */}
      <aside className="hidden lg:block">
        <div className="sticky top-20 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <ListTree className="h-3.5 w-3.5" />
              <span>推导大纲</span>
            </div>
            {parsedPoints.points.length > 0 && (
              <span className="font-mono text-[10px] text-slate-400">
                {coveredPointCount}/{parsedPoints.points.length} 点
              </span>
            )}
          </div>

          {parsedPoints.points.length === 0 ? (
            <p className="text-xs text-slate-400">正文暂无章节标题</p>
          ) : (
            <ul className="max-h-[calc(100dvh-14rem)] space-y-1 overflow-y-auto text-xs text-slate-600 dark:text-slate-400">
              {parsedPoints.points.map((pt) => {
                const stat = pointStatsById.get(pt.id) ?? { total: 0, mistakes: 0, mastered: 0 };
                return (
                  <li key={pt.id}>
                    <button
                      type="button"
                      onClick={() => scrollToPoint(pt.id)}
                      style={{ paddingLeft: `${Math.max(0, pt.level - minPointLevel) * 10}px` }}
                      className="flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-1 text-left transition hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-900 dark:hover:text-blue-400"
                    >
                      <span className="truncate">{pt.title}</span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                          stat.mistakes > 0
                            ? "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                            : stat.total > 0
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "text-slate-300 dark:text-slate-600"
                        }`}
                      >
                        {stat.total > 0 ? `${stat.total}` : "0"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {totalRelatedCount > 0 && (
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <Link
                href={`/questions?articleSlug=${encodeURIComponent(article.slug)}`}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                <Play className="h-3 w-3" />
                <span>刷本篇全部 {totalRelatedCount} 题</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Floating Selection Action Bar ("选中任意文本出题") */}
      {selectionPopup && (
        <>
          {/* Desktop Floating Popover near selection */}
          <div
            data-ignore-selection="true"
            style={{
              top: `${selectionPopup.top}px`,
              left: `${selectionPopup.left}px`,
            }}
            className="fixed z-40 hidden -translate-x-1/2 items-center gap-1 rounded-full border border-slate-200 bg-slate-900 px-2 py-1 text-xs text-white shadow-xl dark:border-slate-700 sm:flex"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openSelectionGenerator}
              className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-500"
            >
              <Sparkles className="h-3 w-3" />
              <span>针对选中出题</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                triggerAction(
                  {
                    kind: "article",
                    title: article.title,
                    subject: subjectLabel,
                    selectedText: selectionPopup.text,
                    articleContent: selectionPopup.sectionMd,
                  },
                  "chat",
                  `请深入讲解我选中的这段内容，并指出容易忽略的前提条件或推导细节：\n\n${selectionPopup.text}`,
                );
                setSelectionPopup(null);
                window.getSelection()?.removeAllRanges();
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-slate-200 hover:bg-slate-800"
            >
              <Bot className="h-3 w-3" />
              <span>AI 精讲</span>
            </button>
          </div>

          {/* Mobile Bottom-Docked Action Pill (avoids colliding with OS Copy/Lookup bar) */}
          <div
            data-ignore-selection="true"
            className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-900/95 px-3 py-2 text-xs text-white shadow-2xl backdrop-blur dark:border-slate-700 sm:hidden"
          >
            <span className="truncate text-[11px] text-slate-300">
              已选 {selectionPopup.text.length} 字
              {selectionPopup.pointTitle ? ` · ${selectionPopup.pointTitle}` : ""}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={openSelectionGenerator}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 font-medium text-white active:bg-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>选中出题</span>
              </button>
              <button
                type="button"
                aria-label="取消选中操作"
                onClick={() => {
                  setSelectionPopup(null);
                  window.getSelection()?.removeAllRanges();
                }}
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Point / Selection / Whole-Note Question Generator Modal */}
      <PointQuestionGeneratorModal
        open={Boolean(generatorTarget)}
        articleId={article.id}
        articleSlug={article.slug}
        articleTitle={article.title}
        target={generatorTarget}
        onClose={() => setGeneratorTarget(null)}
        onCommitted={(createdCount, pointTitle) => {
          if (createdCount > 0) {
            setCommitBanner(
              `已成功入库 ${createdCount} 道题并关联至${
                pointTitle ? `「${pointTitle}」` : "当前笔记"
              }。`,
            );
            // Automatically expand the point where new questions were added
            const matchedId = matchQuestionToPointId(pointTitle, parsedPoints.points);
            if (matchedId) {
              setExpandedPoints((prev) => ({ ...prev, [matchedId]: true }));
            }
            setTimeout(() => setCommitBanner(null), 5000);
          }
        }}
      />
    </div>
  );
}
