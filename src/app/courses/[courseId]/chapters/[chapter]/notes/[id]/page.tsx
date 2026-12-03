import { notFound } from "next/navigation";
import { NoteReader } from "@/components/courses/note-reader";

export default async function NestedCourseNotePage({
  params,
}: {
  params: Promise<{ courseId: string; chapter: string; id: string }>;
}) {
  const { id } = await params;
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    notFound();
  }

  return <NoteReader articleId={noteId} />;
}
