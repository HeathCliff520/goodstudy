"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QuestionOption, RubricStep } from "@/db/schema";
import type { AiQuestionDraft } from "@/lib/question-ai";
import type { QuestionType } from "@/lib/questions";

export type QuestionMode = "all" | "mistakes" | "due" | "bookmarked" | "mock";

export interface StudyRecordSummary {
  isCorrect: boolean | null;
  selfScore?: number | null;
  isBookmarked: boolean;
  wrongCount: number;
  resolvedMistake?: boolean;
  mistakeReason: string | null;
  reviewStage: number;
  lastAttemptAt?: string | null;
  nextReviewAt: string | null;
  notesMd?: string;
}

export interface QuestionSummaryItem {
  id: number;
  slug: string;
  courseId: number | null;
  parentQuestionId?: number | null;
  derivationType?: string;
  derivedCount?: number;
  questionType: string;
  subject: string;
  source: string;
  year: number | null;
  stemPreview: string;
  difficulty: string;
  tags: string[];
  relatedPoint?: string;
  updatedAt: string;
  studyRecord: StudyRecordSummary;
}

export interface QuestionDetailItem {
  id: number;
  slug: string;
  courseId: number | null;
  parentQuestionId: number | null;
  derivationType: string;
  questionType: string;
  subject: string;
  source: string;
  year: number | null;
  stemMd: string;
  optionsJson: QuestionOption[] | null;
  answerJson: unknown;
  solutionsMd: string;
  rubricJson: RubricStep[] | null;
  pitfallsMd: string;
  difficulty: string;
  tags: string[];
  relatedArticleSlugs: string[];
  relatedPoint?: string;
  updatedAt: string;
  studyRecord: StudyRecordSummary;
  relatedArticles: Array<{
    id: number;
    slug: string;
    title: string;
    chapter: string;
  }>;
  parentQuestion: {
    id: number;
    questionType: string;
    subject: string;
    difficulty: string;
    stemPreview: string;
  } | null;
  derivedQuestions: Array<{
    id: number;
    questionType: string;
    subject: string;
    difficulty: string;
    derivationType: string;
    stemPreview: string;
    isCorrect: boolean | null;
  }>;
}

export interface QuestionFilterParams {
  mode: QuestionMode;
  q?: string;
  subject?: string;
  questionType?: string;
  difficulty?: string;
  tag?: string;
  articleSlug?: string;
  point?: string;
  mistakeReason?: string;
  status?: string;
  sort?: string;
  limit?: number;
}

export interface QuestionStats {
  total: number;
  mistakes: number;
  due: number;
  bookmarked: number;
  subjects: string[];
  tags: string[];
}

export async function fetchQuestionJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export function useQuestionStats() {
  return useQuery({
    queryKey: ["question-stats"],
    queryFn: () => fetchQuestionJson<QuestionStats>("/api/questions/stats"),
  });
}

