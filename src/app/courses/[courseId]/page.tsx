import { notFound } from "next/navigation";
import { CoursesWorkspace } from "@/components/courses/courses-workspace";

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const id = Number(courseId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  return <CoursesWorkspace initialCourseId={id} />;
}
