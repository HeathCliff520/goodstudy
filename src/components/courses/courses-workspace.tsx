"use client";

import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Edit3,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  PanelLeft,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { InlineMathText } from "@/components/markdown/inline-math-text";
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

const SUBJECT_PRESETS = [
  "408",
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "专业课",
  "英语",
  "政治",
];

const STAGE_FILTERS = ["", "基础", "强化", "冲刺"] as const;

function buildNoteHref(
  noteId: number,
  courseId?: number | null,
  chapter?: string | null,
  edit = false,
): string {
  const base = courseId
    ? `/courses/${courseId}/chapters/${encodeURIComponent(chapter || "__none__")}/notes/${noteId}`
    : `/notes/${noteId}`;
  return edit ? `${base}/edit` : base;
}

interface CoursesWorkspaceProps {
  initialCourseId?: number | null;
  initialSubject?: string;
  initialChapter?: string;
  initialTag?: string;
  initialCompleted?: "all" | "true" | "false";
  initialNewCourse?: boolean;
}

export function CoursesWorkspace({
  initialCourseId = null,
  initialSubject = "",
  initialChapter = "",
  initialTag = "",
  initialCompleted = "all",
  initialNewCourse = false,
}: CoursesWorkspaceProps) {
  const router = useRouter();
  const selectedSubject = initialSubject;
  const selectedCourseId = initialCourseId;
  const selectedChapter = initialChapter;
  const [stageFilter, setStageFilter] = useState<string>("");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [completed, setCompleted] = useState<"all" | "true" | "false">(initialCompleted);
  const [selectedTag, setSelectedTag] = useState(initialTag);

  const [collapsedSubjects, setCollapsedSubjects] = useState<Record<string, boolean>>({});
  const [collapsedCourses, setCollapsedCourses] = useState<Record<number, boolean>>({});

  const [showNewCourseForm, setShowNewCourseForm] = useState(initialNewCourse);
  const [mobileTreeOpen, setMobileTreeOpen] = useState(initialNewCourse);
  const [newSubject, setNewSubject] = useState(initialSubject || "408");
  const [newStage, setNewStage] = useState("强化");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");

  useEffect(() => {
    setCompleted(initialCompleted);
  }, [initialCompleted]);

  useEffect(() => {
    setSelectedTag(initialTag);
  }, [initialTag]);

  useEffect(() => {
    setShowNewCourseForm(initialNewCourse);
    if (initialNewCourse) {
      setMobileTreeOpen(true);
    }
  }, [initialNewCourse]);

  useEffect(() => {
    if (!initialNewCourse) {
      setMobileTreeOpen(false);
    }
  }, [selectedSubject, selectedCourseId, selectedChapter, initialCompleted, initialTag, initialNewCourse]);

  useEffect(() => {
    if (initialSubject) setNewSubject(initialSubject);
  }, [initialSubject]);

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
    chapter: selectedChapter || undefined,
    subject: selectedSubject || undefined,
    stage: stageFilter || undefined,
    difficulty: difficulty || undefined,
    tag: selectedTag || undefined,
    completed,
  });

  // Group courses strictly by Level 1 (subject) -> Level 2 (course) -> Level 3 (chapters)
  // Stage acts purely as a filter tag, never occupying a tree level.
  const groupedTree = useMemo(() => {
    const allCourses = coursesData?.courses ?? [];
    const filteredCourses = stageFilter
      ? allCourses.filter((c) => c.stage === stageFilter)
      : allCourses;

    const groups = new Map<
      string,
      {
        subject: string;
        courses: CourseItem[];
        articleCount: number;
        completedCount: number;
      }
    >();

    for (const course of filteredCourses) {
      let group = groups.get(course.subject);
      if (!group) {
        group = {
          subject: course.subject,
          courses: [],
          articleCount: 0,
          completedCount: 0,
        };
        groups.set(course.subject, group);
      }
      group.courses.push(course);
      group.articleCount += course.articleCount;
      group.completedCount += course.completedCount;
    }
    return Array.from(groups.values());
  }, [coursesData, stageFilter]);

  const subjectChoices = useMemo(() => {
    const set = new Set<string>(SUBJECT_PRESETS);
    for (const c of coursesData?.courses ?? []) {
      set.add(c.subject);
    }
    return Array.from(set);
  }, [coursesData]);

  const articles = useMemo(
    () => articlesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [articlesQuery.data],
  );

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    const subjectVal = newSubject.trim();
    const titleVal = newTitle.trim();
    if (!titleVal || !subjectVal) return;

    const res = await createCourse.mutateAsync({
      subject: subjectVal,
      stage: newStage,
      title: titleVal,
      description: newDescription.trim(),
    });

    // Auto-expand the subject & navigate to the real course route
    setCollapsedSubjects((prev) => ({ ...prev, [subjectVal]: false }));
    setNewTitle("");
    setNewDescription("");
    setShowNewCourseForm(false);
    router.push(`/courses/${res.course.id}`);
  }

  const activeCourse = useMemo(
    () => (coursesData?.courses ?? []).find((c) => c.id === selectedCourseId) ?? null,
    [coursesData, selectedCourseId],
  );

  const newNoteHref = useMemo(() => {
    if (selectedCourseId && selectedChapter) {
      return `/courses/${selectedCourseId}/chapters/${encodeURIComponent(selectedChapter)}/new`;
    }
    if (selectedCourseId) {
      return `/courses/${selectedCourseId}/new`;
    }
    if (selectedSubject) {
      return `/editor?subject=${encodeURIComponent(selectedSubject)}`;
    }
    return "/editor";
  }, [selectedCourseId, selectedChapter, selectedSubject]);

  const toggleNewCourseHref = showNewCourseForm
    ? selectedSubject
      ? `/courses/subject/${encodeURIComponent(selectedSubject)}`
      : "/courses"
    : selectedSubject
      ? `/courses/subject/${encodeURIComponent(selectedSubject)}/new`
      : "/courses/new";

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-3.5rem)] max-w-7xl grid-cols-1 gap-4 px-3 py-4 sm:gap-6 sm:px-4 sm:py-6 lg:grid-cols-[290px_1fr] xl:grid-cols-[315px_1fr]">
      {/* Mobile/Tablet Backdrop for Course Tree Drawer */}
      {mobileTreeOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileTreeOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
        />
      )}

      {/* Left Sidebar: Fixed 3-Level Tree (学科 -> 课程 -> 章节) */}
      <aside
        className={`${
          mobileTreeOpen
            ? "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(86vw,340px)] flex-col gap-4 overflow-y-auto border-r border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-950"
            : "hidden"
        } lg:sticky lg:top-20 lg:z-auto lg:flex lg:h-auto lg:max-h-[calc(100dvh-6.5rem)] lg:w-auto lg:flex-col lg:gap-4 lg:overflow-y-auto lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-4 lg:shadow-none lg:dark:border-slate-800 lg:dark:bg-slate-950`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">学科 · 课程 · 章节</h2>
            <p className="text-[11px] text-slate-400">固定三级目录树</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href={toggleNewCourseHref}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>新建课程</span>
            </Link>
            <button
              type="button"
              aria-label="关闭目录树"
              onClick={() => setMobileTreeOpen(false)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {showNewCourseForm && (
          <form
            onSubmit={handleCreateCourse}
            className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-xs dark:border-blue-900 dark:bg-blue-950/20"
          >
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                1. 所属学科（一级目录）
              </span>
              <input
                type="text"
                required
                list="goodstudy-course-subjects"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="例如：408 / 高等数学 / 专业课"
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <datalist id="goodstudy-course-subjects">
                {subjectChoices.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                2. 课程名称（二级目录）
              </span>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="例如：数据结构 / 操作系统 / 线代"
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  阶段标签（筛选用）
                </span>
                <select
                  value={newStage}
                  onChange={(e) => setNewStage(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="基础">基础</option>
                  <option value="强化">强化</option>
                  <option value="冲刺">冲刺</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  简介（可选）
                </span>
                <input
                  type="text"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="简要说明"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
            </div>

            <div className="flex justify-end gap-1.5 pt-1">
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
                {createCourse.isPending ? "创建中..." : "确认创建"}
              </button>
            </div>
          </form>
        )}

        {/* Quick Views */}
        <div className="space-y-1 text-xs">
          <Link
            href="/courses"
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-medium transition ${
              selectedCourseId === null && !selectedSubject && !selectedTag && completed === "all"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            <span>全部课程笔记</span>
          </Link>
          <Link
            href="/courses/pending"
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left font-medium transition ${
              selectedCourseId === null && !selectedSubject && !selectedTag && completed === "false"
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            <span>待掌握笔记</span>
          </Link>
        </div>

        {/* 3-Level Collapsible Tree */}
        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          {coursesLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>加载三级课程树...</span>
            </div>
          ) : groupedTree.length === 0 ? (
            <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500 dark:border-slate-800">
              <p>
                {stageFilter
                  ? `「${stageFilter}」阶段标签下暂无课程`
                  : "还没有课程目录，可先导入清北理工科起步示例。"}
              </p>
              {!stageFilter && (
                <button
                  type="button"
                  disabled={seedStarter.isPending}
                  onClick={() => seedStarter.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{seedStarter.isPending ? "导入中..." : "导入理工科示例"}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {groupedTree.map((group) => {
                const subjectExpanded = !collapsedSubjects[group.subject];
                const subjectActive =
                  selectedSubject === group.subject && selectedCourseId === null;

                return (
                  <div key={group.subject} className="space-y-1">
                    {/* Level 1: Subject */}
                    <div
                      className={`group flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs transition ${
                        subjectActive
                          ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                          : "font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedSubjects((prev) => ({
                            ...prev,
                            [group.subject]: subjectExpanded,
                          }))
                        }
                        className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                      >
                        {subjectExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <Link
                        href={`/courses/subject/${encodeURIComponent(group.subject)}`}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        {subjectExpanded ? (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        )}
                        <span className="truncate">{group.subject}</span>
                      </Link>

                      <span className="text-[10px] font-normal text-slate-400">
                        {group.completedCount}/{group.articleCount}
                      </span>

                      <Link
                        href={`/courses/subject/${encodeURIComponent(group.subject)}/new`}
                        title={`在「${group.subject}」下新建课程`}
                        className="inline-flex rounded p-0.5 text-slate-400 opacity-60 transition hover:bg-blue-100 hover:text-blue-700 group-hover:opacity-100 dark:hover:bg-blue-950"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Link>
                    </div>

                    {/* Level 2: Courses */}
                    {subjectExpanded && (
                      <div className="ml-3.5 space-y-1 border-l border-slate-200 pl-2 dark:border-slate-800">
                        {group.courses.map((course) => {
                          const hasChapters = (course.chapters?.length ?? 0) > 0;
                          const courseExpanded = !collapsedCourses[course.id];
                          const courseActive =
                            selectedCourseId === course.id && !selectedChapter;

                          return (
                            <div key={course.id} className="space-y-0.5">
                              <div
                                className={`group flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs transition ${
                                  courseActive
                                    ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                                    : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                                }`}
                              >
                                {hasChapters ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedCourses((prev) => ({
                                        ...prev,
                                        [course.id]: courseExpanded,
                                      }))
                                    }
                                    className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                                  >
                                    {courseExpanded ? (
                                      <ChevronDown className="h-3 w-3" />
                                    ) : (
                                      <ChevronRight className="h-3 w-3" />
                                    )}
                                  </button>
                                ) : (
                                  <span className="w-4 shrink-0" />
                                )}

                                <Link
                                  href={`/courses/${course.id}`}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-medium">
                                      {course.title}
                                    </span>
                                    <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                      {course.stage}
                                    </span>
                                  </div>
                                </Link>

                                <span className="text-[10px] text-slate-400">
                                  {course.completedCount}/{course.articleCount}
                                </span>

                                <Link
                                  href={`/courses/${course.id}/new`}
                                  title={`在「${course.title}」下新建笔记`}
                                  className="inline-flex rounded p-0.5 text-slate-400 opacity-60 transition hover:bg-blue-100 hover:text-blue-700 group-hover:opacity-100 dark:hover:bg-blue-950"
                                >
                                  <Plus className="h-3 w-3" />
                                </Link>

                                <button
                                  type="button"
                                  title="删除课程"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `确认删除课程「${course.title}」？（笔记会保留为独立笔记）`,
                                      )
                                    ) {
                                      deleteCourse.mutate(course.id);
                                      if (selectedCourseId === course.id) {
                                        router.push("/courses");
                                      }
                                    }
                                  }}
                                  className="inline-flex rounded p-0.5 text-slate-400 opacity-45 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>

                              {/* Level 3: Chapters */}
                              {hasChapters && courseExpanded && (
                                <div className="ml-4 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                                  {course.chapters.map((ch) => {
                                    const chapterKey = ch.chapter || "__none__";
                                    const chapterActive =
                                      selectedCourseId === course.id &&
                                      selectedChapter === chapterKey;

                                    return (
                                      <div key={chapterKey} className="space-y-0.5">
                                        <div
                                          className={`group flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[11px] transition ${
                                            chapterActive
                                              ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                                              : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
                                          }`}
                                        >
                                          <Link
                                            href={`/courses/${course.id}/chapters/${encodeURIComponent(chapterKey)}`}
                                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                                          >
                                            <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                                            <span className="truncate">
                                              {ch.chapter || "未分章节"}
                                            </span>
                                          </Link>

                                          <span className="text-[10px] text-slate-400">
                                            {ch.completedCount}/{ch.articleCount}
                                          </span>

                                          <Link
                                            href={`/courses/${course.id}/chapters/${encodeURIComponent(chapterKey)}/new`}
                                            title={`在「${ch.chapter || "未分章节"}」下新建笔记`}
                                            className="inline-flex rounded p-0.5 text-slate-400 opacity-60 transition hover:text-blue-600 group-hover:opacity-100"
                                          >
                                            <Plus className="h-3 w-3" />
                                          </Link>
                                        </div>

                                        {ch.notes && ch.notes.length > 0 && (
                                          <div className="ml-3 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                                            {ch.notes.map((note) => (
                                              <Link
                                                key={note.id}
                                                href={buildNoteHref(note.id, course.id, ch.chapter)}
                                                className="flex items-center justify-between gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-blue-400"
                                              >
                                                <span className="truncate">{note.title}</span>
                                                {note.isCompleted && (
                                                  <span
                                                    title="已掌握"
                                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                                                  />
                                                )}
                                              </Link>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content: Breadcrumb + Stage Pills + Search + Notes List */}
      <section className="flex min-w-0 flex-col gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileTreeOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900 lg:hidden"
            >
              <PanelLeft className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>目录树</span>
            </button>

            <nav className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Link href="/courses" className="hover:text-slate-900 dark:hover:text-slate-100">
                全部课程
              </Link>
              {(selectedSubject || activeCourse) && (
                <>
                  <span>/</span>
                  <Link
                    href={`/courses/subject/${encodeURIComponent(selectedSubject || activeCourse?.subject || "")}`}
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    {selectedSubject || activeCourse?.subject}
                  </Link>
                </>
              )}
              {activeCourse && (
                <>
                  <span>/</span>
                  <Link
                    href={`/courses/${activeCourse.id}`}
                    className="font-medium text-slate-800 hover:text-blue-600 dark:text-slate-200"
                  >
                    {activeCourse.title}
                  </Link>
                </>
              )}
              {selectedChapter && (
                <>
                  <span>/</span>
                  <span className="font-medium text-blue-600 dark:text-blue-400">
                    {selectedChapter === "__none__" ? "未分章节" : selectedChapter}
                  </span>
                </>
              )}
            </nav>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950 sm:p-4">
          {/* Stage Filter Pills (tag-based, non-tree) */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto text-xs">
            <span className="shrink-0 text-[11px] font-medium text-slate-400">阶段标签：</span>
            {STAGE_FILTERS.map((st) => {
              const active = stageFilter === st;
              return (
                <button
                  key={st || "all"}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {st || "全部阶段"}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <div className="flex w-full min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-800 sm:min-w-[220px]">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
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

            <div className="grid grid-cols-2 gap-2 text-xs sm:flex sm:flex-wrap sm:items-center">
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
                href={newNoteHref}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 sm:col-span-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新建笔记</span>
              </Link>
            </div>
          </div>
        </div>

        {(selectedTag || selectedSubject || selectedChapter) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>当前筛选：</span>
            {selectedSubject && (
              <Link
                href="/courses"
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span>学科：{selectedSubject}</span>
                <X className="h-3 w-3" />
              </Link>
            )}
            {selectedChapter && (
              <Link
                href={selectedCourseId ? `/courses/${selectedCourseId}` : "/courses"}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span>
                  章节：{selectedChapter === "__none__" ? "未分章节" : selectedChapter}
                </span>
                <X className="h-3 w-3" />
              </Link>
            )}
            {selectedTag && (
              <Link
                href="/courses"
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
              >
                <span>#{selectedTag}</span>
                <X className="h-3 w-3" />
              </Link>
            )}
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
                你可以调整筛选条件、在当前课程/章节下新建笔记，或导入清北理工科起步示例。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={newNoteHref}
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
                  className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700 sm:p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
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
                          <Link
                            href={`/courses/subject/${encodeURIComponent(subjectLabel)}`}
                            className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                          >
                            {subjectLabel}
                          </Link>
                          {article.courseTitle &&
                            (article.courseId ? (
                              <Link
                                href={`/courses/${article.courseId}`}
                                className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {article.courseTitle}
                              </Link>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {article.courseTitle}
                              </span>
                            ))}
                          <span className={`rounded-full px-2 py-0.5 font-medium ${badge.className}`}>
                            {badge.label}
                          </span>
                          {article.chapter &&
                            (article.courseId ? (
                              <Link
                                href={`/courses/${article.courseId}/chapters/${encodeURIComponent(article.chapter)}`}
                                className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                              >
                                {article.chapter}
                              </Link>
                            ) : (
                              <span className="text-slate-400">{article.chapter}</span>
                            ))}
                        </div>

                        <Link
                          href={buildNoteHref(article.id, article.courseId, article.chapter)}
                          className="block text-base font-semibold tracking-tight hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          {article.title}
                        </Link>

                        {article.summary && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            <InlineMathText text={article.summary} />
                          </p>
                        )}

                        {article.tags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {article.tags.map((tag) => (
                              <Link
                                key={tag}
                                href={`/courses/tag/${encodeURIComponent(tag)}`}
                                className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400"
                              >
                                #{tag}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800/80 sm:border-t-0 sm:pt-0">
                      <Link
                        href={buildNoteHref(article.id, article.courseId, article.chapter)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        阅读
                      </Link>
                      <Link
                        href={buildNoteHref(article.id, article.courseId, article.chapter, true)}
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
