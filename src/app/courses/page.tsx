"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CoursesWorkspace } from "@/components/courses/courses-workspace";

function CoursesRouteInner() {
  const searchParams = useSearchParams();
  const courseIdParam = searchParams.get("courseId");
  const subjectParam = searchParams.get("subject") ?? "";
  const completedParam = searchParams.get("completed");
  const newCourseParam = searchParams.get("new") === "1";

  const courseId = courseIdParam ? Number(courseIdParam) : null;
  const initialCompleted =
    completedParam === "false" || completedParam === "true" ? completedParam : "all";

  return (
    <CoursesWorkspace
      initialCourseId={courseId && Number.isInteger(courseId) ? courseId : null}
      initialSubject={subjectParam}
      initialCompleted={initialCompleted}
      initialNewCourse={newCourseParam}
    />
  );
}

export default function CoursesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-slate-500">
          正在加载课程知识库...
        </div>
      }
    >
      <CoursesRouteInner />
    </Suspense>
  );
}
