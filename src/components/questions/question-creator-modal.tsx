"use client";

import {
  CheckCircle2,
  Code2,
  FileText,
  Layers,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import type { QuestionOption, RubricStep } from "@/db/schema";
import {
  type QuestionDetailItem,
  useCreateQuestion,
  useGenerateBulkQuestions,
  useParseBulkQuestions,
  useUpdateQuestion,
} from "@/hooks/use-questions";
import {
  buildQuestionMarkdown,
  DERIVATION_TYPES,
  getQuestionTypeLabel,
  isObjectiveQuestion,
  parseQuestionMarkdown,
  QUESTION_TYPES,
  type QuestionType,
} from "@/lib/questions";
import { QUESTION_MD_TEMPLATES } from "@/mocks";
import {
  QuestionDraftsStaging,
  type StagedDraftItem,
  toStagedDrafts,
} from "./question-drafts-staging";

const LATEX_QUICK_SNIPPETS = [
  { label: "分数", code: "\\frac{}{}" },
  { label: "极限", code: "\\lim_{x \\to 0} " },
  { label: "积分", code: "\\int_{a}^{b}  \\,dx" },
  { label: "求和", code: "\\sum_{n=1}^{\\infty} " },
  { label: "多行对齐", code: "$$\n\\begin{aligned}\n & =  \\\\\n & = \n\\end{aligned}\n$$" },
];

const DEFAULT_SUBJECTS = [
  "高等数学",
  "线性代数",
  "概率论与数理统计",
  "数据结构",
  "计算机组成原理",
  "操作系统",
  "计算机网络",
  "专业课",
];

type CreatorTab = "form" | "markdown" | "bulk_parse" | "ai_factory";

interface QuestionCreatorModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (newId: number) => void;
  initialRawMd?: string;
  editingQuestion?: QuestionDetailItem | null;
  initialParentQuestion?: { id: number; subject: string; tags?: string[] } | null;
  subjectOptions?: string[];
}

