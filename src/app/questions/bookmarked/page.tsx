import { QuestionsWorkspace } from "@/components/questions/questions-workspace";

export default async function BookmarkedQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const sp = await searchParams;
  const qId = sp.id ? Number(sp.id) : null;
  return (
    <QuestionsWorkspace
      initialMode="bookmarked"
      initialQuestionId={qId && Number.isInteger(qId) ? qId : null}
    />
  );
}
