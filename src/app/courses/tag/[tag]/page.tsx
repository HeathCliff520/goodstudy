import { CoursesWorkspace } from "@/components/courses/courses-workspace";

export default async function TagCoursesPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  let decodedTag = tag;
  try {
    decodedTag = decodeURIComponent(tag);
  } catch {
    decodedTag = tag;
  }

  return <CoursesWorkspace initialTag={decodedTag} />;
}
