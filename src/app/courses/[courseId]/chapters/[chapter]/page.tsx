import { notFound } from "next/navigation";
import { CoursesWorkspace } from "@/components/courses/courses-workspace";

export default async function CourseChapterPage({
  params,
}: {
  params: Promise<{ courseId: string; chapter: string }>;
}) {
  const { courseId, chapter } = await params;
  const id = Number(courseId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  let decodedChapter = chapter;
  try {
    decodedChapter = decodeURIComponent(chapter);
  } catch {
    decodedChapter = chapter;
  }

  return <CoursesWorkspace initialCourseId={id} initialChapter={decodedChapter} />;
}
