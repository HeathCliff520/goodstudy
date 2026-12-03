import { ArrowRight, BookOpen, BrainCircuit, FileCode2, FileUp, Target } from "lucide-react";
import Link from "next/link";

const modules = [
  {
    title: "网页端双栏在线编辑",
    desc: "左侧纯文本源码与快捷公式片段，右侧实时防抖预览，支持 KaTeX 宏与 Mermaid 图表。",
    icon: FileCode2,
    href: "/editor",
    badge: "已就绪 · 立即体验",
    cta: "打开在线编辑器",
  },
  {
    title: "理工科课程与定理库",
    desc: "按学科与阶段（基础/强化/冲刺）组织推导讲义，支持多行 LaTeX 与 Mermaid 图表。",
    icon: BookOpen,
    href: "/courses",
    badge: "已就绪 · 立即查看",
    cta: "进入课程笔记库",
  },
  {
    title: "高分题库与模考闭环",
    desc: "覆盖客观题与证明/计算/算法大题，支持踩点 Rubric 自评、错因归类与间隔重复复习。",
    icon: Target,
    href: "/questions",
    badge: "已就绪 · 开始刷题",
    cta: "进入题库与模考大厅",
  },
  {
    title: "多格式数据导入中心",
    desc: "兼容 Markdown/ZIP、JSON、CSV/XLSX、LaTeX 与 Word/PDF AI 清洗入库，导入前校对核验。",
    icon: FileUp,
    href: "/import",
    badge: "已就绪 · 立即导入",
    cta: "打开多格式导入中心",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-5xl flex-col justify-center px-6 py-12">
      <div className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/70 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
          <BrainCircuit className="h-3.5 w-3.5" />
          <span>全阶段功能就绪 · 课程笔记 / 在线编辑 / 题库模考 / DeepSeek AI / 多格式导入导出</span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight">GoodStudy</h1>
        <p className="max-w-2xl text-base text-slate-600 dark:text-slate-300">
          面向理工科与考研冲刺场景的纯文本个人知识库、海量题库与 AI 助教平台。
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2">
        {modules.map((item) => {
          const Icon = item.icon;
          const cardContent = (
            <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 p-5 transition hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 font-semibold">
                    <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <h2>{item.title}</h2>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {item.badge}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>

              {item.href && (
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <span>{item.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              )}
            </div>
          );

          return item.href ? (
            <Link key={item.title} href={item.href} className="block">
              {cardContent}
            </Link>
          ) : (
            <div key={item.title}>{cardContent}</div>
          );
        })}
      </section>
    </main>
  );
}
