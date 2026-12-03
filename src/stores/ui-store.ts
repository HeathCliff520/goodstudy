import { create } from "zustand";

type UiState = {
  sidebarOpen: boolean;
  aiDrawerOpen: boolean;
  toggleSidebar: () => void;
  toggleAiDrawer: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: true,
  aiDrawerOpen: false,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  toggleAiDrawer: () => set((state) => ({ aiDrawerOpen: !state.aiDrawerOpen })),
}));
