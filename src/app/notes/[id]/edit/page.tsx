import { notFound } from "next/navigation";
import { MarkdownEditor } from "@/components/editor/markdown-editor";

export default async function NoteEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const articleId = Number(id);
  if (!Number.isInteger(articleId) || articleId <= 0) {
    notFound();
  }

  return <MarkdownEditor articleId={articleId} />;
}
