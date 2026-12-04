"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export interface CourseChapterSummary {
  chapter: string;
  articleCount: number;
  completedCount: number;
  notes: Array<{
    id: number;
    title: string;
    isCompleted: boolean;
  }>;
}

export interface CourseItem {
  id: number;
  slug: string;
  subject: string;
  stage: string;
  title: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  articleCount: number;
  completedCount: number;
  chapters: CourseChapterSummary[];
}

export interface ArticleSummaryItem {
  id: number;
  slug: string;
  courseId: number | null;
  chapter: string;
  title: string;
  summary: string;
  frontmatter: Record<string, unknown>;
  tags: string[];
  difficulty: string;
  sortOrder: number;
  isCompleted: boolean;
  updatedAt: string;
  courseTitle: string | null;
  courseSubject: string | null;
  courseStage: string | null;
}

export interface ArticleRelatedQuestion {
  id: number;
  questionType: string;
  subject: string;
  difficulty: string;
  stemPreview: string;
  relatedPoint: string;
  source: string;
  isCorrect: boolean | null;
  wrongCount: number;
  mistakeReason: string | null;
  isBookmarked: boolean;
}

export interface ArticleDetailItem extends ArticleSummaryItem {
  contentMd: string;
  contentHash: string;
  rawContent: string;
  relatedQuestions?: ArticleRelatedQuestion[];
}

export interface ArticleFilterParams {
  q?: string;
  courseId?: number | null;
  chapter?: string;
  subject?: string;
  stage?: string;
  difficulty?: string;
  tag?: string;
  completed?: "all" | "true" | "false";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export function useCourses() {
  return useQuery({
    queryKey: ["courses"],
    queryFn: () => fetchJson<{ courses: CourseItem[] }>("/api/courses"),
  });
}

export function useCreateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      subject: string;
      stage: string;
      title: string;
      description?: string;
    }) =>
      fetchJson<{ course: CourseItem }>("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<{ ok: boolean }>(`/api/courses/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useInfiniteArticles(filters: ArticleFilterParams) {
  return useInfiniteQuery({
    queryKey: ["articles", filters],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (filters.q) params.set("q", filters.q);
      if (filters.courseId) params.set("courseId", String(filters.courseId));
      if (filters.chapter) params.set("chapter", filters.chapter);
      if (filters.subject) params.set("subject", filters.subject);
      if (filters.stage) params.set("stage", filters.stage);
      if (filters.difficulty) params.set("difficulty", filters.difficulty);
      if (filters.tag) params.set("tag", filters.tag);
      if (filters.completed && filters.completed !== "all") {
        params.set("completed", filters.completed);
      }
      if (pageParam) params.set("cursor", pageParam);

      return fetchJson<{ items: ArticleSummaryItem[]; nextCursor: string | null }>(
        `/api/articles?${params.toString()}`,
      );
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function useArticle(id: number | null) {
  return useQuery({
    queryKey: ["article", id],
    enabled: Boolean(id && id > 0),
    queryFn: () => fetchJson<{ article: ArticleDetailItem }>(`/api/articles/${id}`),
  });
}

export function useSaveArticle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      id?: number | null;
      rawContent: string;
      courseId?: number | null;
      isCompleted?: boolean;
    }) => {
      if (payload.id && payload.id > 0) {
        return fetchJson<{ article: ArticleDetailItem }>(`/api/articles/${payload.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawContent: payload.rawContent,
            courseId: payload.courseId,
            isCompleted: payload.isCompleted,
          }),
        });
      }

      return fetchJson<{ article: ArticleDetailItem }>("/api/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawContent: payload.rawContent,
          courseId: payload.courseId,
          isCompleted: payload.isCompleted,
        }),
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["article", data.article.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useToggleArticleComplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: number; isCompleted: boolean }) =>
      fetchJson<{ article: ArticleDetailItem }>(`/api/articles/${payload.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: payload.isCompleted }),
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["article", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteArticle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<{ ok: boolean }>(`/api/articles/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useSeedStarterData() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      fetchJson<{ ok: boolean; seededCourses: number; insertedNotes: number }>("/api/seed", {
        method: "POST",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courses"] });
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      queryClient.invalidateQueries({ queryKey: ["question-stats"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
