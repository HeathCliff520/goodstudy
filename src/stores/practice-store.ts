import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { QuestionSummaryItem } from "@/hooks/use-questions";

export interface MockOutcomeItem {
  isObjective: boolean;
  answered: boolean;
  isCorrect: boolean | null;
  selfScore?: number | null;
  expectedAnswer?: unknown;
}

export interface MockExamSummary {
  totalCount: number;
  objectiveCount: number;
  answeredObjectiveCount: number;
  correctCount: number;
  wrongCount: number;
  subjectiveCount: number;
  durationUsedSeconds: number;
}

export interface MockHistoryEntry {
  id: string;
  title: string;
  finishedAt: string;
  totalCount: number;
  objectiveCount: number;
  correctCount: number;
  subjectiveCount: number;
  durationUsedSeconds: number;
  subjectSummary: string;
}

interface PracticeState {
  // Daily practice drafts (isolated from mock exam)
  practiceDrafts: Record<number, unknown>;
  focusMode: boolean;

  // Timed Mock Exam state
  mockActive: boolean;
  mockFinished: boolean;
  mockTitle: string;
  mockQuestions: QuestionSummaryItem[];
  mockDurationSeconds: number;
  mockStartedAt: number | null;
  mockEndAt: number | null;
  mockRemainingSeconds: number;
  mockAnswers: Record<number, unknown>;
  mockFlags: Record<number, boolean>;
  mockOutcomes: Record<number, MockOutcomeItem>;
  mockSummary: MockExamSummary | null;
  mockHistory: MockHistoryEntry[];

  setPracticeDraft: (questionId: number, value: unknown) => void;
  clearPracticeDraft: (questionId: number) => void;
  toggleFocusMode: () => void;

  startMockExam: (
    questions: QuestionSummaryItem[],
    durationMinutes: number,
    title?: string,
  ) => void;
  syncMockTimer: () => number;
  setMockAnswer: (questionId: number, value: unknown) => void;
  toggleMockFlag: (questionId: number) => void;
  completeMockExam: (
    outcomes: Record<number, MockOutcomeItem>,
    summary: Omit<MockExamSummary, "durationUsedSeconds">,
  ) => void;
  updateMockOutcome: (questionId: number, patch: Partial<MockOutcomeItem>) => void;
  exitMockExam: () => void;
  clearMockHistory: () => void;
}

