import { CoursesWorkspace } from "@/components/courses/courses-workspace";

export default async function NewCourseUnderSubjectPage({
  params,
}: {
  params: Promise<{ subject: string }>;
}) {
  const { subject } = await params;
  let decodedSubject = subject;
  try {
    decodedSubject = decodeURIComponent(subject);
  } catch {
    decodedSubject = subject;
  }

  return (
    <CoursesWorkspace
      initialSubject={decodedSubject}
      initialNewCourse={true}
    />
  );
}
