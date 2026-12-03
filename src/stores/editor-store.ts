import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STEM_TEMPLATES } from "@/components/editor/latex-snippets";

export type EditorViewMode = "split" | "edit" | "preview";

export interface EditorSelection {
  start: number;
  end: number;
  selectedText: string;
}

interface EditorState {
  rawContent: string;
  viewMode: EditorViewMode;
  showMetadataPanel: boolean;
  lastSavedAt: number | null;
  selection: EditorSelection;
  lastAiUndoSnapshot: string | null;
  setRawContent: (content: string) => void;
  setViewMode: (mode: EditorViewMode) => void;
  toggleMetadataPanel: () => void;
  loadTemplate: (content: string) => void;
  markSaved: () => void;
  setSelection: (selection: EditorSelection) => void;
  insertAtSelection: (
    text: string,
    mode?: "replace_selection" | "append",
  ) => number;
  undoLastAiInsert: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set, get) => ({
      rawContent: STEM_TEMPLATES[0].content,
      viewMode: "split",
      showMetadataPanel: true,
      lastSavedAt: null,
      selection: { start: 0, end: 0, selectedText: "" },
      lastAiUndoSnapshot: null,
      setRawContent: (rawContent) => set({ rawContent }),
      setViewMode: (viewMode) => set({ viewMode }),
      toggleMetadataPanel: () =>
        set((state) => ({ showMetadataPanel: !state.showMetadataPanel })),
      loadTemplate: (content) =>
        set({ rawContent: content, lastAiUndoSnapshot: null }),
      markSaved: () => set({ lastSavedAt: Date.now() }),
      setSelection: (selection) => set({ selection }),
      insertAtSelection: (text, mode = "replace_selection") => {
        const { rawContent, selection } = get();
        const cleanText = text.trim();
        if (!cleanText) return selection.end;

        if (mode === "append") {
          const next = `${rawContent.trimEnd()}\n\n${cleanText}\n`;
          set({
            lastAiUndoSnapshot: rawContent,
            rawContent: next,
            selection: { start: next.length, end: next.length, selectedText: "" },
          });
          return next.length;
        }

        const start = Math.max(0, Math.min(selection.start, rawContent.length));
        const end = Math.max(start, Math.min(selection.end, rawContent.length));
        const before = rawContent.slice(0, start);
        const after = rawContent.slice(end);

        // Add tidy spacing if inserting at cursor inside non-empty text
        const needsLeadingNewline =
          start === end && before.length > 0 && !before.endsWith("\n") && cleanText.includes("\n");
        const prefix = needsLeadingNewline ? "\n" : "";
        const inserted = `${prefix}${cleanText}`;
        const next = `${before}${inserted}${after}`;
        const nextPos = start + inserted.length;

        set({
          lastAiUndoSnapshot: rawContent,
          rawContent: next,
          selection: { start: nextPos, end: nextPos, selectedText: "" },
        });
        return nextPos;
      },
      undoLastAiInsert: () => {
        const { lastAiUndoSnapshot } = get();
        if (lastAiUndoSnapshot === null) return;
        set({
          rawContent: lastAiUndoSnapshot,
          lastAiUndoSnapshot: null,
        });
      },
    }),
    {
      name: "goodstudy-editor-draft",
      partialize: (state) => ({
        rawContent: state.rawContent,
        viewMode: state.viewMode,
        showMetadataPanel: state.showMetadataPanel,
      }),
    },
  ),
);
