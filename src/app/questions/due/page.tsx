import { QuestionsWorkspace } from "@/components/questions/questions-workspace";

export default async function DueQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const sp = await searchParams;
  const qId = sp.id ? Number(sp.id) : null;
  return (
    <QuestionsWorkspace
      initialMode="due"
      initialQuestionId={qId && Number.isInteger(qId) ? qId : null}
    />
  );
}
