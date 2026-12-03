import { notFound } from "next/navigation";
import { MarkdownEditor } from "@/components/editor/markdown-editor";

export default async function NewNoteUnderCoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const id = Number(courseId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  return <MarkdownEditor initialCourseId={id} />;
}
