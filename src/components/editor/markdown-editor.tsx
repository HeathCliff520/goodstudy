"use client";

import {
  BookOpen,
  Bot,
  Check,
  Columns2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  MoreHorizontal,
  PenLine,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import {
  useArticle,
  useCourses,
  useSaveArticle,
} from "@/hooks/use-knowledge-base";
import type { AiActionType } from "@/lib/ai";
import {
  type DocumentMetadata,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "@/lib/markdown";
import { getHeadingContextAtCursor } from "@/lib/markdown-normalizer";
import { STEM_TEMPLATES } from "@/mocks";
import { useAiStore } from "@/stores/ai-store";
import { type EditorViewMode, useEditorStore } from "@/stores/editor-store";
import { FrontmatterPanel } from "./frontmatter-panel";
import { type EditorSnippet, STEM_SNIPPETS } from "./latex-snippets";

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "基础",
  medium: "中等",
  hard: "压轴",
};

interface MarkdownEditorProps {
  articleId?: number | null;
  initialCourseId?: number | null;
  initialChapter?: string;
  initialSubject?: string;
}

export function MarkdownEditor({
  articleId = null,
  initialCourseId = null,
  initialChapter = "",
  initialSubject = "",
}: MarkdownEditorProps) {
  const router = useRouter();
  const {
    rawContent,
    viewMode,
    showMetadataPanel,
    selection,
    lastAiUndoSnapshot,
    setRawContent,
    setViewMode,
    toggleMetadataPanel,
    loadTemplate,
    markSaved,
    setSelection,
    formatDocument,
    undoLastAiInsert,
  } = useEditorStore();

  const { data: coursesData } = useCourses();
  const { data: articleData, isLoading: isLoadingArticle } = useArticle(articleId);
  const saveMutation = useSaveArticle();
  const { triggerAction } = useAiStore();

  const [mounted, setMounted] = useState(false);
  const [storeHydrated, setStoreHydrated] = useState(() =>
    useEditorStore.persist?.hasHydrated?.() ?? true,
  );
  const [debouncedRaw, setDebouncedRaw] = useState(rawContent);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(initialCourseId);
  const [loadedArticleId, setLoadedArticleId] = useState<number | null>(null);
  const [initializedContextKey, setInitializedContextKey] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [inlineAiOpen, setInlineAiOpen] = useState(false);
  const [inlineAiPrompt, setInlineAiPrompt] = useState("");
  const [autoInsertResult, setAutoInsertResult] = useState(true);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prefilledContextKeyRef = useRef<string | null>(null);

  const isContextNewNote =
    !articleId && Boolean(initialCourseId || initialChapter || initialSubject);
  const contextKey = `${initialCourseId ?? ""}|${initialChapter}|${initialSubject}`;

  useEffect(() => {
    setMounted(true);
    if (useEditorStore.persist?.hasHydrated?.()) {
      setStoreHydrated(true);
      return;
    }
    const unsub = useEditorStore.persist?.onFinishHydration?.(() => {
      setStoreHydrated(true);
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    if (!isContextNewNote || !storeHydrated) return;
    if (prefilledContextKeyRef.current === contextKey) return;

    const matchedCourse = initialCourseId
      ? coursesData?.courses.find((c) => c.id === initialCourseId)
      : undefined;

    if (initialCourseId && !matchedCourse && !coursesData) {
      return;
    }

    setSelectedCourseId(initialCourseId ?? null);

    const nextTitle = initialChapter
      ? initialChapter
      : matchedCourse
        ? `${matchedCourse.title} 笔记`
        : initialSubject
          ? `${initialSubject} 笔记`
          : "新建学习笔记";

    const nextMeta: DocumentMetadata = {
      title: nextTitle,
      type: "note",
      subject: matchedCourse?.subject || initialSubject || "408",
      stage: matchedCourse?.stage || "强化",
      chapter: initialChapter,
      difficulty: "medium",
      tags: [],
    };
    const starterBody =
      "# 核心知识点\n\n> 在此整理核心定义、推导步骤与典型例题。\n\n## 1. 基本概念\n\n";

    setRawContent(serializeMarkdownDocument(nextMeta, starterBody));
    prefilledContextKeyRef.current = contextKey;
    setInitializedContextKey(contextKey);
  }, [
    isContextNewNote,
    contextKey,
    initialCourseId,
    initialChapter,
    initialSubject,
    storeHydrated,
    coursesData,
    setRawContent,
  ]);

  useEffect(() => {
    if (articleData?.article && articleData.article.id !== loadedArticleId) {
      setRawContent(articleData.article.rawContent);
      setSelectedCourseId(articleData.article.courseId ?? null);
      setLoadedArticleId(articleData.article.id);
    }
  }, [articleData, loadedArticleId, setRawContent]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRaw(rawContent);
    }, 220);
    return () => clearTimeout(timer);
  }, [rawContent]);

  const parsedNow = useMemo(() => parseMarkdownDocument(rawContent), [rawContent]);
  const parsedPreview = useMemo(() => parseMarkdownDocument(debouncedRaw), [debouncedRaw]);
  const lineCount = useMemo(() => rawContent.split(/\r?\n/).length, [rawContent]);
  const headingContext = useMemo(() => {
    const beforeCursor = rawContent.slice(0, selection.start);
    const parsedBefore = parseMarkdownDocument(beforeCursor);
    return getHeadingContextAtCursor(parsedNow.body, parsedBefore.body);
  }, [rawContent, selection.start, parsedNow.body]);

  function syncSelectionFromTextarea(target?: HTMLTextAreaElement | null) {
    const el = target ?? textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    setSelection({
      start,
      end,
      selectedText: rawContent.slice(start, end),
    });
  }

  function openInlineAiPrompt() {
    syncSelectionFromTextarea();
    setInlineAiOpen(true);
    requestAnimationFrame(() => {
      inlineInputRef.current?.focus();
    });
  }

  function runInlineAi(action: AiActionType, prompt: string) {
    const textarea = textareaRef.current;
    const start = textarea ? textarea.selectionStart : selection.start;
    const end = textarea ? textarea.selectionEnd : selection.end;
    const selectedText = rawContent.slice(start, end);
    const cursorBeforeText = rawContent.slice(0, start);
    const parsedBefore = parseMarkdownDocument(cursorBeforeText);
    const hCtx = getHeadingContextAtCursor(parsedNow.body, parsedBefore.body);

    setSelection({ start, end, selectedText });

    triggerAction(
      {
        kind: "editor",
        title: parsedNow.metadata.title,
        subject: parsedNow.metadata.subject,
        articleContent: parsedNow.body,
        selectedText: selectedText || undefined,
        cursorBeforeText: cursorBeforeText || undefined,
        cursorHeadingLevel: hCtx.currentHeadingLevel,
        headingOutline: hCtx.outline,
      },
      action,
      prompt,
      { autoInsert: autoInsertResult },
    );

    setInlineAiOpen(false);
    setInlineAiPrompt("");
  }

  function handleFormatDocument() {
    const changed = formatDocument();
    setSaveNotice({
      type: "ok",
      text: changed ? "已统一格式与标题层级（可撤回）" : "当前格式与层级已符合规范",
    });
    setTimeout(() => setSaveNotice(null), 2500);
  }

  function handleMetadataChange(nextMeta: DocumentMetadata) {
    const nextRaw = serializeMarkdownDocument(nextMeta, parsedNow.body);
    setRawContent(nextRaw);
  }

  function insertSnippet(snippet: EditorSnippet) {
    const textarea = textareaRef.current;
    if (!textarea) {
      setRawContent(`${rawContent}${snippet.text}`);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const updated =
      rawContent.slice(0, start) + snippet.text + rawContent.slice(end);
    setRawContent(updated);

    const nextCursorPos =
      start + snippet.text.length - (snippet.cursorBackOffset ?? 0);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(nextCursorPos, nextCursorPos);
      setSelection({ start: nextCursorPos, end: nextCursorPos, selectedText: "" });
    });
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openInlineAiPrompt();
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const textarea = event.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const updated = `${rawContent.slice(0, start)}  ${rawContent.slice(end)}`;
      setRawContent(updated);
      requestAnimationFrame(() => {
        textarea.setSelectionRange(start + 2, start + 2);
      });
    }
  }

  async function handleSaveToNeon() {
    setSaveNotice(null);
    try {
      const result = await saveMutation.mutateAsync({
        id: articleId,
        rawContent,
        courseId: selectedCourseId,
      });
      markSaved();
      setSaveNotice({ type: "ok", text: "已保存至 Neon 知识库" });
      if (!articleId && result.article.id) {
        setLoadedArticleId(result.article.id);
        const savedCourseId = result.article.courseId ?? selectedCourseId;
        const savedChapter = result.article.chapter ?? parsedNow.metadata.chapter;
        const nextEditHref = savedCourseId
          ? `/courses/${savedCourseId}/chapters/${encodeURIComponent(savedChapter || "__none__")}/notes/${result.article.id}/edit`
          : `/notes/${result.article.id}/edit`;
        router.replace(nextEditHref);
      }
      setTimeout(() => setSaveNotice(null), 2500);
    } catch (error) {
      const text = error instanceof Error ? error.message : "保存失败";
      setSaveNotice({ type: "err", text });
    }
  }

  function handleNewDraft() {
    setLoadedArticleId(null);
    setSaveNotice(null);
    loadTemplate(STEM_TEMPLATES[0].content);
    router.push("/editor");
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawContent(reader.result);
      }
    };
    reader.readAsText(file, "utf-8");
    event.target.value = "";
  }

  function handleExportMarkdown() {
    const safeTitle = (parsedNow.metadata.title || "goodstudy-note")
      .replace(/[\\/:*?"<>|]/g, "-")
      .slice(0, 64);
    const blob = new Blob([rawContent], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeTitle}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyMarkdown() {
    try {
      await navigator.clipboard.writeText(rawContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked
    }
  }

  const activeCourseForUi = useMemo(() => {
    const cid = selectedCourseId ?? initialCourseId;
    return cid ? coursesData?.courses.find((c) => c.id === cid) ?? null : null;
  }, [coursesData, selectedCourseId, initialCourseId]);

  const courseChapterOptions = useMemo(
    () =>
      (activeCourseForUi?.chapters ?? [])
        .map((c) => c.chapter)
        .filter((c): c is string => Boolean(c)),
    [activeCourseForUi],
  );

  const waitingContextInit =
    isContextNewNote &&
    (!storeHydrated ||
      (Boolean(initialCourseId) && !coursesData) ||
      initializedContextKey !== contextKey);

  if (
    !mounted ||
    waitingContextInit ||
    (articleId && isLoadingArticle && loadedArticleId !== articleId)
  ) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>
          {isContextNewNote ? "正在准备课程新建笔记页面..." : "正在加载编辑器..."}
        </span>
      </div>
    );
  }

  const viewModes: Array<{ id: EditorViewMode; label: string; icon: typeof Columns2 }> = [
    { id: "edit", label: "源码", icon: PenLine },
    { id: "split", label: "分栏", icon: Columns2 },
    { id: "preview", label: "预览", icon: Eye },
  ];

  const currentCursorLine =
    rawContent.slice(0, selection.start).split(/\r?\n/).length;

  const backToCourseHref = selectedCourseId
    ? initialChapter
      ? `/courses/${selectedCourseId}/chapters/${encodeURIComponent(initialChapter)}`
      : `/courses/${selectedCourseId}`
    : initialSubject
      ? `/courses/subject/${encodeURIComponent(initialSubject)}`
      : "/courses";

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col bg-white dark:bg-slate-950 lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden">
      {/* Dedicated Course/Chapter New Note Header */}
      {isContextNewNote && (
        <div className="border-b border-blue-200 bg-blue-50/70 px-3 py-2.5 dark:border-blue-900/70 dark:bg-blue-950/30 sm:px-4">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                新建笔记
              </span>
              <Link href="/courses" className="hover:text-blue-600 dark:hover:text-blue-400">
                课程笔记
              </Link>
              <span>/</span>
              <Link
                href={`/courses/subject/${encodeURIComponent(
                  activeCourseForUi?.subject || parsedNow.metadata.subject || initialSubject || "408",
                )}`}
                className="hover:text-blue-600 dark:hover:text-blue-400"
              >
                {activeCourseForUi?.subject || parsedNow.metadata.subject || initialSubject}
              </Link>
              {activeCourseForUi && (
                <>
                  <span>/</span>
                  <Link
                    href={`/courses/${activeCourseForUi.id}`}
                    className="font-medium text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {activeCourseForUi.title}（{activeCourseForUi.stage}）
                  </Link>
                </>
              )}
              {parsedNow.metadata.chapter && (
                <>
                  <span>/</span>
                  <span className="font-medium text-blue-700 dark:text-blue-300">
                    {parsedNow.metadata.chapter}
                  </span>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:flex sm:flex-wrap sm:items-center">
              <input
                type="text"
                aria-label="笔记标题"
                value={parsedNow.metadata.title}
                onChange={(e) =>
                  handleMetadataChange({
                    ...parsedNow.metadata,
                    title: e.target.value,
                  })
                }
                placeholder="输入笔记标题"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:w-48 sm:py-1"
              />
              <input
                type="text"
                aria-label="所属章节"
                list="goodstudy-create-chapters"
                value={parsedNow.metadata.chapter}
                onChange={(e) =>
                  handleMetadataChange({
                    ...parsedNow.metadata,
                    chapter: e.target.value,
                  })
                }
                placeholder="选择或输入章节（可留空）"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:w-44 sm:py-1"
              />
              {courseChapterOptions.length > 0 && (
                <datalist id="goodstudy-create-chapters">
                  {courseChapterOptions.map((ch) => (
                    <option key={ch} value={ch} />
                  ))}
                </datalist>
              )}
              <div className="flex items-center gap-2">
                <Link
                  href={backToCourseHref}
                  className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-center font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 sm:flex-none sm:py-1"
                >
                  返回课程
                </Link>
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={handleSaveToNeon}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-60 sm:flex-none sm:py-1"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>创建并保存笔记</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="flex flex-col gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800 sm:px-4 sm:py-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
        {/* Primary Row: View Switcher + Metadata + Mobile Quick Actions */}
        <div className="flex items-center justify-between gap-2 md:flex-wrap md:justify-start">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
              {viewModes.map((mode) => {
                const Icon = mode.icon;
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition sm:gap-1.5 sm:px-2.5 ${
                      active
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleMetadataPanel}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition sm:gap-1.5 sm:px-2.5 ${
                showMetadataPanel
                  ? "border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">元数据</span>
            </button>
          </div>

          {/* Mobile Primary Action Cluster */}
          <div className="flex items-center gap-1.5 md:hidden">
            <button
              type="button"
              onClick={openInlineAiPrompt}
              aria-label="呼出 AI"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                inlineAiOpen
                  ? "border-blue-500 bg-blue-600 text-white"
                  : "border-blue-200 bg-blue-50/70 text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>AI</span>
            </button>

            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={handleSaveToNeon}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>保存</span>
            </button>

            <button
              type="button"
              aria-label="更多工具"
              aria-expanded={mobileToolsOpen}
              onClick={() => setMobileToolsOpen((v) => !v)}
              className={`inline-flex items-center justify-center rounded-lg border p-1.5 text-xs transition ${
                mobileToolsOpen
                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300"
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>

          {/* Desktop-only left secondary links */}
          <div className="hidden items-center gap-2 md:flex">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <FileText className="h-3.5 w-3.5" />
              <select
                aria-label="加载理工科模板"
                defaultValue=""
                onChange={(e) => {
                  const selected = STEM_TEMPLATES.find((t) => t.id === e.target.value);
                  if (selected) loadTemplate(selected.content);
                  e.target.value = "";
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="" disabled>
                  加载理工科示例模板...
                </option>
                {STEM_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedCourseId && (
              <Link
                href={
                  parsedNow.metadata.chapter
                    ? `/courses/${selectedCourseId}/chapters/${encodeURIComponent(parsedNow.metadata.chapter)}`
                    : `/courses/${selectedCourseId}`
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>返回课程</span>
              </Link>
            )}

            {articleId && (
              <>
                <Link
                  href={(() => {
                    const activeCourseId = selectedCourseId ?? articleData?.article?.courseId ?? null;
                    const activeChapter =
                      parsedPreview.metadata.chapter || articleData?.article?.chapter || "";
                    return activeCourseId
                      ? `/courses/${activeCourseId}/chapters/${encodeURIComponent(activeChapter || "__none__")}/notes/${articleId}`
                      : `/notes/${articleId}`;
                  })()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>阅读视图</span>
                </Link>
                <button
                  type="button"
                  onClick={handleNewDraft}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>新建草稿</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Save Notice / Undo Banner on Mobile */}
        {(saveNotice || lastAiUndoSnapshot !== null) && (
          <div className="flex flex-wrap items-center gap-2 md:hidden">
            {saveNotice && (
              <span
                className={`text-xs font-medium ${
                  saveNotice.type === "ok"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {saveNotice.text}
              </span>
            )}
            {lastAiUndoSnapshot !== null && (
              <button
                type="button"
                onClick={undoLastAiInsert}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>撤回 AI 插入</span>
              </button>
            )}
          </div>
        )}

        {/* Secondary Tools: Always visible on md+, collapsible on mobile */}
        <div
          className={`${
            mobileToolsOpen ? "flex" : "hidden"
          } flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800/80 md:flex md:gap-2 md:border-t-0 md:pt-0`}
        >
          {saveNotice && (
            <span
              className={`hidden text-xs font-medium md:inline ${
                saveNotice.type === "ok"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {saveNotice.text}
            </span>
          )}

          {lastAiUndoSnapshot !== null && (
            <button
              type="button"
              onClick={undoLastAiInsert}
              className="hidden items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 md:inline-flex"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>撤回 AI 插入</span>
            </button>
          )}

          {/* Mobile-only template & route links inside collapsible tools */}
          <div className="flex w-full items-center gap-1 text-xs text-slate-500 md:hidden">
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <select
              aria-label="加载理工科模板"
              defaultValue=""
              onChange={(e) => {
                const selected = STEM_TEMPLATES.find((t) => t.id === e.target.value);
                if (selected) loadTemplate(selected.content);
                e.target.value = "";
                setMobileToolsOpen(false);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="" disabled>
                加载理工科示例模板...
              </option>
              {STEM_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>

          {selectedCourseId && (
            <Link
              href={
                parsedNow.metadata.chapter
                  ? `/courses/${selectedCourseId}/chapters/${encodeURIComponent(parsedNow.metadata.chapter)}`
                  : `/courses/${selectedCourseId}`
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 md:hidden"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>返回课程</span>
            </Link>
          )}

          {articleId && (
            <>
              <Link
                href={(() => {
                  const activeCourseId = selectedCourseId ?? articleData?.article?.courseId ?? null;
                  const activeChapter =
                    parsedPreview.metadata.chapter || articleData?.article?.chapter || "";
                  return activeCourseId
                    ? `/courses/${activeCourseId}/chapters/${encodeURIComponent(activeChapter || "__none__")}/notes/${articleId}`
                    : `/notes/${articleId}`;
                })()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 md:hidden"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>阅读视图</span>
              </Link>
              <button
                type="button"
                onClick={handleNewDraft}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 md:hidden"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>新建草稿</span>
              </button>
            </>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={openInlineAiPrompt}
            className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition md:inline-flex ${
              inlineAiOpen
                ? "border-blue-500 bg-blue-600 text-white"
                : "border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>呼出 AI (Ctrl+K)</span>
          </button>

          <button
            type="button"
            onClick={handleFormatDocument}
            title="统一标题层级（H1起步保留6级深度）、公式定界符与列表格式"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>规范格式</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>打开 .md</span>
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "已复制" : "复制"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出 .md</span>
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={handleSaveToNeon}
            className="hidden items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 md:inline-flex"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {articleId ? "更新保存" : isContextNewNote ? "创建笔记" : "存入知识库"}
            </span>
          </button>
        </div>
      </div>

      {/* Optional Metadata Form */}
      {showMetadataPanel && (
        <FrontmatterPanel
          metadata={parsedNow.metadata}
          onChange={handleMetadataChange}
          courses={coursesData?.courses ?? []}
          selectedCourseId={selectedCourseId}
          onCourseChange={setSelectedCourseId}
          chapterSuggestions={courseChapterOptions}
        />
      )}

      {/* STEM LaTeX / Mermaid Snippet Bar */}
      {viewMode !== "preview" && (
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50/40 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900/20 sm:px-4 lg:flex-wrap">
          <span className="mr-1 shrink-0 text-[11px] font-medium text-slate-400">快捷片段:</span>
          {STEM_SNIPPETS.map((snippet) => (
            <button
              key={snippet.id}
              type="button"
              title={snippet.description}
              onClick={() => insertSnippet(snippet)}
              className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 transition hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
            >
              {snippet.label}
            </button>
          ))}
        </div>
      )}

      {/* Inline AI Command Bar (Ctrl+K) */}
      {inlineAiOpen && viewMode !== "preview" && (
        <div className="border-b border-blue-200 bg-blue-50/60 px-3 py-2.5 dark:border-blue-900 dark:bg-blue-950/30 sm:px-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium text-blue-800 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {selection.selectedText
                  ? `已选中 ${selection.selectedText.length} 字符（将直接替换选中内容）`
                  : `光标位于第 ${currentCursorLine} 行（结果将直接插入此处）`}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoInsertResult}
                  onChange={(e) => setAutoInsertResult(e.target.checked)}
                />
                <span>生成完毕自动插入文档</span>
              </label>

              <button
                type="button"
                onClick={() => setInlineAiOpen(false)}
                className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const prompt = inlineAiPrompt.trim();
              if (!prompt) return;
              runInlineAi(
                selection.selectedText ? "editor_rewrite" : "editor_continue",
                prompt,
              );
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              ref={inlineInputRef}
              type="text"
              value={inlineAiPrompt}
              onChange={(e) => setInlineAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setInlineAiOpen(false);
                }
              }}
              placeholder="输入指令（如：继续写出泰勒余项证明 / 把选中公式转为 align 排版 / 生成解题流程图）..."
              className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-blue-800 dark:bg-slate-950 sm:min-w-[240px] sm:text-xs"
            />
            <button
              type="submit"
              disabled={!inlineAiPrompt.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>生成并插入</span>
            </button>
            <div className="no-scrollbar flex w-full flex-nowrap items-center gap-1 overflow-x-auto text-[11px] sm:w-auto sm:flex-wrap">
              <button
                type="button"
                onClick={() =>
                  runInlineAi(
                    "editor_continue",
                    "请紧接光标前文继续推导或补充接下来的核心内容。",
                  )
                }
                className="shrink-0 rounded border border-blue-200 bg-white px-2 py-1 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                续写推导
              </button>
              <button
                type="button"
                onClick={() =>
                  runInlineAi(
                    selection.selectedText ? "editor_rewrite" : "editor_continue",
                    selection.selectedText
                      ? "请润色并补全选中内容的推导细节与严谨性。"
                      : "请补充该定理的适用条件与常见坑点提示。",
                  )
                }
                className="shrink-0 rounded border border-blue-200 bg-white px-2 py-1 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                润色/补全
              </button>
              <button
                type="button"
                onClick={() =>
                  runInlineAi(
                    "editor_rewrite",
                    selection.selectedText
                      ? "请将选中内容整理为规范的 LaTeX 数学公式与 Markdown 表达。"
                      : "请写出一段规范的 LaTeX 推导公式示例。",
                  )
                }
                className="shrink-0 rounded border border-blue-200 bg-white px-2 py-1 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                转为 LaTeX
              </button>
              <button
                type="button"
                onClick={() =>
                  runInlineAi(
                    "generate_mermaid",
                    "请基于当前内容输出一个可直接插入文档的 Mermaid 流程图代码块，不要额外说明。",
                  )
                }
                className="shrink-0 rounded border border-blue-200 bg-white px-2 py-1 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                生成 Mermaid
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {viewMode !== "preview" && (
          <div
            className={`flex min-h-0 flex-col ${
              viewMode === "edit"
                ? "min-h-[60dvh] lg:col-span-2 lg:min-h-0"
                : "min-h-[42dvh] lg:min-h-0"
            }`}
          >
            <textarea
              ref={textareaRef}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              onSelect={(e) => syncSelectionFromTextarea(e.currentTarget)}
              onKeyUp={(e) => syncSelectionFromTextarea(e.currentTarget)}
              onClick={(e) => syncSelectionFromTextarea(e.currentTarget)}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-transparent p-3 font-mono text-sm leading-relaxed text-slate-800 outline-none dark:text-slate-200 sm:p-4 sm:text-[13.5px]"
              placeholder="在此编写纯文本 Markdown、LaTeX 公式或 Mermaid 图表（Ctrl+K 呼出 AI 直接插入）..."
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-400 dark:border-slate-800 sm:px-4">
              <span className="truncate">
                <span className="hidden sm:inline">
                  {articleId
                    ? `正在编辑知识库笔记 #${articleId} · Ctrl+K 呼出 AI`
                    : "草稿自动本地暂存 · Ctrl+K 呼出 AI 直接插入"}
                </span>
                <span className="sm:hidden">
                  {articleId ? `笔记 #${articleId}` : "草稿自动暂存"}
                </span>
              </span>
              <span className="shrink-0">
                {headingContext.currentHeadingLevel > 0
                  ? `H${headingContext.currentHeadingLevel}（余 ${headingContext.remainingHeadingDepth} 级）`
                  : "正文顶层（余 6 级）"}{" "}
                · 第 {currentCursorLine}/{lineCount} 行 · {rawContent.length} 字
              </span>
            </div>
          </div>
        )}

        {viewMode !== "edit" && (
          <div
            className={`min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 ${
              viewMode === "preview"
                ? "min-h-[60dvh] lg:col-span-2 lg:min-h-0"
                : "min-h-[42dvh] lg:min-h-0"
            }`}
          >
            {/* Preview Metadata Header */}
            <div className="mb-4 border-b border-slate-200 pb-3.5 dark:border-slate-800 sm:mb-5 sm:pb-4">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {parsedPreview.metadata.subject}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {parsedPreview.metadata.stage}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  {DIFFICULTY_LABELS[parsedPreview.metadata.difficulty] ?? parsedPreview.metadata.difficulty}
                </span>
                {parsedPreview.metadata.chapter && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {parsedPreview.metadata.chapter}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                {parsedPreview.metadata.title}
              </h1>
              {parsedPreview.metadata.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {parsedPreview.metadata.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <MarkdownRenderer content={parsedPreview.body} />
          </div>
        )}
      </div>
    </div>
  );
}
