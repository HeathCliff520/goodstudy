"use client";

import {
  BookOpen,
  CheckCircle2,
  Circle,
  Edit3,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  type CourseItem,
  useCourses,
  useCreateCourse,
  useDeleteArticle,
  useDeleteCourse,
  useInfiniteArticles,
  useSeedStarterData,
  useToggleArticleComplete,
} from "@/hooks/use-knowledge-base";

const DIFFICULTY_BADGE: Record<string, { label: string; className: string }> = {
  easy: {
    label: "基础",
    className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  medium: {
    label: "中等",
    className: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  },
  hard: {
    label: "压轴",
    className: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  },
};

export function CoursesWorkspace() {
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [completed, setCompleted] = useState<"all" | "true" | "false">("all");
  const [selectedTag, setSelectedTag] = useState("");

  const [showNewCourseForm, setShowNewCourseForm] = useState(false);
  const [newSubject, setNewSubject] = useState("高等数学");
  const [newStage, setNewStage] = useState("强化");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: coursesData, isLoading: coursesLoading } = useCourses();
  const createCourse = useCreateCourse();
  const deleteCourse = useDeleteCourse();
  const seedStarter = useSeedStarterData();
  const toggleComplete = useToggleArticleComplete();
  const deleteArticle = useDeleteArticle();

  const articlesQuery = useInfiniteArticles({
    q: debouncedQuery || undefined,
    courseId: selectedCourseId,
    difficulty: difficulty || undefined,
    tag: selectedTag || undefined,
    completed,
  });

  const groupedCourses = useMemo(() => {
    const groups = new Map<string, CourseItem[]>();
    for (const course of coursesData?.courses ?? []) {
      const list = groups.get(course.subject) ?? [];
      list.push(course);
      groups.set(course.subject, list);
    }
    return Array.from(groups.entries());
  }, [coursesData]);

  const articles = useMemo(
    () => articlesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [articlesQuery.data],
  );

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newSubject.trim()) return;
    await createCourse.mutateAsync({
      subject: newSubject.trim(),
      stage: newStage,
      title: newTitle.trim(),
      description: newDescription.trim(),
    });
    setNewTitle("");
    setNewDescription("");
    setShowNewCourseForm(false);
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-3.5rem)] max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[290px_1fr]">
      {/* Left Sidebar: STEM Curriculum Tree */}
      <aside className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">学科与课程目录</h2>
          <button
            type="button"
            onClick={() => setShowNewCourseForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>新建课程</span>
          </button>
        </div>

        {showNewCourseForm && (
          <form
            onSubmit={handleCreateCourse}
            className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-xs dark:border-blue-900 dark:bg-blue-950/20"
          >
            <input
              type="text"
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="学科（如 高等数学 / 408）"
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={newStage}
              onChange={(e) => setNewStage(e.target.value)}
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="基础">基础阶段</option>
              <option value="强化">强化阶段</option>
              <option value="冲刺">冲刺阶段</option>
            </select>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="课程名称"
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="简介（可选）"
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowNewCourseForm(false)}
                className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={createCourse.isPending}
                className="rounded bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {createCourse.isPending ? "创建中..." : "创建"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setSelectedCourseId(null);
              setCompleted("all");
            }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-medium transition ${
              selectedCourseId === null && completed === "all"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            <span>全部课程笔记</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCourseId(null);
              setCompleted("false");
            }}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-medium transition ${
              selectedCourseId === null && completed === "false"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            <span>待掌握笔记</span>
          </button>
        </div>

        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          {coursesLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>加载课程树...</span>
            </div>
          ) : groupedCourses.length === 0 ? (
            <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500 dark:border-slate-800">
              <p>还没有课程目录，可先初始化清北理工科起步示例。</p>
              <button
                type="button"
                disabled={seedStarter.isPending}
                onClick={() => seedStarter.mutate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{seedStarter.isPending ? "导入中..." : "导入理工科示例"}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedCourses.map(([subject, list]) => (
                <div key={subject} className="space-y-1">
                  <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {subject}
                  </div>
                  {list.map((course) => {
                    const active = selectedCourseId === course.id;
                    return (
                      <div
                        key={course.id}
                        className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                          active
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                            : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCourseId(course.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate font-medium">{course.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {course.stage} · {course.completedCount}/{course.articleCount} 已掌握
                          </div>
                        </button>
                        <button
                          type="button"
                          title="删除课程"
                          onClick={() => {
                            if (window.confirm(`确认删除课程「${course.title}」？（笔记会保留为独立笔记）`)) {
                              if (selectedCourseId === course.id) {
                                setSelectedCourseId(null);
                              }
                              deleteCourse.mutate(course.id);
                            }
                          }}
                          className="ml-1 hidden rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:inline-flex dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content: Search & Notes List */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-800">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="全文检索笔记标题、公式正文、章节或标签..."
              className="w-full bg-transparent text-sm outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 outline-none dark:border-slate-800 dark:bg-slate-900"
            >
              <option value="">全部难度</option>
              <option value="easy">基础</option>
              <option value="medium">中等</option>
              <option value="hard">压轴</option>
            </select>

            <select
              value={completed}
              onChange={(e) => setCompleted(e.target.value as "all" | "true" | "false")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 outline-none dark:border-slate-800 dark:bg-slate-900"
            >
              <option value="all">全部状态</option>
              <option value="false">待学习</option>
              <option value="true">已掌握</option>
            </select>

            <Link
              href={selectedCourseId ? `/editor?courseId=${selectedCourseId}` : "/editor"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建笔记</span>
            </Link>
          </div>
        </div>

        {selectedTag && (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>当前标签筛选：</span>
            <button
              type="button"
              onClick={() => setSelectedTag("")}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
            >
              <span>#{selectedTag}</span>
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {articlesQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>正在检索 Neon 知识库...</span>
          </div>
        ) : articlesQuery.isError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-300">
            加载笔记失败：{articlesQuery.error.message}
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 py-16 text-center dark:border-slate-800">
            <BookOpen className="h-8 w-8 text-slate-300 dark:text-slate-700" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                暂无匹配的课程笔记
              </p>
              <p className="text-xs text-slate-500">
                你可以调整筛选条件、前往在线编辑器新建笔记，或导入清北理工科起步示例。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/editor"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>去编辑器创建</span>
              </Link>
              {(coursesData?.courses.length ?? 0) === 0 && (
                <button
                  type="button"
                  disabled={seedStarter.isPending}
                  onClick={() => seedStarter.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>导入起步示例</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {articles.map((article) => {
              const badge = DIFFICULTY_BADGE[article.difficulty] ?? DIFFICULTY_BADGE.medium;
              const subjectLabel =
                article.courseSubject ||
                (typeof article.frontmatter?.subject === "string"
                  ? article.frontmatter.subject
                  : "理工基础");

              return (
                <article
                  key={article.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <button
                        type="button"
                        title={article.isCompleted ? "标记为待学习" : "标记为已掌握"}
                        onClick={() =>
                          toggleComplete.mutate({
                            id: article.id,
                            isCompleted: !article.isCompleted,
                          })
                        }
                        className="mt-1 shrink-0 text-slate-400 transition hover:text-emerald-600"
                      >
                        {article.isCompleted ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                            {subjectLabel}
                          </span>
                          {article.courseTitle && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {article.courseTitle}
                            </span>
                          )}
                          <span className={`rounded-full px-2 py-0.5 font-medium ${badge.className}`}>
                            {badge.label}
                          </span>
                          {article.chapter && (
                            <span className="text-slate-400">{article.chapter}</span>
                          )}
                        </div>

                        <Link
                          href={`/notes/${article.id}`}
                          className="block text-base font-semibold tracking-tight hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          {article.title}
                        </Link>

                        {article.summary && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            {article.summary}
                          </p>
                        )}

                        {article.tags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {article.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setSelectedTag(tag)}
                                className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 text-xs">
                      <Link
                        href={`/notes/${article.id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        阅读
                      </Link>
                      <Link
                        href={`/editor?id=${article.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>编辑</span>
                      </Link>
                      <button
                        type="button"
                        title="删除笔记"
                        onClick={() => {
                          if (window.confirm(`确认删除笔记「${article.title}」？`)) {
                            deleteArticle.mutate(article.id);
                          }
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}

            {articlesQuery.hasNextPage && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={articlesQuery.isFetchingNextPage}
                  onClick={() => articlesQuery.fetchNextPage()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  {articlesQuery.isFetchingNextPage && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>加载更多笔记</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
