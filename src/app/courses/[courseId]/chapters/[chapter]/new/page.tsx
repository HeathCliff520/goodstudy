import { notFound } from "next/navigation";
import { MarkdownEditor } from "@/components/editor/markdown-editor";

export default async function NewNoteUnderChapterPage({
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

  return (
    <MarkdownEditor
      initialCourseId={id}
      initialChapter={decodedChapter === "__none__" ? "" : decodedChapter}
    />
  );
}