export function useInfiniteQuestions(filters: QuestionFilterParams, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["questions", filters],
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      params.set("mode", filters.mode);
      if (filters.q) params.set("q", filters.q);
      if (filters.subject) params.set("subject", filters.subject);
      if (filters.questionType) params.set("questionType", filters.questionType);
      if (filters.difficulty) params.set("difficulty", filters.difficulty);
      if (filters.tag) params.set("tag", filters.tag);
      if (filters.articleSlug) params.set("articleSlug", filters.articleSlug);
      if (filters.point) params.set("point", filters.point);
      if (filters.mistakeReason) params.set("mistakeReason", filters.mistakeReason);
      if (filters.status) params.set("status", filters.status);
      if (filters.sort) params.set("sort", filters.sort);
      if (filters.limit) params.set("limit", String(filters.limit));
      if (pageParam) params.set("cursor", pageParam);

      return fetchQuestionJson<{ items: QuestionSummaryItem[]; nextCursor: string | null }>(
        `/api/questions?${params.toString()}`,
      );
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function useQuestion(id: number | null) {
  return useQuery({
    queryKey: ["question", id],
    enabled: Boolean(id && id > 0),
    queryFn: () => fetchQuestionJson<{ question: QuestionDetailItem }>(`/api/questions/${id}`),
  });
}

export function usePrefetchQuestion() {
  const queryClient = useQueryClient();
  return (id: number | null | undefined) => {
    if (!id || id <= 0) return;
    queryClient.prefetchQuery({
      queryKey: ["question", id],
      queryFn: () => fetchQuestionJson<{ question: QuestionDetailItem }>(`/api/questions/${id}`),
      staleTime: 60 * 1000,
    });
  };
}

export function useCreateQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      fetchQuestionJson<{ question: QuestionDetailItem }>("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: number } & Record<string, unknown>) =>
      fetchQuestionJson<{ question: QuestionDetailItem }>(`/api/questions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useBulkCreateQuestions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      items: Array<Record<string, unknown>>;
      duplicatePolicy?: "skip" | "keep_both";
      defaultSubject?: string;
      defaultSource?: string;
      parentQuestionId?: number | null;
      derivationType?: string;
    }) =>
      fetchQuestionJson<{
        createdCount: number;
        skippedCount: number;
        createdIds: number[];
      }>("/api/questions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if (variables.parentQuestionId) {
        queryClient.invalidateQueries({ queryKey: ["question", variables.parentQuestionId] });
      }
    },
  });
}

export function useDeriveQuestions() {
  return useMutation({
    mutationFn: (payload: {
      questionId: number;
      derivationType: string;
      count: number;
      difficulty: "easy" | "medium" | "hard" | "auto";
      questionTypes: QuestionType[];
      customInstruction?: string;
      useReasoner?: boolean;
      verifyWithReasoner?: boolean;
    }) => {
      const { questionId, ...rest } = payload;
      return fetchQuestionJson<{
        drafts: AiQuestionDraft[];
        modelUsed: string;
        existingChildrenCount: number;
      }>(`/api/questions/${questionId}/derive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
    },
  });
}

export function useGenerateBulkQuestions() {
  return useMutation({
    mutationFn: (payload: {
      subject: string;
      topicPrompt: string;
      source?: string;
      count: number;
      difficulty: "easy" | "medium" | "hard" | "mixed";
      questionTypes: QuestionType[];
      useReasoner?: boolean;
      verifyWithReasoner?: boolean;
    }) =>
      fetchQuestionJson<{
        drafts: AiQuestionDraft[];
        modelUsed: string;
      }>("/api/questions/generate-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
  });
}

export function useParseBulkQuestions() {
  return useMutation({
    mutationFn: (payload: {
      rawText: string;
      defaultSubject: string;
      defaultSource?: string;
      useAi: boolean;
    }) =>
      fetchQuestionJson<{
        drafts: AiQuestionDraft[];
        totalCount: number;
      }>("/api/questions/parse-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
  });
}

export function useDeleteQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      fetchQuestionJson<{ ok: boolean }>(`/api/questions/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useSubmitAttempt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      id: number;
      submittedAnswer?: unknown;
      isCorrect?: boolean;
      selfScore?: number | null;
      mistakeReason?: string | null;
      isBookmarked?: boolean;
      notesMd?: string;
      bookmarkOnly?: boolean;
      metaOnly?: boolean;
      resolveMistake?: boolean;
      overrideJudgment?: boolean;
    }) => {
      const { id, ...rest } = payload;
      return fetchQuestionJson<{
        studyRecord: StudyRecordSummary;
        isCorrect?: boolean;
        answerJson?: unknown;
        solutionsMd?: string;
        pitfallsMd?: string;
      }>(`/api/questions/${id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useMockBatchSubmit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      questionIds: number[];
      answers: Record<string, unknown>;
    }) =>
      fetchQuestionJson<{
        outcomes: Record<
          number,
          {
            isObjective: boolean;
            answered: boolean;
            isCorrect: boolean | null;
            expectedAnswer: unknown;
          }
        >;
        summary: {
          totalCount: number;
          objectiveCount: number;
          answeredObjectiveCount: number;
          correctCount: number;
          wrongCount: number;
          subjectiveCount: number;
        };
      }>("/api/questions/mock-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
