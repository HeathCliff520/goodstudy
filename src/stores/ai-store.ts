import { create } from "zustand";
import type { AiActionType, AiChatMessage, AiContextPayload } from "@/lib/ai";

export type DeepSeekModelChoice = "deepseek-chat" | "deepseek-reasoner";

export interface UiChatMessage extends AiChatMessage {
  id: string;
  action?: AiActionType;
}

interface PendingTrigger {
  action: AiActionType;
  prompt: string;
  autoInsert?: boolean;
}

interface AiState {
  open: boolean;
  model: DeepSeekModelChoice;
  context: AiContextPayload;
  messages: UiChatMessage[];
  pendingTrigger: PendingTrigger | null;
  verifiedQuestionDraft: string | null;
  openDrawer: (context?: AiContextPayload) => void;
  closeDrawer: () => void;
  setContext: (context: AiContextPayload) => void;
  setModel: (model: DeepSeekModelChoice) => void;
  triggerAction: (
    context: AiContextPayload,
    action: AiActionType,
    prompt: string,
    options?: { autoInsert?: boolean },
  ) => void;
  consumePendingTrigger: () => void;
  addMessage: (msg: UiChatMessage) => void;
  updateLastAssistantMessage: (content: string) => void;
  clearMessages: () => void;
  openQuestionVerifier: (rawMd: string) => void;
  closeQuestionVerifier: () => void;
}

export const useAiStore = create<AiState>((set) => ({
  open: false,
  model: "deepseek-chat",
  context: { kind: "general" },
  messages: [],
  pendingTrigger: null,
  verifiedQuestionDraft: null,
  openDrawer: (context) =>
    set((state) => ({
      open: true,
      context: context ?? state.context,
    })),
  closeDrawer: () => set({ open: false }),
  setContext: (context) => set({ context }),
  setModel: (model) => set({ model }),
  triggerAction: (context, action, prompt, options) =>
    set({
      open: true,
      context,
      pendingTrigger: {
        action,
        prompt,
        autoInsert: options?.autoInsert,
      },
    }),
  consumePendingTrigger: () => set({ pendingTrigger: null }),
  addMessage: (msg) =>
    set((state) => ({
      messages: [...state.messages, msg],
    })),
  updateLastAssistantMessage: (content) =>
    set((state) => {
      if (state.messages.length === 0) return state;
      const next = [...state.messages];
      const last = next[next.length - 1];
      if (last.role === "assistant") {
        next[next.length - 1] = { ...last, content };
      }
      return { messages: next };
    }),
  clearMessages: () => set({ messages: [] }),
  openQuestionVerifier: (rawMd) => set({ verifiedQuestionDraft: rawMd }),
  closeQuestionVerifier: () => set({ verifiedQuestionDraft: null }),
}));
