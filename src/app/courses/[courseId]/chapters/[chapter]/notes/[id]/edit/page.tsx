import { notFound } from "next/navigation";
import { MarkdownEditor } from "@/components/editor/markdown-editor";

export default async function NestedCourseNoteEditPage({
  params,
}: {
  params: Promise<{ courseId: string; chapter: string; id: string }>;
}) {
  const { id } = await params;
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    notFound();
  }

  return <MarkdownEditor articleId={noteId} />;
}
