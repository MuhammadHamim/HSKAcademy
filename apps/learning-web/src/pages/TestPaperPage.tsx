import { useLoaderData } from "react-router";
import type { ICourse } from "@repo/types";
import { ExercisesTab } from "@/features/lesson/components/ExercisesTab";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

type LoaderData = { course: ICourse; testPaper: LearnerTestPaper };

export default function TestPaperPage() {
  const { course, testPaper } = useLoaderData() as LoaderData;
  return (
    <section className="grid gap-4">
      <header className="rounded-md border border-amber-200 bg-amber-50/80 p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">HSK {course.level} Test Paper</p>
        <h1 className="mt-2 text-2xl font-black text-stone-900">{testPaper.titleEn}</h1>
        <p className="mt-1 text-xl font-bold text-red-700">{testPaper.titleZh}</p>
      </header>
      <ExercisesTab
        exercises={testPaper.items}
        courseId={course._id}
        lessonId={testPaper._id}
        lessonListeningAudioUrls={testPaper.audioUrls}
        lessonTitleZh={testPaper.titleZh}
        completionActionLabel="Complete Test Paper"
        completionActionDescription="Finish the test paper sections to record your separate test-paper progress."
      />
    </section>
  );
}
