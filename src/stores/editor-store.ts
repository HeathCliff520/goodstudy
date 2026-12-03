import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STEM_TEMPLATES } from "@/components/editor/latex-snippets";

export type EditorViewMode = "split" | "edit" | "preview";

interface EditorState {
  rawContent: string;
  viewMode: EditorViewMode;
  showMetadataPanel: boolean;
  lastSavedAt: number | null;
  setRawContent: (content: string) => void;
  setViewMode: (mode: EditorViewMode) => void;
  toggleMetadataPanel: () => void;
  loadTemplate: (content: string) => void;
  markSaved: () => void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      rawContent: STEM_TEMPLATES[0].content,
      viewMode: "split",
      showMetadataPanel: true,
      lastSavedAt: null,
      setRawContent: (rawContent) => set({ rawContent }),
      setViewMode: (viewMode) => set({ viewMode }),
      toggleMetadataPanel: () =>
        set((state) => ({ showMetadataPanel: !state.showMetadataPanel })),
      loadTemplate: (content) => set({ rawContent: content }),
      markSaved: () => set({ lastSavedAt: Date.now() }),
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