export function QuestionCreatorModal({
  open,
  onClose,
  onCreated,
  initialRawMd,
  editingQuestion = null,
  initialParentQuestion = null,
  subjectOptions = DEFAULT_SUBJECTS,
}: QuestionCreatorModalProps) {
  const createQuestion = useCreateQuestion();
  const updateQuestion = useUpdateQuestion();
  const parseBulk = useParseBulkQuestions();
  const generateBulk = useGenerateBulkQuestions();

  const isEditing = Boolean(editingQuestion);
  const [activeTab, setActiveTab] = useState<CreatorTab>("form");

  // Single-question structured form state
  const [questionType, setQuestionType] = useState<QuestionType>("single_choice");
  const [subject, setSubject] = useState("高等数学");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [source, setSource] = useState("");
  const [yearInput, setYearInput] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [relatedPoint, setRelatedPoint] = useState("");
  const [derivationType, setDerivationType] = useState("");
  const [stemMd, setStemMd] = useState("");
  const [options, setOptions] = useState<QuestionOption[]>([
    { key: "A", text: "" },
    { key: "B", text: "" },
    { key: "C", text: "" },
    { key: "D", text: "" },
  ]);
  const [answerText, setAnswerText] = useState("A");
  const [multiAnswer, setMultiAnswer] = useState<string[]>([]);
  const [rubric, setRubric] = useState<RubricStep[]>([
    { step: "关键思路或公式建立", score: 4 },
    { step: "严格推导与边界验证", score: 6 },
  ]);
  const [solutionsMd, setSolutionsMd] = useState("");
  const [pitfallsMd, setPitfallsMd] = useState("");

  // Raw Markdown state
  const [rawMd, setRawMd] = useState(initialRawMd ?? QUESTION_MD_TEMPLATES.choice);
  const [mobilePreview, setMobilePreview] = useState(false);

  // Bulk text parse state
  const [bulkText, setBulkText] = useState("");
  const [bulkSubject, setBulkSubject] = useState("高等数学");
  const [bulkSource, setBulkSource] = useState("批量导入题集");
  const [bulkUseAi, setBulkUseAi] = useState(true);
  const [bulkDrafts, setBulkDrafts] = useState<StagedDraftItem[]>([]);

  // AI batch factory state
  const [factorySubject, setFactorySubject] = useState("高等数学");
  const [factorySource, setFactorySource] = useState("");
  const [factoryTopic, setFactoryTopic] = useState("");
  const [factoryCount, setFactoryCount] = useState(6);
  const [factoryDiff, setFactoryDiff] = useState<"easy" | "medium" | "hard" | "mixed">("mixed");
  const [factoryTypes, setFactoryTypes] = useState<QuestionType[]>([
    "single_choice",
    "fill_blank",
    "calculation",
  ]);
  const [factoryUseReasoner, setFactoryUseReasoner] = useState(false);
  const [factoryVerify, setFactoryVerify] = useState(false);
  const [factoryDrafts, setFactoryDrafts] = useState<StagedDraftItem[]>([]);

  const [errorMsg, setErrorMsg] = useState("");
  const [batchSuccessMsg, setBatchSuccessMsg] = useState("");

  function hydrateFormFromParsed(parsed: ReturnType<typeof parseQuestionMarkdown>) {
    setQuestionType(parsed.questionType);
    setSubject(parsed.subject || "高等数学");
    setDifficulty(parsed.difficulty);
    setSource(parsed.source || "");
    setYearInput(parsed.year ? String(parsed.year) : "");
    setTagsInput(parsed.tags.join(", "));
    setRelatedPoint(parsed.relatedPoint || "");
    setDerivationType(parsed.derivationType || "");
    setStemMd(parsed.stemMd);
    setSolutionsMd(parsed.solutionsMd);
    setPitfallsMd(parsed.pitfallsMd);

    if (parsed.optionsJson && parsed.optionsJson.length > 0) {
      setOptions(parsed.optionsJson);
    } else {
      setOptions([
        { key: "A", text: "" },
        { key: "B", text: "" },
        { key: "C", text: "" },
        { key: "D", text: "" },
      ]);
    }

    if (parsed.questionType === "multiple_choice") {
      const arr = Array.isArray(parsed.answerJson)
        ? parsed.answerJson.map((x) => String(x).trim().toUpperCase())
        : [];
      setMultiAnswer(arr);
      setAnswerText(arr.join(","));
    } else {
      setAnswerText(
        parsed.answerJson !== null && parsed.answerJson !== undefined
          ? String(parsed.answerJson)
          : "",
      );
      setMultiAnswer([]);
    }

    if (parsed.rubricJson && parsed.rubricJson.length > 0) {
      setRubric(parsed.rubricJson);
    }
  }

  useEffect(() => {
    if (!open) return;
    setErrorMsg("");
    setBatchSuccessMsg("");

    if (editingQuestion) {
      setActiveTab("form");
      setQuestionType(editingQuestion.questionType as QuestionType);
      setSubject(editingQuestion.subject);
      setDifficulty(
        editingQuestion.difficulty === "easy" || editingQuestion.difficulty === "hard"
          ? editingQuestion.difficulty
          : "medium",
      );
      setSource(editingQuestion.source || "");
      setYearInput(editingQuestion.year ? String(editingQuestion.year) : "");
      setTagsInput(editingQuestion.tags.join(", "));
      setRelatedPoint(editingQuestion.relatedPoint || "");
      setDerivationType(editingQuestion.derivationType || "");
      setStemMd(editingQuestion.stemMd);
      setSolutionsMd(editingQuestion.solutionsMd || "");
      setPitfallsMd(editingQuestion.pitfallsMd || "");

      const opts =
        editingQuestion.optionsJson && editingQuestion.optionsJson.length > 0
          ? editingQuestion.optionsJson
          : [
              { key: "A", text: "" },
              { key: "B", text: "" },
              { key: "C", text: "" },
              { key: "D", text: "" },
            ];
      setOptions(opts);

      if (editingQuestion.questionType === "multiple_choice") {
        const arr = Array.isArray(editingQuestion.answerJson)
          ? editingQuestion.answerJson.map((x) => String(x).trim().toUpperCase())
          : [];
        setMultiAnswer(arr);
        setAnswerText(arr.join(","));
      } else {
        setAnswerText(
          editingQuestion.answerJson !== null && editingQuestion.answerJson !== undefined
            ? String(editingQuestion.answerJson)
            : "",
        );
      }

      if (editingQuestion.rubricJson && editingQuestion.rubricJson.length > 0) {
        setRubric(editingQuestion.rubricJson);
      }

      setRawMd(
        buildQuestionMarkdown({
          slug: editingQuestion.slug,
          parentQuestionId: editingQuestion.parentQuestionId,
          derivationType: editingQuestion.derivationType,
          questionType: editingQuestion.questionType,
          subject: editingQuestion.subject,
          source: editingQuestion.source,
          year: editingQuestion.year,
          difficulty: editingQuestion.difficulty,
          tags: editingQuestion.tags,
          relatedArticleSlugs: editingQuestion.relatedArticleSlugs,
          relatedPoint: editingQuestion.relatedPoint,
          optionsJson: editingQuestion.optionsJson,
          answerJson: editingQuestion.answerJson,
          rubricJson: editingQuestion.rubricJson,
          stemMd: editingQuestion.stemMd,
          solutionsMd: editingQuestion.solutionsMd,
          pitfallsMd: editingQuestion.pitfallsMd,
        }),
      );
      return;
    }

    if (initialRawMd) {
      setActiveTab("markdown");
      setRawMd(initialRawMd);
      try {
        hydrateFormFromParsed(parseQuestionMarkdown(initialRawMd));
      } catch {
        // ignore parse errors
      }
      return;
    }

    // Fresh create mode
    setActiveTab("form");
    setQuestionType("single_choice");
    setSubject(initialParentQuestion?.subject || "高等数学");
    setDifficulty("medium");
    setSource(initialParentQuestion ? `手动衍生 · 源自 #${initialParentQuestion.id}` : "");
    setYearInput("");
    setTagsInput(initialParentQuestion?.tags?.join(", ") || "");
    setRelatedPoint("");
    setDerivationType(initialParentQuestion ? "manual" : "");
    setStemMd("");
    setOptions([
      { key: "A", text: "" },
      { key: "B", text: "" },
      { key: "C", text: "" },
      { key: "D", text: "" },
    ]);
    setAnswerText("A");
    setMultiAnswer([]);
    setRubric([
      { step: "关键思路或公式建立", score: 4 },
      { step: "严格推导与边界验证", score: 6 },
    ]);
    setSolutionsMd("");
    setPitfallsMd("");
  }, [open, editingQuestion, initialRawMd, initialParentQuestion]);

  const formAsPayload = useMemo(() => {
    const parsedYear = yearInput.trim() ? Number(yearInput.trim()) : null;
    const tags = tagsInput
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const objective = isObjectiveQuestion(questionType);
    const useOptions =
      questionType === "single_choice" || questionType === "multiple_choice";
    const cleanedOptions = useOptions
      ? options.filter((o) => o.key.trim() && o.text.trim())
      : questionType === "true_false"
        ? [
            { key: "T", text: "正确" },
            { key: "F", text: "错误" },
          ]
        : null;

    let finalAnswer: unknown = null;
    if (questionType === "multiple_choice") {
      finalAnswer = multiAnswer;
    } else if (objective) {
      finalAnswer = answerText.trim() || null;
    }

    const cleanedRubric = !objective
      ? rubric.filter((r) => r.step.trim()).map((r) => ({ step: r.step.trim(), score: Number(r.score) || 1 }))
      : null;

    return {
      parentQuestionId: editingQuestion?.parentQuestionId ?? initialParentQuestion?.id ?? null,
      derivationType: derivationType || (initialParentQuestion ? "manual" : ""),
      questionType,
      subject: subject.trim() || "高等数学",
      source: source.trim(),
      year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
      difficulty,
      tags,
      relatedPoint: relatedPoint.trim(),
      optionsJson: cleanedOptions,
      answerJson: finalAnswer,
      rubricJson: cleanedRubric && cleanedRubric.length > 0 ? cleanedRubric : null,
      stemMd,
      solutionsMd,
      pitfallsMd,
    };
  }, [
    yearInput,
    tagsInput,
    questionType,
    options,
    multiAnswer,
    answerText,
    rubric,
    editingQuestion,
    initialParentQuestion,
    derivationType,
    subject,
    source,
    difficulty,
    relatedPoint,
    stemMd,
    solutionsMd,
    pitfallsMd,
  ]);

  const markdownPreview = useMemo(() => {
    try {
      return parseQuestionMarkdown(rawMd);
    } catch {
      return null;
    }
  }, [rawMd]);

  if (!open) return null;

  function syncFormToMarkdown() {
    setRawMd(buildQuestionMarkdown(formAsPayload));
  }

  function switchTab(next: CreatorTab) {
    setErrorMsg("");
    setBatchSuccessMsg("");
    if (activeTab === "form" && next === "markdown") {
      syncFormToMarkdown();
    } else if (activeTab === "markdown" && next === "form") {
      try {
        hydrateFormFromParsed(parseQuestionMarkdown(rawMd));
      } catch {
        // keep current form
      }
    }
    setActiveTab(next);
  }

  async function handleSaveSingle() {
    setErrorMsg("");
    try {
      if (activeTab === "markdown") {
        if (editingQuestion) {
          await updateQuestion.mutateAsync({ id: editingQuestion.id, rawMd });
          onCreated(editingQuestion.id);
        } else {
          const res = await createQuestion.mutateAsync({
            rawMd,
            parentQuestionId: initialParentQuestion?.id ?? undefined,
            derivationType: derivationType || undefined,
          });
          onCreated(res.question.id);
        }
        onClose();
        return;
      }

      if (!stemMd.trim()) {
        setErrorMsg("题干内容不能为空");
        return;
      }

      if (editingQuestion) {
        await updateQuestion.mutateAsync({
          id: editingQuestion.id,
          ...formAsPayload,
        });
        onCreated(editingQuestion.id);
      } else {
        const res = await createQuestion.mutateAsync(formAsPayload);
        onCreated(res.question.id);
      }
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "保存题目失败");
    }
  }

  async function handleBulkParse() {
    setErrorMsg("");
    setBatchSuccessMsg("");
    try {
      const res = await parseBulk.mutateAsync({
        rawText: bulkText,
        defaultSubject: bulkSubject,
        defaultSource: bulkSource,
        useAi: bulkUseAi,
      });
      setBulkDrafts(toStagedDrafts(res.drafts));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "批量解析失败");
    }
  }

  async function handleFactoryGenerate() {
    setErrorMsg("");
    setBatchSuccessMsg("");
    try {
      const res = await generateBulk.mutateAsync({
        subject: factorySubject,
        topicPrompt: factoryTopic,
        source: factorySource,
        count: factoryCount,
        difficulty: factoryDiff,
        questionTypes: factoryTypes,
        useReasoner: factoryUseReasoner,
        verifyWithReasoner: factoryVerify,
      });
      setFactoryDrafts(toStagedDrafts(res.drafts));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "批量造题失败");
    }
  }

  async function handleReadLocalFile(file: File) {
    const text = await file.text();
    setBulkText((prev) => (prev.trim() ? `${prev.trim()}\n\n===\n\n${text}` : text));
  }

  const combinedSubjects = Array.from(new Set([...DEFAULT_SUBJECTS, ...subjectOptions])).filter(Boolean);
  const savingSingle = createQuestion.isPending || updateQuestion.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:p-4">
      <div className="flex h-dvh w-full max-w-6xl flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl dark:bg-slate-950 sm:h-[90dvh] sm:rounded-2xl sm:border sm:border-slate-200 sm:dark:border-slate-800">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">
              {isEditing
                ? `编辑题目 #${editingQuestion?.id}`
                : initialParentQuestion
                  ? `为母题 #${initialParentQuestion.id} 手动添加衍生题`
                  : "题目录入与批量生成工厂"}
            </h2>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => switchTab("form")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  activeTab === "form"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>可视化表单</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab("markdown")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  activeTab === "markdown"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Markdown 源码</span>
              </button>
              {!isEditing && (
                <>
                  <button
                    type="button"
                    onClick={() => switchTab("bulk_parse")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                      activeTab === "bulk_parse"
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>批量文本拆题</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab("ai_factory")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                      activeTab === "ai_factory"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-blue-700 dark:text-blue-300"
                    }`}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>AI 批量造题</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {errorMsg && <span className="max-w-xs truncate text-xs text-rose-600">{errorMsg}</span>}
            {(activeTab === "form" || activeTab === "markdown") && (
              <button
                type="button"
                disabled={savingSingle}
                onClick={handleSaveSingle}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {savingSingle ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isEditing ? (
                  <Save className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>{isEditing ? "保存修改" : "保存入库"}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="关闭弹窗"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab 1: Visual Form + Live Preview */}
        {activeTab === "form" && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex border-b border-slate-200 bg-slate-50/70 px-3.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900/40 lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePreview((v) => !v)}
                className="rounded-md border border-slate-200 bg-white px-3 py-1 font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                {mobilePreview ? "返回编辑表单" : "查看实时渲染预览"}
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {/* Left Form */}
              <div
                className={`${
                  mobilePreview ? "hidden" : "block"
                } min-h-0 space-y-3.5 overflow-y-auto p-4 text-xs lg:block`}
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">题型</span>
                    <select
                      value={questionType}
                      onChange={(e) => {
                        const nextType = e.target.value as QuestionType;
                        setQuestionType(nextType);
                        if (nextType === "true_false") {
                          setAnswerText("T");
                        } else if (nextType === "single_choice" && !["A", "B", "C", "D"].includes(answerText)) {
                          setAnswerText("A");
                        }
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    >
                      {QUESTION_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">学科</span>
                    <input
                      list="goodstudy-subject-list"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <datalist id="goodstudy-subject-list">
                      {combinedSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">难度</span>
                    <select
                      value={difficulty}
                      onChange={(e) =>
                        setDifficulty(e.target.value as "easy" | "medium" | "hard")
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="easy">基础</option>
                      <option value="medium">中等</option>
                      <option value="hard">压轴</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">来源 / 卷种</span>
                    <input
                      type="text"
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                      placeholder="如：数一真题 / 408强化"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">年份</span>
                    <input
                      type="number"
                      value={yearInput}
                      onChange={(e) => setYearInput(e.target.value)}
                      placeholder="如：2025"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">标签（逗号隔开）</span>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value)}
                      placeholder="泰勒公式, 极限"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                </div>

                {(initialParentQuestion || editingQuestion?.parentQuestionId) && (
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-violet-700 dark:text-violet-300">
                      衍生关系类型（母题 #{editingQuestion?.parentQuestionId ?? initialParentQuestion?.id}）
                    </span>
                    <select
                      value={derivationType}
                      onChange={(e) => setDerivationType(e.target.value)}
                      className="rounded-lg border border-violet-200 bg-violet-50/40 px-2.5 py-1.5 dark:border-violet-800 dark:bg-violet-950/30"
                    >
                      {DERIVATION_TYPES.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label} — {d.desc}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Stem */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      题干内容（支持 Markdown + LaTeX `$...$`）
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {LATEX_QUICK_SNIPPETS.map((snip) => (
                        <button
                          key={snip.label}
                          type="button"
                          onClick={() => setStemMd((prev) => `${prev}${prev ? " " : ""}${snip.code}`)}
                          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          +{snip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    value={stemMd}
                    onChange={(e) => setStemMd(e.target.value)}
                    placeholder="输入题干内容..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                {/* Options & Answer */}
                {(questionType === "single_choice" || questionType === "multiple_choice") && (
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        选项设置（点击左侧字母设为正确答案）
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setOptions((prev) => [
                            ...prev,
                            { key: String.fromCharCode(65 + prev.length), text: "" },
                          ])
                        }
                        className="rounded border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-50 dark:border-slate-700"
                      >
                        + 添加选项
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {options.map((opt, idx) => {
                        const isAns =
                          questionType === "single_choice"
                            ? answerText.toUpperCase() === opt.key.toUpperCase()
                            : multiAnswer.includes(opt.key.toUpperCase());
                        return (
                          <div key={idx} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const k = opt.key.toUpperCase();
                                if (questionType === "single_choice") {
                                  setAnswerText(k);
                                } else {
                                  setMultiAnswer((prev) =>
                                    prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k],
                                  );
                                }
                              }}
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono font-bold ${
                                isAns
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-slate-300 text-slate-500 dark:border-slate-700"
                              }`}
                              title="点击设为正确答案"
                            >
                              {opt.key}
                            </button>
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) => {
                                const v = e.target.value;
                                setOptions((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, text: v } : item)),
                                );
                              }}
                              placeholder={`选项 ${opt.key} 内容（支持 $...$）`}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                            />
                            {options.length > 2 && (
                              <button
                                type="button"
                                onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {questionType === "true_false" && (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <span className="font-medium text-slate-600 dark:text-slate-300">标准答案：</span>
                    {[
                      { k: "T", label: "正确 (T)" },
                      { k: "F", label: "错误 (F)" },
                    ].map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setAnswerText(opt.k)}
                        className={`rounded-lg border px-3 py-1 font-medium ${
                          answerText.toUpperCase() === opt.k
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {questionType === "fill_blank" && (
                  <label className="flex flex-col gap-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">标准答案</span>
                    <input
                      type="text"
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="填写标准答案（支持数值或 LaTeX 表达式）"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                )}

                {!isObjectiveQuestion(questionType) && (
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        主观题踩点评分清单（Rubric）
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRubric((prev) => [...prev, { step: "", score: 3 }])
                        }
                        className="rounded border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-50 dark:border-slate-700"
                      >
                        + 添加得分点
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {rubric.map((r, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={r.step}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRubric((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, step: val } : it)),
                              );
                            }}
                            placeholder="得分步骤说明"
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                          />
                          <input
                            type="number"
                            value={r.score}
                            onChange={(e) => {
                              const s = Number(e.target.value) || 1;
                              setRubric((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, score: s } : it)),
                              );
                            }}
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center font-mono dark:border-slate-700 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => setRubric((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    参考解析 / 多解法（支持 Markdown + LaTeX）
                  </span>
                  <textarea
                    rows={4}
                    value={solutionsMd}
                    onChange={(e) => setSolutionsMd(e.target.value)}
                    placeholder="填写推导过程、解法一/解法二..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    易错点与反例提示（可选）
                  </span>
                  <textarea
                    rows={2}
                    value={pitfallsMd}
                    onChange={(e) => setPitfallsMd(e.target.value)}
                    placeholder="- 注意边界条件..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>

              {/* Right Live Preview */}
              <div
                className={`${
                  mobilePreview ? "block" : "hidden"
                } min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5 lg:block`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    {subject || "未填科目"}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {getQuestionTypeLabel(questionType)}
                  </span>
                </div>

                <div>
                  <div className="mb-1 text-xs font-semibold text-slate-400">题干实时预览</div>
                  <div className="rounded-lg bg-slate-50/70 p-3 dark:bg-slate-900/40">
                    <MarkdownRenderer content={stemMd || "*（左侧输入题干内容后在此实时渲染公式）*"} />
                  </div>
                </div>

                {(questionType === "single_choice" || questionType === "multiple_choice") && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-400">选项预览</div>
                    {options
                      .filter((o) => o.text.trim())
                      .map((opt) => (
                        <div
                          key={opt.key}
                          className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <span className="font-semibold text-blue-600">{opt.key}.</span>
                          <div className="[&_.markdown-body_p]:my-0">
                            <MarkdownRenderer content={opt.text} />
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {solutionsMd.trim() && (
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-400">解析预览</div>
                    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                      <MarkdownRenderer content={solutionsMd} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Raw Markdown Editor */}
        {activeTab === "markdown" && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/40">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRawMd(QUESTION_MD_TEMPLATES.choice)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                >
                  套用客观题模板
                </button>
                <button
                  type="button"
                  onClick={() => setRawMd(QUESTION_MD_TEMPLATES.proof)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                >
                  套用证明/大题模板
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobilePreview((v) => !v)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 lg:hidden dark:border-slate-700 dark:bg-slate-900"
              >
                {mobilePreview ? "看源码" : "看预览"}
              </button>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <textarea
                value={rawMd}
                onChange={(e) => setRawMd(e.target.value)}
                spellCheck={false}
                className={`${
                  mobilePreview ? "hidden" : "block"
                } min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-xs leading-relaxed outline-none lg:block`}
              />

              <div
                className={`${
                  mobilePreview ? "block" : "hidden"
                } min-h-0 overflow-y-auto p-4 sm:p-5 lg:block`}
              >
                {markdownPreview ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {markdownPreview.subject}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {getQuestionTypeLabel(markdownPreview.questionType)}
                      </span>
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-semibold text-slate-400">题干预览</div>
                      <MarkdownRenderer content={markdownPreview.stemMd} />
                    </div>
                    {markdownPreview.optionsJson && markdownPreview.optionsJson.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-400">选项预览</div>
                        {markdownPreview.optionsJson.map((opt) => (
                          <div
                            key={opt.key}
                            className="flex items-start gap-2 rounded border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                          >
                            <span className="font-semibold">{opt.key}.</span>
                            <div className="[&_.markdown-body_p]:my-0">
                              <MarkdownRenderer content={opt.text} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {markdownPreview.solutionsMd && (
                      <div>
                        <div className="mb-1 text-xs font-semibold text-slate-400">参考解法预览</div>
                        <MarkdownRenderer content={markdownPreview.solutionsMd} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-amber-600">Frontmatter YAML 格式暂未闭合或有误</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Bulk Text / Multi-Question Splitter */}
        {activeTab === "bulk_parse" && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/40">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    海量文本 / 多题一次性拆解入库
                  </div>
                  <p className="text-[11px] text-slate-500">
                    直接粘贴成套试卷文本、ChatGPT/DeepSeek 对话里的多道题、JSON/JSONL 数组，或用 <code className="font-mono">===</code> 分隔的多段 Markdown。
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>读取本地 .txt/.md/.json</span>
                  <input
                    type="file"
                    accept=".txt,.md,.markdown,.json,.jsonl"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReadLocalFile(f);
                    }}
                  />
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-slate-500">默认归属学科</span>
                  <input
                    list="goodstudy-subject-list"
                    value={bulkSubject}
                    onChange={(e) => setBulkSubject(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-slate-500">默认来源标签</span>
                  <input
                    type="text"
                    value={bulkSource}
                    onChange={(e) => setBulkSource(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={bulkUseAi}
                      onChange={(e) => setBulkUseAi(e.target.checked)}
                    />
                    <span>启用 AI 分片智能拆题清洗（非 JSON/非标准 MD 必选）</span>
                  </label>
                </div>
              </div>
            </div>

            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`直接粘贴大段题目文本（支持几十道题自动分段提取）...\n\n示例：\n1. 设函数 f(x) 在 x=0 处可导...\nA. ... B. ...\n答案：B\n\n2. 计算定积分...`}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                当前文本长度：{bulkText.length} 字符（超长文本将自动切片处理）
              </span>
              <button
                type="button"
                disabled={parseBulk.isPending || !bulkText.trim()}
                onClick={handleBulkParse}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {parseBulk.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{parseBulk.isPending ? "正在拆分清洗..." : "拆解并预览题目"}</span>
              </button>
            </div>

            {batchSuccessMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{batchSuccessMsg}</span>
              </div>
            )}

            <QuestionDraftsStaging
              drafts={bulkDrafts}
              onChange={setBulkDrafts}
              defaultSubject={bulkSubject}
              defaultSource={bulkSource}
              onCommitted={(res) => {
                setBulkDrafts((prev) => prev.filter((d) => !d.selected));
                setBatchSuccessMsg(`已入库 ${res.createdCount} 题，跳过重复 ${res.skippedCount} 题`);
                if (res.createdIds[0]) onCreated(res.createdIds[0]);
              }}
            />
          </div>
        )}

        {/* Tab 4: AI Topic Batch Question Factory */}
        {activeTab === "ai_factory" && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            <div className="grid gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 text-xs dark:border-blue-900 dark:bg-blue-950/20 sm:grid-cols-4">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">学科</span>
                <input
                  list="goodstudy-subject-list"
                  value={factorySubject}
                  onChange={(e) => setFactorySubject(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">生成数量（分批稳定生成）</span>
                <select
                  value={factoryCount}
                  onChange={(e) => setFactoryCount(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {[3, 5, 8, 10, 12, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      一次生成 {n} 道题
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">难度配比</span>
                <select
                  value={factoryDiff}
                  onChange={(e) =>
                    setFactoryDiff(e.target.value as "easy" | "medium" | "hard" | "mixed")
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="mixed">阶梯混合（推荐）</option>
                  <option value="easy">基础概念</option>
                  <option value="medium">中等强化</option>
                  <option value="hard">压轴冲刺</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">题集来源标识</span>
                <input
                  type="text"
                  value={factorySource}
                  onChange={(e) => setFactorySource(e.target.value)}
                  placeholder="如：中值定理专题突击"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <div className="sm:col-span-4">
                <div className="mb-1.5 font-medium text-slate-600 dark:text-slate-300">
                  题型组合（多选）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUESTION_TYPES.map((t) => {
                    const active = factoryTypes.includes(t.value);
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() =>
                          setFactoryTypes((prev) =>
                            prev.includes(t.value)
                              ? prev.filter((x) => x !== t.value)
                              : [...prev, t.value],
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    考纲主题 / 考点清单 / 样题参考
                  </span>
                  <textarea
                    rows={4}
                    value={factoryTopic}
                    onChange={(e) => setFactoryTopic(e.target.value)}
                    placeholder="例如：围绕【泰勒公式求未定式极限、洛必达失效陷阱、佩亚诺余项阶数匹配】，覆盖 e^x-1、sinx-x、ln(1+x) 等常见组合，重点考察分母高阶无穷小抵消问题。"
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-4">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={factoryUseReasoner}
                      onChange={(e) => setFactoryUseReasoner(e.target.checked)}
                    />
                    <span>R1 深度推理出题</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={factoryVerify}
                      onChange={(e) => setFactoryVerify(e.target.checked)}
                    />
                    <span>R1 逐题验算复核</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={generateBulk.isPending || !factoryTopic.trim()}
                  onClick={handleFactoryGenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {generateBulk.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {generateBulk.isPending
                      ? `正在批量命制 ${factoryCount} 题...`
                      : `一键生成 ${factoryCount} 道题`}
                  </span>
                </button>
              </div>
            </div>

            {batchSuccessMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{batchSuccessMsg}</span>
              </div>
            )}

            <QuestionDraftsStaging
              drafts={factoryDrafts}
              onChange={setFactoryDrafts}
              defaultSubject={factorySubject}
              defaultSource={factorySource || `AI 批量命题 · ${factorySubject}`}
              onCommitted={(res) => {
                setFactoryDrafts((prev) => prev.filter((d) => !d.selected));
                setBatchSuccessMsg(`已入库 ${res.createdCount} 题，跳过重复 ${res.skippedCount} 题`);
                if (res.createdIds[0]) onCreated(res.createdIds[0]);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
