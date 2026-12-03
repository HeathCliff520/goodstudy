export type AiActionType =
  | "chat"
  | "hint"
  | "check_steps"
  | "multi_solution"
  | "summarize_note"
  | "generate_mermaid"
  | "generate_question"
  | "editor_continue"
  | "editor_rewrite";

export interface AiContextPayload {
  kind: "question" | "article" | "editor" | "general";
  title?: string;
  subject?: string;
  questionType?: string;
  stemMd?: string;
  solutionsMd?: string;
  userDraft?: string;
  articleContent?: string;
  selectedText?: string;
  cursorBeforeText?: string;
  cursorHeadingLevel?: number;
  headingOutline?: string[];
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export function getAiConfig() {
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  const baseUrl = (process.env.AI_BASE_URL?.trim() || "https://api.deepseek.com/v1").replace(
    /\/+$/,
    "",
  );
  const model = process.env.AI_MODEL?.trim() || "deepseek-chat";
  return { apiKey, baseUrl, model };
}

export function buildSystemPrompt(action: AiActionType, context?: AiContextPayload): string {
  const baseRole = [
    "你是 GoodStudy 的理工科考研（面向冲击清北研究生的高水准数学、408 计算机及理工专业课）AI 助教。",
    "回答必须逻辑严谨、符号规范。所有数学公式请统一使用 `$...$`（行内）与 `$$...$$`（独立公式块），流程图使用 ```mermaid 代码块，代码使用明确语言标记的代码块。",
    "如果遇到不确定的数值结论或条件缺失，明确指出前提假设，绝不编造错误推导。",
  ].join("\n");

  const actionInstruction: Record<AiActionType, string> = {
    chat: "结合提供的题目或笔记上下文，解答用户的理工科追问。",
    hint: [
      "当前任务：【苏格拉底式卡点提示】。",
      "严格要求：不要直接给出完整解题过程或最终答案！只指出切入角度、需要联想的核心定理/构造思路或第一步变形提示，保留用户的独立推导空间。",
    ].join("\n"),
    check_steps: [
      "当前任务：【分步推导纠错】。",
      "请逐行核查用户的草稿思路或推导步骤：1) 肯定正确的方向；2) 精确指出哪一步存在逻辑跳跃、隐含条件遗漏（如连续性、可导性、正定性、分母非零、边界越界）或计算失误；3) 给出下一步修正建议。",
    ].join("\n"),
    multi_solution: [
      "当前任务：【一题多解与清北压轴拓展】。",
      "请提供至少两种不同切入点的解法（例如通法 vs 巧解/几何直观，或暴力 vs 最优复杂度算法），并补充 1-2 个考研高频变式考法或反例陷阱。",
    ].join("\n"),
    summarize_note: [
      "当前任务：【笔记提炼与考点梳理】。",
      "请提炼当前笔记的核心定理/结论清单、适用条件与常见坑点，并推荐 3-5 个精准考点标签。",
    ].join("\n"),
    generate_mermaid: [
      "当前任务：【生成 Mermaid 知识图谱 / 解题决策树】。",
      "请基于当前笔记或题目，输出一个清晰可渲染的 ```mermaid flowchart TD``` 代码块，节点文本用双引号包裹（如 `A[\"判断极限类型\"]`），避免语法错误。",
    ].join("\n"),
    generate_question: [
      "当前任务：【生成标准题库 Markdown（供人工数学核验后入库）】。",
      "请基于给定笔记内容，命制一道高质量的理工科考研强化/压轴题，并严格只输出一个完整的可直接入库的 Markdown 代码块（包含 YAML Frontmatter、`<!-- solution: 解法一 -->` 与 `<!-- pitfalls -->`），Frontmatter 须包含 `type`（single_choice/multiple_choice/fill_blank/calculation/proof/algorithm）、`subject`、`source`、`difficulty`、`tags`，若是客观题须包含 `options` 与 `answer`，若是主观大题须包含 `rubric` 评分步骤。",
    ].join("\n"),
    editor_continue: [
      "当前任务：【编辑器光标处直接续写 / 插入内容】。",
      "严格要求：你输出的内容将被直接插入用户的 Markdown 文档光标处。请直接输出干净的 Markdown 正文（数学公式用 `$...$` / `$$...$$`，无序列表统一用 `- `，流程图用 ```mermaid 代码块），不要输出寒暄、开场白、结尾总结，也不要重复光标前的原文，不要把整段回答包在 ```markdown 代码块里。",
      "层级约束：正文主标题（如有）不要重复文档 title；若处于某级标题之下，请顺延下一级标题，超过 6 级（######）的深层推导请用 `**小标题**` 或列表表达，禁止出现 7 个以上 `#`。",
    ].join("\n"),
    editor_rewrite: [
      "当前任务：【编辑器选中内容改写 / 补全 / 转 LaTeX】。",
      "严格要求：你输出的内容将直接替换用户选中的文本。请直接输出改写或补全后的规范 Markdown（公式用 `$...$` / `$$...$$`），不要输出额外解释或开场白，也不要用 ```markdown 包裹整体。",
    ].join("\n"),
  };

  const contextLines: string[] = [];
  if (context) {
    if (context.subject) contextLines.push(`学科：${context.subject}`);
    if (context.title) contextLines.push(`标题：${context.title}`);
    if (context.questionType) contextLines.push(`题型：${context.questionType}`);
    if (context.stemMd) contextLines.push(`题干：\n${context.stemMd}`);
    if (context.userDraft) contextLines.push(`用户当前草稿/思路：\n${context.userDraft}`);
    if (context.solutionsMd && action !== "hint") {
      contextLines.push(`已有参考解析（供对照）：\n${context.solutionsMd}`);
    }
    if (context.articleContent) {
      contextLines.push(`笔记正文（截取）：\n${context.articleContent.slice(0, 6000)}`);
    }
    if (context.headingOutline && context.headingOutline.length > 0) {
      contextLines.push(`文档现有标题大纲：\n${context.headingOutline.join("\n")}`);
    }
    if (typeof context.cursorHeadingLevel === "number") {
      const remain = Math.max(0, 6 - context.cursorHeadingLevel);
      const nextHint =
        context.cursorHeadingLevel < 6
          ? `子标题请从 ${"#".repeat(context.cursorHeadingLevel + 1)} 开始（剩余可用标题层级 ${remain} 级），更深层请改用加粗小标题`
          : "当前已达 6 级标题上限，任何更深层小节必须使用 `**加粗小标题**` 或列表";
      contextLines.push(
        `光标所处标题层级：第 ${context.cursorHeadingLevel} 级（${nextHint}）`,
      );
    }
    if (context.cursorBeforeText) {
      contextLines.push(`光标前文（紧邻插入位置）：\n${context.cursorBeforeText.slice(-1500)}`);
    }
    if (context.selectedText) {
      contextLines.push(`用户当前选中文本：\n${context.selectedText}`);
    }
  }

  return [
    baseRole,
    "",
    actionInstruction[action],
    contextLines.length > 0 ? `\n--- 上下文信息 ---\n${contextLines.join("\n\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Calls an OpenAI/DeepSeek-compatible chat completions endpoint with SSE streaming
 * and emits clean UTF-8 text chunks (supporting both reasoning_content and content).
 */
export async function streamAiChat(params: {
  action: AiActionType;
  messages: AiChatMessage[];
  context?: AiContextPayload;
  modelOverride?: string;
  signal?: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const { apiKey, baseUrl, model: defaultModel } = getAiConfig();
  if (!apiKey) {
    throw new Error("服务端未配置 AI_API_KEY，请在 .env 中设置后重启服务。");
  }

  const chosenModel = params.modelOverride?.trim() || defaultModel;
  const systemPrompt = buildSystemPrompt(params.action, params.context);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: params.signal,
    body: JSON.stringify({
      model: chosenModel,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        ...params.messages,
      ],
    }),
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    throw new Error(`AI 服务请求失败 (${response.status}): ${errText || response.statusText}`);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const upstreamReader = response.body.getReader();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      let emittedReasoningHeader = false;
      let emittedAnswerHeader = false;

      try {
        while (true) {
          const { value, done } = await upstreamReader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === "[DONE]") continue;

            try {
              const json = JSON.parse(dataStr) as {
                choices?: Array<{
                  delta?: {
                    content?: string | null;
                    reasoning_content?: string | null;
                  };
                }>;
              };
              const delta = json.choices?.[0]?.delta;
              if (!delta) continue;

              if (delta.reasoning_content) {
                if (!emittedReasoningHeader) {
                  controller.enqueue(encoder.encode("> **深度推理过程**\n> "));
                  emittedReasoningHeader = true;
                }
                const formatted = delta.reasoning_content.replace(/\n/g, "\n> ");
                controller.enqueue(encoder.encode(formatted));
              }

              if (delta.content) {
                if (emittedReasoningHeader && !emittedAnswerHeader) {
                  controller.enqueue(encoder.encode("\n\n---\n\n"));
                  emittedAnswerHeader = true;
                }
                controller.enqueue(encoder.encode(delta.content));
              }
            } catch {
              // Ignore partial or keepalive SSE comments
            }
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        upstreamReader.releaseLock();
      }
    },
    cancel() {
      upstreamReader.cancel().catch(() => {});
    },
  });
}
