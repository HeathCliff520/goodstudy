import { BookOpen, BrainCircuit, FileCode2, FileUp, Target } from "lucide-react";

const modules = [
  {
    title: "理工科课程与定理库",
    desc: "按学科与阶段（基础/强化/冲刺）组织推导讲义，支持多行 LaTeX 与 Mermaid 图表。",
    icon: BookOpen,
  },
  {
    title: "网页端双栏在线编辑",
    desc: "左侧纯文本源码与快捷公式片段，右侧实时防抖预览，支持 Frontmatter 双向同步。",
    icon: FileCode2,
  },
  {
    title: "高分题库与模考闭环",
    desc: "覆盖客观题与证明/计算/算法大题，支持踩点 Rubric 自评、错因归类与间隔重复复习。",
    icon: Target,
  },
  {
    title: "多格式数据导入中心",
    desc: "兼容 Markdown/ZIP、JSON、CSV/XLSX、LaTeX 与 Word/PDF AI 清洗入库，导入前校对核验。",
    icon: FileUp,
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <div className="mb-10 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
          <BrainCircuit className="h-3.5 w-3.5" />
          <span>Phase 1 环境骨架已就绪</span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight">GoodStudy</h1>
        <p className="max-w-2xl text-base text-slate-600 dark:text-slate-300">
          面向理工科与考研冲刺场景的纯文本个人知识库、海量题库与 AI 助教平台。
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2">
        {modules.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 p-5 dark:border-slate-800"
            >
              <div className="mb-3 flex items-center gap-2.5 font-semibold">
                <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h2>{item.title}</h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.desc}
              </p>
            </div>
          );
        })}
      </section>
    </main>
  );
}
