"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QuestionOption, RubricStep } from "@/db/schema";

export type QuestionMode = "all" | "mistakes" | "due" | "bookmarked" | "mock";

export interface StudyRecordSummary {
  isCorrect: boolean | null;
  selfScore?: number | null;
  isBookmarked: boolean;
  wrongCount: number;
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
  updatedAt: string;
  studyRecord: StudyRecordSummary;
  relatedArticles: Array<{
    id: number;
    slug: string;
    title: string;
    chapter: string;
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
  limit?: number;
}

export interface QuestionStats {
  total: number;
  mistakes: number;
  due: number;
  bookmarked: number;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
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
    queryFn: () => fetchJson<QuestionStats>("/api/questions/stats"),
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
      if (filters.limit) params.set("limit", String(filters.limit));
      if (pageParam) params.set("cursor", pageParam);

      return fetchJson<{ items: QuestionSummaryItem[]; nextCursor: string | null }>(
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
    queryFn: () => fetchJson<{ question: QuestionDetailItem }>(`/api/questions/${id}`),
  });
}

export function useCreateQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      fetchJson<{ question: QuestionDetailItem }>("/api/questions", {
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

export function useDeleteQuestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<{ ok: boolean }>(`/api/questions/${id}`, {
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
    }) => {
      const { id, ...rest } = payload;
      return fetchJson<{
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
