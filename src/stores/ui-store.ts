import { create } from "zustand";
import { persist } from "zustand/middleware";

type UiState = {
  sidebarOpen: boolean;
  aiDrawerOpen: boolean;
  targetSchool: string;
  targetExamDate: string;
  toggleSidebar: () => void;
  toggleAiDrawer: () => void;
  setExamTarget: (targetSchool: string, targetExamDate: string) => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      aiDrawerOpen: false,
      targetSchool: "清华大学 / 北京大学",
      targetExamDate: "2026-12-20",
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      toggleAiDrawer: () => set((state) => ({ aiDrawerOpen: !state.aiDrawerOpen })),
      setExamTarget: (targetSchool, targetExamDate) =>
        set({ targetSchool, targetExamDate }),
    }),
    {
      name: "goodstudy-ui-prefs",
      partialize: (state) => ({
        targetSchool: state.targetSchool,
        targetExamDate: state.targetExamDate,
      }),
    },
  ),
);
