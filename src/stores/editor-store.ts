import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STEM_TEMPLATES } from "@/components/editor/latex-snippets";
import { parseMarkdownDocument } from "@/lib/markdown";
import {
  getHeadingContextAtCursor,
  normalizeFullMarkdownDocument,
  normalizeMarkdownBody,
} from "@/lib/markdown-normalizer";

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
  formatDocument: () => boolean;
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
        const trimmedRaw = text.trim();
        if (!trimmedRaw) return selection.end;

        const parsedFull = parseMarkdownDocument(rawContent);

        if (mode === "append") {
          const { currentHeadingLevel } = getHeadingContextAtCursor(
            parsedFull.body,
            parsedFull.body,
          );
          const alignedText = normalizeMarkdownBody(trimmedRaw, {
            anchorLevel: currentHeadingLevel,
          });
          const next = `${rawContent.trimEnd()}\n\n${alignedText}\n`;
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

        // Compute active heading depth before cursor so inserted headings nest safely (with H6+ overflow degradation)
        const parsedBefore = parseMarkdownDocument(before);
        const { currentHeadingLevel } = getHeadingContextAtCursor(
          parsedFull.body,
          parsedBefore.body,
        );
        const alignedText = normalizeMarkdownBody(trimmedRaw, {
          anchorLevel: currentHeadingLevel,
        });

        const needsLeadingNewline =
          start === end && before.length > 0 && !before.endsWith("\n") && alignedText.includes("\n");
        const prefix = needsLeadingNewline ? "\n" : "";
        const inserted = `${prefix}${alignedText}`;
        const next = `${before}${inserted}${after}`;
        const nextPos = start + inserted.length;

        set({
          lastAiUndoSnapshot: rawContent,
          rawContent: next,
          selection: { start: nextPos, end: nextPos, selectedText: "" },
        });
        return nextPos;
      },
      formatDocument: () => {
        const { rawContent } = get();
        const { rawMd, changed } = normalizeFullMarkdownDocument(rawContent);
        if (!changed) return false;
        set({
          lastAiUndoSnapshot: rawContent,
          rawContent: rawMd,
        });
        return true;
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