export const usePracticeStore = create<PracticeState>()(
  persist(
    (set, get) => ({
      practiceDrafts: {},
      focusMode: false,

      mockActive: false,
      mockFinished: false,
      mockTitle: "全真模拟考场",
      mockQuestions: [],
      mockDurationSeconds: 180 * 60,
      mockStartedAt: null,
      mockEndAt: null,
      mockRemainingSeconds: 180 * 60,
      mockAnswers: {},
      mockFlags: {},
      mockOutcomes: {},
      mockSummary: null,
      mockHistory: [],

      setPracticeDraft: (questionId, value) =>
        set((state) => ({
          practiceDrafts: {
            ...state.practiceDrafts,
            [questionId]: value,
          },
        })),

      clearPracticeDraft: (questionId) =>
        set((state) => {
          const next = { ...state.practiceDrafts };
          delete next[questionId];
          return { practiceDrafts: next };
        }),

      toggleFocusMode: () => set((state) => ({ focusMode: !state.focusMode })),

      startMockExam: (questions, durationMinutes, title = "全真模拟考场") => {
        const now = Date.now();
        const durationSeconds = durationMinutes * 60;
        set({
          mockActive: true,
          mockFinished: false,
          mockTitle: title,
          mockQuestions: questions,
          mockDurationSeconds: durationSeconds,
          mockStartedAt: now,
          mockEndAt: now + durationSeconds * 1000,
          mockRemainingSeconds: durationSeconds,
          mockAnswers: {},
          mockFlags: {},
          mockOutcomes: {},
          mockSummary: null,
        });
      },

      syncMockTimer: () => {
        const state = get();
        if (!state.mockActive || state.mockFinished || !state.mockEndAt) {
          return state.mockRemainingSeconds;
        }
        const remaining = Math.max(0, Math.ceil((state.mockEndAt - Date.now()) / 1000));
        if (remaining !== state.mockRemainingSeconds) {
          set({ mockRemainingSeconds: remaining });
        }
        return remaining;
      },

      setMockAnswer: (questionId, value) =>
        set((state) => ({
          mockAnswers: {
            ...state.mockAnswers,
            [questionId]: value,
          },
        })),

      toggleMockFlag: (questionId) =>
        set((state) => ({
          mockFlags: {
            ...state.mockFlags,
            [questionId]: !state.mockFlags[questionId],
          },
        })),

      completeMockExam: (outcomes, summary) =>
        set((state) => {
          const used = state.mockStartedAt
            ? Math.min(
                state.mockDurationSeconds,
                Math.max(1, Math.round((Date.now() - state.mockStartedAt) / 1000)),
              )
            : state.mockDurationSeconds - state.mockRemainingSeconds;

          const subjects = Array.from(new Set(state.mockQuestions.map((q) => q.subject)));
          const subjectSummary =
            subjects.length <= 2
              ? subjects.join(" / ")
              : `${subjects.slice(0, 2).join(" / ")} 等${subjects.length}科`;

          const entry: MockHistoryEntry = {
            id: `mock-${Date.now().toString(36)}`,
            title: state.mockTitle || "全真模拟考场",
            finishedAt: new Date().toISOString(),
            totalCount: summary.totalCount,
            objectiveCount: summary.objectiveCount,
            correctCount: summary.correctCount,
            subjectiveCount: summary.subjectiveCount,
            durationUsedSeconds: used,
            subjectSummary: subjectSummary || "全科混合",
          };

          return {
            mockFinished: true,
            mockOutcomes: outcomes,
            mockSummary: {
              ...summary,
              durationUsedSeconds: used,
            },
            mockHistory: [entry, ...state.mockHistory].slice(0, 20),
          };
        }),

      updateMockOutcome: (questionId, patch) =>
        set((state) => {
          const prev = state.mockOutcomes[questionId] ?? {
            isObjective: false,
            answered: true,
            isCorrect: null,
          };
          const nextOutcomes = {
            ...state.mockOutcomes,
            [questionId]: { ...prev, ...patch },
          };

          // Recompute correctCount/wrongCount in summary if present
          let nextSummary = state.mockSummary;
          if (nextSummary) {
            const vals = Object.values(nextOutcomes);
            const objVals = vals.filter((v) => v.isObjective);
            const correctCount = objVals.filter((v) => v.isCorrect === true).length;
            const wrongCount = objVals.filter((v) => v.isCorrect === false).length;
            nextSummary = {
              ...nextSummary,
              correctCount,
              wrongCount,
            };
          }

          return {
            mockOutcomes: nextOutcomes,
            mockSummary: nextSummary,
          };
        }),

      exitMockExam: () =>
        set({
          mockActive: false,
          mockFinished: false,
          mockQuestions: [],
          mockStartedAt: null,
          mockEndAt: null,
          mockAnswers: {},
          mockFlags: {},
          mockOutcomes: {},
          mockSummary: null,
        }),

      clearMockHistory: () => set({ mockHistory: [] }),
    }),
    {
      name: "goodstudy-practice-v2",
      partialize: (state) => ({
        practiceDrafts: state.practiceDrafts,
        focusMode: state.focusMode,
        mockActive: state.mockActive,
        mockFinished: state.mockFinished,
        mockTitle: state.mockTitle,
        mockQuestions: state.mockQuestions,
        mockDurationSeconds: state.mockDurationSeconds,
        mockStartedAt: state.mockStartedAt,
        mockEndAt: state.mockEndAt,
        mockRemainingSeconds: state.mockRemainingSeconds,
        mockAnswers: state.mockAnswers,
        mockFlags: state.mockFlags,
        mockOutcomes: state.mockOutcomes,
        mockSummary: state.mockSummary,
        mockHistory: state.mockHistory,
      }),
    },
  ),
);
