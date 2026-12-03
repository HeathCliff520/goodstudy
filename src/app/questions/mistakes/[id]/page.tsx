import { notFound } from "next/navigation";
import { QuestionsWorkspace } from "@/components/questions/questions-workspace";

export default async function MistakeQuestionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const questionId = Number(id);
  if (!Number.isInteger(questionId) || questionId <= 0) {
    notFound();
  }

  return <QuestionsWorkspace initialMode="mistakes" initialQuestionId={questionId} />;
}
