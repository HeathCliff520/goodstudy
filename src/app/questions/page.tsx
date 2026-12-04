"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { QuestionsWorkspace } from "@/components/questions/questions-workspace";
import type { QuestionMode } from "@/hooks/use-questions";

const VALID_MODES = new Set<string>(["all", "mistakes", "due", "bookmarked", "mock"]);

function QuestionsRouteInner() {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode") ?? "all";
  const idParam = searchParams.get("id");
  const subjectParam = searchParams.get("subject") ?? "";
  const articleSlugParam = searchParams.get("articleSlug") ?? "";
  const pointParam = searchParams.get("point") ?? "";

  const initialMode: QuestionMode = VALID_MODES.has(modeParam)
    ? (modeParam as QuestionMode)
    : "all";
  const qId = idParam ? Number(idParam) : null;

  return (
    <QuestionsWorkspace
      initialMode={initialMode}
      initialQuestionId={qId && Number.isInteger(qId) ? qId : null}
      initialSubject={subjectParam}
      initialArticleSlug={articleSlugParam}
      initialPoint={pointParam}
    />
  );
}

export default function QuestionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-slate-500">
          正在加载题库与模考大厅...
        </div>
      }
    >
      <QuestionsRouteInner />
    </Suspense>
  );
}
