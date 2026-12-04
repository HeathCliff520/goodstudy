"use client";

import {
  Bot,
  Check,
  Copy,
  CornerDownLeft,
  FilePlus2,
  GitBranch,
  Lightbulb,
  Loader2,
  PenLine,
  Send,
  Sparkles,
  Square,
  Stethoscope,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown/markdown-renderer";
import { QuestionCreatorModal } from "@/components/questions/question-creator-modal";
import type { AiActionType } from "@/lib/ai";
import { type DeepSeekModelChoice, useAiStore } from "@/stores/ai-store";
import { useEditorStore } from "@/stores/editor-store";

function extractMarkdownCandidate(text: string): string | null {
  const fenced = /```(?:markdown|md)?\s*\n(---[\s\S]*?)```/i.exec(text);
  if (fenced) return fenced[1].trim();
  const rawIdx = text.indexOf("---\n");
  if (rawIdx !== -1) {
    return text.slice(rawIdx).trim();
  }
  return null;
}

/**
 * Strips DeepSeek-R1 reasoning trace prefix before inserting into a document.
 */
function extractFinalInsertText(text: string): string {
  const separator = "\n\n---\n\n";
  if (text.startsWith("> **深度推理过程**") && text.includes(separator)) {
    const idx = text.indexOf(separator);
    return text.slice(idx + separator.length).trim();
  }
  return text.trim();
}

export function AiCopilotDrawer() {
  const {
    open,
    model,
    context,
    messages,
    pendingTrigger,
    verifiedQuestionDraft,
    closeDrawer,
    setModel,
    consumePendingTrigger,
    addMessage,
    updateLastAssistantMessage,
    clearMessages,
    openQuestionVerifier,
    closeQuestionVerifier,
  } = useAiStore();

  const {
    selection,
    lastAiUndoSnapshot,
    insertAtSelection,
    undoLastAiInsert,
  } = useEditorStore();

  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoInsertedTip, setAutoInsertedTip] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function sendPrompt(
    action: AiActionType,
    promptText: string,
    autoInsert = false,
  ) {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    setErrorMsg(null);
    setAutoInsertedTip(false);
    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now() + 1}`;

    const historyPayload = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user" as const, content: trimmed },
    ];

    addMessage({ id: userMsgId, role: "user", content: trimmed, action });
    addMessage({ id: assistantMsgId, role: "assistant", content: "", action });
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action,
          messages: historyPayload,
          context,
          modelOverride: model,
        }),
      });

      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `AI 请求失败 (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        updateLastAssistantMessage(accumulated);
      }

      if (autoInsert && !controller.signal.aborted) {
        const finalInsert = extractFinalInsertText(accumulated);
        if (finalInsert) {
          insertAtSelection(
            finalInsert,
            context.kind === "editor" ? "replace_selection" : "append",
          );
          setAutoInsertedTip(true);
        }
      }
    } catch (error) {
      if ((error as { name?: string }).name === "AbortError") {
        // User stopped streaming cleanly
      } else {
        const msg = error instanceof Error ? error.message : "AI 对话出现异常";
        setErrorMsg(msg);
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  useEffect(() => {
    if (open && pendingTrigger && !streaming) {
      const { action, prompt, autoInsert } = pendingTrigger;
      consumePendingTrigger();
      void sendPrompt(action, prompt, Boolean(autoInsert));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingTrigger]);

  function handleStop() {
    abortRef.current?.abort();
  }

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard error
    }
  }

  function handleInsertToEditor(
    id: string,
    text: string,
    mode: "replace_selection" | "append",
  ) {
    const clean = extractFinalInsertText(text);
    insertAtSelection(clean, mode);
    setInsertedId(`${id}-${mode}`);
    setTimeout(() => setInsertedId(null), 1800);
  }

  const quickChips: Array<{
    label: string;
    action: AiActionType;
    prompt: string;
    icon: typeof Lightbulb;
    autoInsert?: boolean;
  }> =
    context.kind === "question"
      ? [
          {
            label: "卡点提示 (Hint)",
            action: "hint",
            prompt: "我做这道题暂时卡住了，请给我第一步切入提示，不要直接给答案。",
            icon: Lightbulb,
          },
          {
            label: "检查我的草稿",
            action: "check_steps",
            prompt: context.userDraft?.trim()
              ? "请帮我逐行检查上方我的草稿推导是否有逻辑漏洞、边界遗漏或计算失误。"
              : "请指出做这类题最容易漏掉的隐含条件与关键步骤检查点。",
            icon: Stethoscope,
          },
          {
            label: "一题多解与拓展",
            action: "multi_solution",
            prompt: "请提供本题的多种不同解法，并补充清北考研常见的变式考法。",
            icon: GitBranch,
          },
        ]
      : context.kind === "editor"
        ? [
            {
              label: "续写并插入光标",
              action: "editor_continue",
              prompt: "请紧接光标前文继续推导或补充接下来的核心内容。",
              icon: PenLine,
              autoInsert: true,
            },
            {
              label: selection.selectedText ? "润色并替换选中" : "补充严谨推导",
              action: selection.selectedText ? "editor_rewrite" : "editor_continue",
              prompt: selection.selectedText
                ? "请润色并完善选中文本的公式与逻辑表达。"
                : "请补充关键推导步骤与易错提示。",
              icon: Sparkles,
              autoInsert: true,
            },
            {
              label: "生成 Mermaid 并插入",
              action: "generate_mermaid",
              prompt: "请基于当前内容生成一个清晰的 Mermaid 流程图代码块。",
              icon: GitBranch,
              autoInsert: true,
            },
            {
              label: "AI 智能出题",
              action: "generate_question",
              prompt: "请基于当前笔记内容，命制一道高质量的强化/压轴练习题（输出标准题库 Markdown）。",
              icon: FilePlus2,
            },
          ]
        : [
            {
              label: "提炼考点摘要",
              action: "summarize_note",
              prompt: "请帮我提炼当前笔记的核心定理、适用条件、坑点与推荐标签。",
              icon: Sparkles,
            },
            {
              label: "生成 Mermaid 图谱",
              action: "generate_mermaid",
              prompt: "请将当前内容整理成一个清晰易懂的 Mermaid 知识流程图。",
              icon: GitBranch,
            },
            {
              label: "AI 智能出题",
              action: "generate_question",
              prompt: "请基于当前笔记内容，命制一道高质量的强化/压轴练习题（输出标准题库 Markdown）。",
              icon: FilePlus2,
            },
          ];

  const hasSelection = Boolean(selection.selectedText.trim());

  return (
    <>
      {open && (
        <>
          <div
            onClick={closeDrawer}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:bg-slate-950/20"
          />
          <div className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:max-w-lg lg:max-w-xl">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800 sm:flex-nowrap sm:px-4 sm:py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Bot className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">GoodStudy AI 助教</h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {context.title
                      ? `上下文：${context.title}`
                      : context.kind === "question"
                        ? `题目上下文（${context.subject || "理工科"}）`
                        : "通用理工科答疑模式"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value as DeepSeekModelChoice)}
                  className="max-w-[138px] truncate rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none dark:border-slate-700 dark:bg-slate-900 sm:max-w-none"
                >
                  <option value="deepseek-chat">DeepSeek-V3 (快答)</option>
                  <option value="deepseek-reasoner">DeepSeek-R1 (深度推导)</option>
                </select>

                <button
                  type="button"
                  title="清空对话"
                  onClick={clearMessages}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  aria-label="关闭 AI 助教"
                  onClick={closeDrawer}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quick Chips */}
            <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40 sm:flex-wrap sm:px-4 sm:py-2.5">
              {quickChips.map((chip) => {
                const Icon = chip.icon;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={streaming}
                    onClick={() => void sendPrompt(chip.action, chip.prompt, chip.autoInsert)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-400 hover:text-blue-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <Icon className="h-3 w-3" />
                    <span>{chip.label}</span>
                  </button>
                );
              })}
            </div>

          {autoInsertedTip && (
            <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
              <span>已自动插入到编辑器光标位置</span>
              {lastAiUndoSnapshot !== null && (
                <button
                  type="button"
                  onClick={() => {
                    undoLastAiInsert();
                    setAutoInsertedTip(false);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                >
                  <Undo2 className="h-3 w-3" />
                  <span>撤回本次插入</span>
                </button>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs leading-relaxed text-slate-500 dark:border-slate-800">
                点击上方快捷指令，或直接输入你的数学推导疑问、408 算法问题、错题卡点。
                <br />
                在编辑器中按 <strong>Ctrl+K</strong> 可直接呼出 AI 并将结果插入光标处。
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                const questionCandidate =
                  !isUser && msg.content ? extractMarkdownCandidate(msg.content) : null;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-full rounded-xl px-4 py-3 text-sm ${
                        isUser
                          ? "bg-blue-600 text-white"
                          : "w-full border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40"
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap text-xs leading-relaxed">
                          {msg.content}
                        </p>
                      ) : msg.content ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>正在思考推导...</span>
                        </div>
                      )}
                    </div>

                    {!isUser && msg.content && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === msg.id ? "已复制" : "复制"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleInsertToEditor(msg.id, msg.content, "replace_selection")
                          }
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                        >
                          <CornerDownLeft className="h-3 w-3" />
                          <span>
                            {insertedId === `${msg.id}-replace_selection`
                              ? "已插入文档"
                              : hasSelection
                                ? "替换选中文本"
                                : "插入光标处"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleInsertToEditor(msg.id, msg.content, "append")
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400"
                        >
                          <FilePlus2 className="h-3 w-3" />
                          <span>
                            {insertedId === `${msg.id}-append` ? "已追加到文末" : "追加文末"}
                          </span>
                        </button>

                        {questionCandidate && (
                          <button
                            type="button"
                            onClick={() => openQuestionVerifier(questionCandidate)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>导入题库校对台</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={scrollEndRef} />
          </div>

          {errorMsg && (
            <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const text = input.trim();
              if (!text) return;
              setInput("");
              void sendPrompt("chat", text);
            }}
            className="flex items-end gap-2 border-t border-slate-200 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800"
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const text = input.trim();
                  if (text && !streaming) {
                    setInput("");
                    void sendPrompt("chat", text);
                  }
                }
              }}
              placeholder="输入追问（Enter 发送，Shift+Enter 换行）..."
              className="flex-1 resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 sm:text-xs"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-700 sm:h-9"
              >
                <Square className="h-3.5 w-3.5" />
                <span>停止</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:h-9"
              >
                <Send className="h-3.5 w-3.5" />
                <span>发送</span>
              </button>
            )}
          </form>
        </div>
        </>
      )}

      {verifiedQuestionDraft !== null && (
        <QuestionCreatorModal
          open={true}
          initialRawMd={verifiedQuestionDraft}
          onClose={closeQuestionVerifier}
          onCreated={() => closeQuestionVerifier()}
        />
      )}
    </>
  );
}
