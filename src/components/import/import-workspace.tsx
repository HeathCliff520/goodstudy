"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import { useCourses } from "@/hooks/use-knowledge-base";
import type {
  DuplicatePolicy,
  ImportTargetKind,
  StagedImportItem,
  TabularColumnMapping,
} from "@/lib/importers/types";
import { computeContentHash, parseMarkdownDocument } from "@/lib/markdown";

const SUBJECT_PRESETS = [
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "数据结构",
  "计算机组成原理",
  "操作系统",
  "计算机网络",
  "专业课",
];

interface TabularPreviewResponse {
  filename: string;
  headers: string[];
  totalRows: number;
  sampleRows: Record<string, string>[];
}

export function ImportWorkspace() {
  const queryClient = useQueryClient();
  const { data: coursesData } = useCourses();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState("");
  const [targetKind, setTargetKind] = useState<ImportTargetKind>("question");
  const [defaultSubject, setDefaultSubject] = useState("高等数学");
  const [useAi, setUseAi] = useState(true);

  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
  } | null>(null);

  const [tabularPreview, setTabularPreview] = useState<TabularPreviewResponse | null>(null);
  const [tabularMapping, setTabularMapping] = useState<TabularColumnMapping | null>(null);

  const [stagedItems, setStagedItems] = useState<StagedImportItem[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>("skip");
  const [targetCourseId, setTargetCourseId] = useState<number | null>(null);

  const activeItem = useMemo(
    () => stagedItems.find((item) => item.uid === selectedUid) ?? stagedItems[0] ?? null,
    [stagedItems, selectedUid],
  );

  const activeBodyForPreview = useMemo(() => {
    if (!activeItem) return "";
    return parseMarkdownDocument(activeItem.rawMd).body;
  }, [activeItem]);

  async function handleParse(customMapping?: TabularColumnMapping) {
    setErrorMsg(null);
    setCommitResult(null);
    setParsing(true);

    try {
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("files", file);
      }
      if (selectedFiles.length === 0 && rawText.trim()) {
        formData.append("rawText", rawText);
      }
      formData.append("targetKind", targetKind);
      formData.append("defaultSubject", defaultSubject);
      formData.append("useAi", String(useAi));
      if (customMapping) {
        formData.append("tabularMappingJson", JSON.stringify(customMapping));
      }

      const res = await fetch("/api/import/parse", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        error?: string;
        kind?: "tabular_preview" | "staged";
        preview?: TabularPreviewResponse;
        suggestedMapping?: TabularColumnMapping;
        items?: StagedImportItem[];
      };

      if (!res.ok) {
        throw new Error(data.error || `解析失败 (${res.status})`);
      }

      if (data.kind === "tabular_preview" && data.preview && data.suggestedMapping) {
        setTabularPreview(data.preview);
        setTabularMapping(data.suggestedMapping);
        setStagedItems([]);
        return;
      }

      setTabularPreview(null);
      setTabularMapping(null);
      const items = data.items ?? [];
      setStagedItems(items);
      setSelectedUid(items[0]?.uid ?? null);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "解析失败");
    } finally {
      setParsing(false);
    }
  }

  function updateActiveItemRaw(nextRaw: string) {
    if (!activeItem) return;
    const parsed = parseMarkdownDocument(nextRaw);
    setStagedItems((prev) =>
      prev.map((item) =>
        item.uid === activeItem.uid
          ? {
              ...item,
              title: parsed.metadata.title || item.title,
              rawMd: nextRaw,
              contentHash: computeContentHash(nextRaw),
            }
          : item,
      ),
    );
  }

  function removeItem(uid: string) {
    setStagedItems((prev) => prev.filter((item) => item.uid !== uid));
  }

  async function handleCommit() {
    if (stagedItems.length === 0) return;
    setErrorMsg(null);
    setCommitting(true);

    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: stagedItems,
          duplicatePolicy,
          courseId: targetCourseId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        createdCount: number;
        updatedCount: number;
        skippedCount: number;
      };
      if (!res.ok) {
        throw new Error(data.error || `入库失败 (${res.status})`);
      }

      setCommitResult({
        createdCount: data.createdCount,
        updatedCount: data.updatedCount,
        skippedCount: data.skippedCount,
      });

      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "批量入库失败");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-6">
      {/* Header & Upload Box */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">多格式数据导入中心</h1>
            <p className="text-xs text-slate-500">
              支持 Markdown / ZIP（含 Obsidian/Notion）、JSON / JSONL、CSV / XLSX / Anki TXT、LaTeX (.tex) 以及 Word (.docx) / PDF / 零散文本 AI 清洗入库。
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".md,.markdown,.mdx,.zip,.json,.jsonl,.csv,.tsv,.xlsx,.xls,.tex,.docx,.pdf,.txt"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                setSelectedFiles(picked);
                setTabularPreview(null);
              }}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900/30"
            >
              <UploadCloud className="h-7 w-7 text-blue-600 dark:text-blue-400" />
              <div className="line-clamp-2 break-all text-xs font-medium text-slate-700 dark:text-slate-200 sm:break-normal">
                {selectedFiles.length > 0
                  ? `已选择 ${selectedFiles.length} 个文件：${selectedFiles.map((f) => f.name).join("、")}`
                  : "点击选择单个或多个数据文件（支持 .md .zip .json .csv .xlsx .tex .docx .pdf .txt）"}
              </div>
            </button>

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={selectedFiles.length > 0}
              placeholder="或直接粘贴零散题目文本 / LaTeX 讲义 / Markdown 内容（未选择文件时生效）..."
              className="w-full rounded-xl border border-slate-200 bg-transparent p-3 font-mono text-sm outline-none focus:border-blue-500 disabled:opacity-50 dark:border-slate-800 sm:text-xs"
            />
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/30">
            <div className="space-y-3">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">默认导入类型</span>
                <select
                  value={targetKind}
                  onChange={(e) => setTargetKind(e.target.value as ImportTargetKind)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="question">题库题目（支持自动判题/解析）</option>
                  <option value="article">课程讲义 / 定理笔记</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">默认学科</span>
                <select
                  value={defaultSubject}
                  onChange={(e) => setDefaultSubject(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  {SUBJECT_PRESETS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-950">
                <input
                  type="checkbox"
                  checked={useAi}
                  onChange={(e) => setUseAi(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="flex items-center gap-1 font-medium text-blue-700 dark:text-blue-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI 智能清洗非结构化文档
                  </span>
                  <span className="text-[11px] text-slate-500">
                    对 .pdf / .docx / 零散 .txt 自动拆题并还原 LaTeX 公式
                  </span>
                </span>
              </label>
            </div>

            <div className="flex gap-2">
              {selectedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFiles([]);
                    setTabularPreview(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  清空文件
                </button>
              )}
              <button
                type="button"
                disabled={parsing || (selectedFiles.length === 0 && !rawText.trim())}
                onClick={() => void handleParse()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {parsing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                <span>{parsing ? "解析中..." : "解析并进入校对台"}</span>
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {commitResult && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                批量入库完成：新增 {commitResult.createdCount} 条，覆盖更新 {commitResult.updatedCount} 条，跳过重复 {commitResult.skippedCount} 条。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/courses"
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
              >
                去课程笔记库查看
              </Link>
              <Link
                href="/questions"
                className="rounded-md bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-700"
              >
                去题库开始刷题
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Tabular Column Mapping Step */}
      {tabularPreview && tabularMapping && (
        <section className="space-y-4 rounded-2xl border border-blue-200 bg-white p-4 dark:border-blue-900 dark:bg-slate-950 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              <span>
                表格列映射：{tabularPreview.filename}（共 {tabularPreview.totalRows} 行）
              </span>
            </div>
            <button
              type="button"
              disabled={parsing}
              onClick={() => void handleParse(tabularMapping)}
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              按映射生成校对预览
            </button>
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1">
              <span className="font-medium">题干 / 正文列 *</span>
              <select
                value={tabularMapping.titleOrStemCol}
                onChange={(e) =>
                  setTabularMapping({ ...tabularMapping, titleOrStemCol: e.target.value })
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                {tabularPreview.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium">答案列</span>
              <select
                value={tabularMapping.answerCol ?? ""}
                onChange={(e) =>
                  setTabularMapping({ ...tabularMapping, answerCol: e.target.value || undefined })
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">（无）</option>
                {tabularPreview.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium">解析 / 背面列</span>
              <select
                value={tabularMapping.solutionCol ?? ""}
                onChange={(e) =>
                  setTabularMapping({ ...tabularMapping, solutionCol: e.target.value || undefined })
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">（无）</option>
                {tabularPreview.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium">标签列</span>
              <select
                value={tabularMapping.tagsCol ?? ""}
                onChange={(e) =>
                  setTabularMapping({ ...tabularMapping, tagsCol: e.target.value || undefined })
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">（无）</option>
                {tabularPreview.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr>
                  {tabularPreview.headers.map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabularPreview.sampleRows.map((row, idx) => (
                  <tr key={idx} className="border-t border-slate-200 dark:border-slate-800">
                    {tabularPreview.headers.map((h) => (
                      <td key={h} className="max-w-[220px] truncate px-3 py-1.5">
                        {row[h]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Staging Preview Workbench */}
      {stagedItems.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 sm:p-5">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="text-sm font-semibold">
              导入前校对工作台（共 {stagedItems.length} 条）
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:flex sm:flex-wrap sm:items-center">
              <select
                value={targetCourseId ?? ""}
                onChange={(e) =>
                  setTargetCourseId(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900 sm:w-auto sm:py-1.5"
              >
                <option value="">不绑定特定课程</option>
                {(coursesData?.courses ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.subject}] {c.title}
                  </option>
                ))}
              </select>

              <select
                value={duplicatePolicy}
                onChange={(e) => setDuplicatePolicy(e.target.value as DuplicatePolicy)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900 sm:w-auto sm:py-1.5"
              >
                <option value="skip">重复处理：跳过已有</option>
                <option value="overwrite">重复处理：覆盖更新</option>
                <option value="keep_both">重复处理：保留两份</option>
              </select>

              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50 sm:w-auto sm:py-1.5"
              >
                {committing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>确认批量入库 ({stagedItems.length})</span>
              </button>
            </div>
          </div>

          <div className="grid min-h-[420px] grid-cols-1 gap-4 lg:min-h-[520px] lg:grid-cols-[280px_1fr]">
            {/* Left Items List */}
            <div className="max-h-[240px] space-y-2 overflow-y-auto pr-1 lg:max-h-[560px]">
              {stagedItems.map((item) => {
                const active = activeItem?.uid === item.uid;
                return (
                  <div
                    key={item.uid}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs transition ${
                      active
                        ? "border-blue-500 bg-blue-50/60 dark:bg-blue-950/30"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedUid(item.uid)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium dark:bg-slate-800">
                          {item.targetKind === "question" ? "题目" : "笔记"}
                        </span>
                        {item.duplicateStatus === "same" && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            内容重复
                          </span>
                        )}
                        {item.duplicateStatus === "conflict" && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                            同名冲突
                          </span>
                        )}
                        {item.duplicateStatus === "new" && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            全新
                          </span>
                        )}
                      </div>
                      <div className="truncate font-medium">{item.title}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {item.sourceFile}
                      </div>
                    </button>
                    <button
                      type="button"
                      title="移出本次导入"
                      onClick={() => removeItem(item.uid)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Right Dual-Pane Item Verifier */}
            {activeItem && (
              <div className="grid min-h-0 grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800 xl:grid-cols-2 xl:divide-x xl:divide-y-0">
                <textarea
                  value={activeItem.rawMd}
                  onChange={(e) => updateActiveItemRaw(e.target.value)}
                  spellCheck={false}
                  className="min-h-[300px] resize-none bg-transparent p-3.5 font-mono text-xs leading-relaxed outline-none"
                />
                <div className="max-h-[560px] overflow-y-auto p-4">
                  <MarkdownRenderer content={activeBodyForPreview} />
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
