import { NoteReader } from "@/components/courses/note-reader";

export default async function NoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const articleId = Number(id);

  return <NoteReader articleId={Number.isInteger(articleId) ? articleId : 0} />;
}
