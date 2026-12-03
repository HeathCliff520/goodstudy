"use client";

import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  FilePlus2,
  ListTree,
  Loader2,
  Target,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import { useArticle, useToggleArticleComplete } from "@/hooks/use-knowledge-base";
import { getQuestionTypeLabel } from "@/lib/questions";
import { useAiStore } from "@/stores/ai-store";

interface TocItem {
  level: number;
  text: string;
}

function extractOutline(markdownBody: string): TocItem[] {
  const withoutCode = markdownBody.replace(/```[\s\S]*?```/g, "");
  const headings: TocItem[] = [];
  for (const line of withoutCode.split(/\r?\n/)) {
    const match = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].replace(/[`$*]/g, "").trim(),
      });
    }
  }
  return headings;
}

export function NoteReader({ articleId }: { articleId: number }) {
  const { data, isLoading, isError, error } = useArticle(articleId);
  const toggleComplete = useToggleArticleComplete();
  const { triggerAction } = useAiStore();

  const article = data?.article;
  const outline = useMemo(
    () => (article ? extractOutline(article.contentMd) : []),
    [article],
  );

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
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center gap-2 text-sm text-slate-500">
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

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-[1fr_240px]">
      <main className="min-w-0 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-950 sm:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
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
              onClick={() =>
                triggerAction(
                  {
                    kind: "article",
                    title: article.title,
                    subject: subjectLabel,
                    articleContent: article.contentMd,
                  },
                  "generate_question",
                  "请基于这篇笔记内容命制一道高水准理工科练习题，输出完整题库 Markdown 供我核验。",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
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

        <header className="mb-6 space-y-3">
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

          <h1 className="text-3xl font-bold tracking-tight">{article.title}</h1>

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
        </header>

        <MarkdownRenderer content={article.contentMd} />

        {article.relatedQuestions && article.relatedQuestions.length > 0 && (
          <section className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Target className="h-4 w-4 text-blue-600" />
              <span>本定理关联例题与真题（{article.relatedQuestions.length}）</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {article.relatedQuestions.map((q) => (
                <Link
                  key={q.id}
                  href={`/questions/${q.id}`}
                  className="rounded-xl border border-slate-200 p-3.5 text-xs transition hover:border-blue-400 hover:bg-blue-50/30 dark:border-slate-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/20"
                >
                  <div className="mb-1 font-medium text-blue-700 dark:text-blue-300">
                    {q.subject} · {getQuestionTypeLabel(q.questionType)}
                  </div>
                  <p className="line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-300">
                    {q.stemPreview}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Right Sticky Outline */}
      <aside className="hidden lg:block">
        <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <ListTree className="h-3.5 w-3.5" />
            <span>推导大纲</span>
          </div>
          {outline.length === 0 ? (
            <p className="text-xs text-slate-400">正文暂无章节标题</p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              {outline.map((item, idx) => (
                <li
                  key={`${item.text}-${idx}`}
                  style={{ paddingLeft: `${(item.level - 1) * 10}px` }}
                  className="truncate"
                >
                  {item.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
