"use client";

import type { CourseItem } from "@/hooks/use-knowledge-base";
import type { ContentType, DocumentMetadata, NoteDifficulty } from "@/lib/markdown";

interface FrontmatterPanelProps {
  metadata: DocumentMetadata;
  onChange: (next: DocumentMetadata) => void;
  courses?: CourseItem[];
  selectedCourseId?: number | null;
  onCourseChange?: (courseId: number | null) => void;
  chapterSuggestions?: string[];
}

const SUBJECT_PRESETS = [
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "数据结构",
  "计算机组成原理",
  "操作系统",
  "计算机网络",
  "专业课",
  "英语",
  "政治",
];

const STAGE_OPTIONS = ["基础", "强化", "冲刺"];

export function FrontmatterPanel({
  metadata,
  onChange,
  courses = [],
  selectedCourseId = null,
  onCourseChange,
  chapterSuggestions = [],
}: FrontmatterPanelProps) {
  function updateField<K extends keyof DocumentMetadata>(key: K, value: DocumentMetadata[K]) {
    onChange({
      ...metadata,
      [key]: value,
    });
  }

  return (
    <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 bg-slate-50/70 px-3 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/50 sm:grid-cols-2 sm:gap-3 sm:px-4 lg:grid-cols-4">
      <label className="flex min-w-0 flex-col gap-1 sm:col-span-2">
        <span className="font-medium text-slate-600 dark:text-slate-300">标题 (title)</span>
        <input
          type="text"
          value={metadata.title}
          onChange={(e) => updateField("title", e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
          placeholder="输入课程讲义、定理或题目标题"
        />
      </label>

      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium text-slate-600 dark:text-slate-300">归属课程 (Neon)</span>
        <select
          value={selectedCourseId ?? ""}
          onChange={(e) => {
            const val = e.target.value;
            const nextId = val ? Number(val) : null;
            onCourseChange?.(nextId);
            if (nextId) {
              const matched = courses.find((c) => c.id === nextId);
              if (matched) {
                onChange({
                  ...metadata,
                  subject: matched.subject,
                  stage: matched.stage,
                });
              }
            }
          }}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">未归属课程（独立笔记）</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              [{course.subject} · {course.stage}] {course.title}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium text-slate-600 dark:text-slate-300">类型</span>
          <select
            value={metadata.type}
            onChange={(e) => updateField("type", e.target.value as ContentType)}
            className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 sm:px-2"
          >
            <option value="note">笔记</option>
            <option value="course">讲义</option>
            <option value="question">题目</option>
          </select>
        </label>

        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium text-slate-600 dark:text-slate-300">阶段</span>
          <select
            value={metadata.stage}
            onChange={(e) => updateField("stage", e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 sm:px-2"
          >
            {STAGE_OPTIONS.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-0 flex-col gap-1">
          <span className="font-medium text-slate-600 dark:text-slate-300">难度</span>
          <select
            value={metadata.difficulty}
            onChange={(e) => updateField("difficulty", e.target.value as NoteDifficulty)}
            className="w-full rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 sm:px-2"
          >
            <option value="easy">基础</option>
            <option value="medium">中等</option>
            <option value="hard">压轴</option>
          </select>
        </label>
      </div>

      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium text-slate-600 dark:text-slate-300">学科 (subject)</span>
        <input
          list="goodstudy-subjects"
          value={metadata.subject}
          onChange={(e) => updateField("subject", e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
        />
        <datalist id="goodstudy-subjects">
          {SUBJECT_PRESETS.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </label>

      <label className="flex min-w-0 flex-col gap-1">
        <span className="font-medium text-slate-600 dark:text-slate-300">章节 / 来源 (chapter)</span>
        <input
          type="text"
          list="goodstudy-chapters"
          value={metadata.chapter}
          onChange={(e) => updateField("chapter", e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
          placeholder="例如：一元函数微分学"
        />
        {chapterSuggestions.length > 0 && (
          <datalist id="goodstudy-chapters">
            {chapterSuggestions.map((ch) => (
              <option key={ch} value={ch} />
            ))}
          </datalist>
        )}
      </label>

      <label className="flex min-w-0 flex-col gap-1 sm:col-span-2">
        <span className="font-medium text-slate-600 dark:text-slate-300">考点标签 (逗号分隔)</span>
        <input
          type="text"
          value={metadata.tags.join(", ")}
          onChange={(e) =>
            updateField(
              "tags",
              e.target.value
                .split(/[,，]/)
                .map((tag) => tag.trim())
                .filter(Boolean),
            )
          }
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
          placeholder="泰勒公式, 中值定理, 边界讨论"
        />
      </label>
    </div>
  );
}
