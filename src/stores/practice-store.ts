import { create } from "zustand";
import type { QuestionSummaryItem } from "@/hooks/use-questions";

interface PracticeState {
  mockActive: boolean;
  mockFinished: boolean;
  mockQuestions: QuestionSummaryItem[];
  mockDurationSeconds: number;
  mockRemainingSeconds: number;
  draftAnswers: Record<number, unknown>;
  submittedOutcomes: Record<number, boolean>;
  startMockExam: (questions: QuestionSummaryItem[], durationMinutes: number) => void;
  tickMockTimer: () => void;
  finishMockExam: () => void;
  exitMockExam: () => void;
  setDraftAnswer: (questionId: number, value: unknown) => void;
  recordOutcome: (questionId: number, isCorrect: boolean) => void;
}

export const usePracticeStore = create<PracticeState>((set) => ({
  mockActive: false,
  mockFinished: false,
  mockQuestions: [],
  mockDurationSeconds: 180 * 60,
  mockRemainingSeconds: 180 * 60,
  draftAnswers: {},
  submittedOutcomes: {},
  startMockExam: (questions, durationMinutes) =>
    set({
      mockActive: true,
      mockFinished: false,
      mockQuestions: questions,
      mockDurationSeconds: durationMinutes * 60,
      mockRemainingSeconds: durationMinutes * 60,
      draftAnswers: {},
      submittedOutcomes: {},
    }),
  tickMockTimer: () =>
    set((state) => {
      if (!state.mockActive || state.mockFinished) return state;
      if (state.mockRemainingSeconds <= 1) {
        return { mockRemainingSeconds: 0, mockFinished: true };
      }
      return { mockRemainingSeconds: state.mockRemainingSeconds - 1 };
    }),
  finishMockExam: () => set({ mockFinished: true }),
  exitMockExam: () =>
    set({
      mockActive: false,
      mockFinished: false,
      mockQuestions: [],
    }),
  setDraftAnswer: (questionId, value) =>
    set((state) => ({
      draftAnswers: {
        ...state.draftAnswers,
        [questionId]: value,
      },
    })),
  recordOutcome: (questionId, isCorrect) =>
    set((state) => ({
      submittedOutcomes: {
        ...state.submittedOutcomes,
        [questionId]: isCorrect,
      },
    })),
}));
