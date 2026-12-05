"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  Database,
  Edit3,
  FileCode2,
  FileUp,
  FolderPlus,
  Loader2,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { InlineMathText } from "@/components/markdown/inline-math-text";
import { useSeedStarterData } from "@/hooks/use-knowledge-base";
import { getQuestionTypeLabel } from "@/lib/questions";
import { useUiStore } from "@/stores/ui-store";

interface DashboardData {
  counts: {
    courses: number;
    articles: number;
    completedArticles: number;
    questions: number;
    dueQuestions: number;
    mistakeQuestions: number;
    bookmarkedQuestions: number;
  };
  subjectProgress: Array<{
    subject: string;
    articlesTotal: number;
    articlesCompleted: number;
    questionsTotal: number;
    questionsWrong: number;
  }>;
  mistakeBreakdown: Array<{
    reason: string;
    label: string;
    count: number;
  }>;
  recentArticles: Array<{
    id: number;
    title: string;
    chapter: string;
    difficulty: string;
    isCompleted: boolean;
    updatedAt: string;
    subject: string;
  }>;
  duePreview: Array<{
    id: number;
    subject: string;
    questionType: string;
    stemPreview: string;
    wrongCount: number;
  }>;
}

export function DashboardHome() {
  const queryClient = useQueryClient();
  const { targetSchool, targetExamDate, setExamTarget } = useUiStore();
  const seedStarter = useSeedStarterData();

  const [mounted, setMounted] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [schoolInput, setSchoolInput] = useState(targetSchool);
  const [dateInput, setDateInput] = useState(targetExamDate);

  useEffect(() => {
    setMounted(true);
    setSchoolInput(targetSchool);
    setDateInput(targetExamDate);
  }, [targetSchool, targetExamDate]);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const res = await fetch("/api/dashboard");
      const data = (await res.json()) as DashboardData & { error?: string };
      if (!res.ok) throw new Error(data.error || "加载仪表盘失败");
      return data;
    },
  });

  const healthQuery = useQuery({
    queryKey: ["health-status"],
    queryFn: async () => {
      const res = await fetch("/api/health");
      return (await res.json()) as { ok: boolean; database?: string };
    },
  });

  const aiStatusQuery = useQuery({
    queryKey: ["ai-status"],
    queryFn: async () => {
      const res = await fetch("/api/ai/status");
      return (await res.json()) as { configured: boolean; model?: string };
    },
  });

  async function handleSeedAll() {
    await seedStarter.mutateAsync();
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["question-stats"] });
  }

  const daysRemaining = (() => {
    if (!mounted) return null;
    const targetMs = new Date(`${targetExamDate}T00:00:00`).getTime();
    if (Number.isNaN(targetMs)) return null;
    return Math.ceil((targetMs - Date.now()) / (24 * 60 * 60 * 1000));
  })();

  const data = dashboardQuery.data;
  const isEmptyKnowledgeBase =
    data &&
    data.counts.courses === 0 &&
    data.counts.articles === 0 &&
    data.counts.questions === 0;

  const maxMistakeCount =
    data && data.mistakeBreakdown.length > 0
      ? Math.max(...data.mistakeBreakdown.map((m) => m.count))
      : 1;

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-7">
      {/* Top Sprint Goal & System Status Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>
                  目标：{mounted ? targetSchool : "清华大学 / 北京大学"}
                  {daysRemaining !== null &&
                    (daysRemaining >= 0
                      ? ` · 距考研初试 ${daysRemaining} 天`
                      : " · 冲刺复试中")}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Database className="h-3 w-3 text-emerald-500" />
                <span>Neon: {healthQuery.data?.database ?? "checking"}</span>
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Bot className="h-3 w-3 text-blue-500" />
                <span>
                  AI:{" "}
                  {aiStatusQuery.data?.configured
                    ? aiStatusQuery.data.model || "已就绪"
                    : "未配置"}
                </span>
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              GoodStudy 个人冲刺工作台
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              纯文本知识沉淀 → 多格式导入清洗 → 高强度刷题与踩点复盘 → DeepSeek 推导纠错闭环
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 text-xs sm:w-auto">
            <button
              type="button"
              onClick={() => setEditingGoal((v) => !v)}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 sm:flex-none sm:py-1.5"
            >
              {editingGoal ? "收起目标设置" : "设置考研目标"}
            </button>
            <Link
              href="/editor"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-700 sm:flex-none sm:py-1.5"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>写新笔记</span>
            </Link>
          </div>
        </div>

        {editingGoal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setExamTarget(schoolInput.trim() || "清华大学 / 北京大学", dateInput);
              setEditingGoal(false);
            }}
            className="mt-4 grid grid-cols-1 items-end gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800 sm:flex sm:flex-wrap"
          >
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">目标院校与专业</span>
              <input
                type="text"
                value={schoolInput}
                onChange={(e) => setSchoolInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 sm:w-60 sm:py-1.5 sm:text-xs"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">初试日期</span>
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 sm:w-auto sm:py-1.5 sm:text-xs"
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-3.5 py-2 font-medium text-white dark:bg-slate-100 dark:text-slate-900 sm:w-auto sm:py-1.5"
            >
              保存目标
            </button>
          </form>
        )}
      </section>

      {/* Zero-to-One Onboarding Card when DB is empty */}
      {isEmptyKnowledgeBase && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-6 dark:border-blue-900 dark:bg-blue-950/20">
          <div className="mb-4 flex items-center gap-2.5">
            <Rocket className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold">
                从零开始：30 秒初始化你的清北理工个人知识库
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                当前数据库还是空的，你可以一键导入理工科起步包，或直接从新建课程/批量导入开始。
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              disabled={seedStarter.isPending}
              onClick={() => void handleSeedAll()}
              className="flex flex-col items-start gap-1.5 rounded-xl border border-blue-300 bg-white p-4 text-left transition hover:border-blue-500 dark:border-blue-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                {seedStarter.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>1. 一键导入理工起步包</span>
              </div>
              <p className="text-[11px] text-slate-500">
                自动写入高数/线代/408 示例课程、公式推导笔记与 5 道典型真题
              </p>
            </button>

            <Link
              href="/courses/new"
              className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <FolderPlus className="h-4 w-4 text-emerald-600" />
                <span>2. 创建第一门课程</span>
              </div>
              <p className="text-[11px] text-slate-500">
                按「学科 + 基础/强化/冲刺阶段」搭建个人复习目录树
              </p>
            </Link>

            <Link
              href="/editor"
              className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <FileCode2 className="h-4 w-4 text-blue-600" />
                <span>3. 双栏编写推导笔记</span>
              </div>
              <p className="text-[11px] text-slate-500">
                支持 KaTeX 宏、Mermaid 流程图与 Ctrl+K 呼出 AI 直接插入
              </p>
            </Link>

            <Link
              href="/import"
              className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <FileUp className="h-4 w-4 text-amber-600" />
                <span>4. 批量导入已有资料</span>
              </div>
              <p className="text-[11px] text-slate-500">
                导入 MD/ZIP、JSON、CSV/XLSX、LaTeX 与 PDF/Word 试卷
              </p>
            </Link>
          </div>
        </section>
      )}

      {/* 4 Core KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Link
          href="/courses"
          className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950 sm:p-5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-1 text-xs text-slate-500 sm:mb-2">
            <span className="truncate">课程与定理笔记</span>
            <BookOpen className="h-4 w-4 shrink-0 text-blue-600" />
          </div>
          <div className="text-xl font-bold sm:text-2xl">{data?.counts.articles ?? "—"}</div>
          <div className="mt-1 text-[11px] leading-snug text-slate-500 sm:text-xs">
            {data
              ? `${data.counts.courses} 门课程 · 已掌握 ${data.counts.completedArticles} 篇`
              : "正在统计..."}
          </div>
        </Link>

        <Link
          href="/questions/due"
          className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950 sm:p-5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-1 text-xs text-slate-500 sm:mb-2">
            <span className="truncate">今日待复习题目</span>
            <RotateCcw className="h-4 w-4 shrink-0 text-emerald-600" />
          </div>
          <div className="text-xl font-bold sm:text-2xl">{data?.counts.dueQuestions ?? "—"}</div>
          <div className="mt-1 text-[11px] leading-snug text-slate-500 sm:text-xs">
            题库总计 {data?.counts.questions ?? 0} 题 · 点击进入间隔复习
          </div>
        </Link>

        <Link
          href="/questions/mistakes"
          className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-rose-400 dark:border-slate-800 dark:bg-slate-950 sm:p-5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-1 text-xs text-slate-500 sm:mb-2">
            <span className="truncate">错题本待攻克</span>
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          </div>
          <div className="text-xl font-bold sm:text-2xl">{data?.counts.mistakeQuestions ?? "—"}</div>
          <div className="mt-1 text-[11px] leading-snug text-slate-500 sm:text-xs">
            按错因归类二刷，配合 AI 纠错定位卡点
          </div>
        </Link>

        <Link
          href="/questions/bookmarked"
          className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-amber-400 dark:border-slate-800 dark:bg-slate-950 sm:p-5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-1 text-xs text-slate-500 sm:mb-2">
            <span className="truncate">好题与压轴收藏</span>
            <Bookmark className="h-4 w-4 shrink-0 text-amber-500" />
          </div>
          <div className="text-xl font-bold sm:text-2xl">{data?.counts.bookmarkedQuestions ?? "—"}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 sm:text-xs">
            <span>去开启限时模考</span>
            <ArrowRight className="h-3 w-3 shrink-0" />
          </div>
        </Link>
      </section>

      {/* Main Analytics & Quick Resume */}
      <section className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Left: Subject Mastery & Mistake Breakdown */}
        <div className="space-y-4 sm:space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">各科进度总览</h2>
              <Link href="/courses" className="text-xs text-blue-600 hover:underline">
                管理课程树
              </Link>
            </div>

            {!data || data.subjectProgress.length === 0 ? (
              <p className="text-xs text-slate-400">暂无学科进度数据</p>
            ) : (
              <div className="space-y-3">
                {data.subjectProgress.map((item) => {
                  const pct =
                    item.articlesTotal > 0
                      ? Math.round((item.articlesCompleted / item.articlesTotal) * 100)
                      : 0;
                  return (
                    <div key={item.subject} className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                        <Link
                          href={`/courses/subject/${encodeURIComponent(item.subject)}`}
                          className="font-medium hover:text-blue-600"
                        >
                          {item.subject}
                        </Link>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          <span>
                            笔记 {item.articlesCompleted}/{item.articlesTotal} ({pct}%)
                          </span>
                          <Link
                            href={`/questions?subject=${encodeURIComponent(item.subject)}`}
                            className="hover:text-blue-600"
                          >
                            题库 {item.questionsTotal} 题
                            {item.questionsWrong > 0 ? `（错 ${item.questionsWrong}）` : ""}
                          </Link>
                        </div>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">高频错因分布</h2>
              <Link
                href="/questions/mistakes"
                className="text-xs text-blue-600 hover:underline"
              >
                去错题本复盘
              </Link>
            </div>

            {!data || data.mistakeBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">
                暂无错因记录（在刷题解析下方标注错因后，这里会自动统计薄弱项）
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {data.mistakeBreakdown.map((item) => (
                  <div key={item.reason} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium">{item.label}</span>
                      <span className="font-mono text-slate-500">{item.count} 题</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{
                          width: `${Math.round((item.count / maxMistakeCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Recent Notes & Priority Review Questions */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">最近更新笔记</h2>
              <Link href="/courses" className="text-xs text-blue-600 hover:underline">
                全部笔记
              </Link>
            </div>

            {!data || data.recentArticles.length === 0 ? (
              <p className="text-xs text-slate-400">还没有保存的笔记</p>
            ) : (
              <div className="space-y-2">
                {data.recentArticles.map((art) => (
                  <div
                    key={art.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-slate-800/80"
                  >
                    <Link
                      href={`/notes/${art.id}`}
                      className="flex min-w-0 flex-1 items-center gap-2 hover:text-blue-600"
                    >
                      {art.isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate font-medium">{art.title}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800">
                        {art.subject}
                      </span>
                    </Link>
                    <Link
                      href={`/notes/${art.id}/edit`}
                      title="继续编辑"
                      className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">优先待复习 / 高频错题</h2>
              <Link
                href="/questions/mock"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
              >
                <Target className="h-3.5 w-3.5" />
                <span>进入模考</span>
              </Link>
            </div>

            {!data || data.duePreview.length === 0 ? (
              <p className="text-xs text-slate-400">
                暂无待复习或错题，去题库刷几道题试试吧
              </p>
            ) : (
              <div className="space-y-2">
                {data.duePreview.map((q) => (
                  <Link
                    key={q.id}
                    href={`/questions/${q.id}`}
                    className="block rounded-lg border border-slate-100 p-3 text-xs transition hover:border-blue-400 dark:border-slate-800/80"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-blue-700 dark:text-blue-300">
                        {q.subject} · {getQuestionTypeLabel(q.questionType)}
                      </span>
                      {q.wrongCount > 0 && (
                        <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                          错 {q.wrongCount} 次
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-1 text-slate-600 dark:text-slate-300">
                      <InlineMathText text={q.stemPreview} />
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
