"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { MarkdownEditor } from "@/components/editor/markdown-editor";

function EditorRouteInner() {
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id");
  const courseIdParam = searchParams.get("courseId");
  const chapterParam = searchParams.get("chapter") ?? "";
  const subjectParam = searchParams.get("subject") ?? "";

  const articleId = idParam ? Number(idParam) : null;
  const initialCourseId = courseIdParam ? Number(courseIdParam) : null;

  return (
    <MarkdownEditor
      articleId={articleId && Number.isInteger(articleId) ? articleId : null}
      initialCourseId={
        initialCourseId && Number.isInteger(initialCourseId) ? initialCourseId : null
      }
      initialChapter={chapterParam}
      initialSubject={subjectParam}
    />
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-slate-500">
          正在初始化编辑器...
        </div>
      }
    >
      <EditorRouteInner />
    </Suspense>
  );
}
