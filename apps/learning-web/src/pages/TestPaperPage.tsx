import { useLoaderData, useNavigate, useParams } from "react-router";
import type { ICourse } from "@repo/types";
import {
  ExercisesTab,
  type ExerciseSectionTab,
} from "@/features/lesson/components/ExercisesTab";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

type LoaderData = { course: ICourse; testPaper: LearnerTestPaper };

const TEST_PAPER_DURATION_BY_HSK_LEVEL: Record<number, number> = {
  1: 40,
  2: 55,
  3: 90,
  4: 105,
};

export default function TestPaperPage() {
  const { course, testPaper } = useLoaderData() as LoaderData;
  const navigate = useNavigate();
  const { testPaperKey, exerciseSection } = useParams<{
    testPaperKey?: string;
    exerciseSection?: string;
  }>();
  const hskLevel = Number(String(course.level).replace(/\D/g, ""));
  const examTimeLimitMinutes =
    TEST_PAPER_DURATION_BY_HSK_LEVEL[hskLevel] ?? 120;

  const handleSectionChange = (section: ExerciseSectionTab) => {
    navigate(
      `/course/${course.slug}/test-paper/${testPaperKey ?? testPaper._id}/${section.toLowerCase()}`,
    );
  };

  return (
    <section className="grid gap-4">
      <header className="rounded-md border border-slate-200 bg-linear-to-br from-white via-slate-50 to-sky-50/70 p-5 shadow-sm dark:border-slate-600/70 dark:from-slate-800 dark:via-slate-800/95 dark:to-teal-950/35">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
          HSK {course.level} Test Paper
        </p>
        <h1 className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
          {testPaper.titleEn}
        </h1>
        <p className="mt-1 text-xl font-bold text-slate-600 dark:text-slate-300">
          {testPaper.titleZh}
        </p>
      </header>
      <ExercisesTab
        exercises={testPaper.items}
        courseId={course._id}
        lessonId={testPaper._id}
        lessonListeningAudioUrls={testPaper.audioUrls}
        lessonTitleZh={testPaper.titleZh}
        completionActionLabel="Complete Test Paper"
        completionActionDescription="Finish the test paper sections to record your separate test-paper progress."
        initialSection={exerciseSection ?? "listening"}
        onSectionChange={handleSectionChange}
        examTimeLimitMinutes={examTimeLimitMinutes}
        examTitle={`HSK ${hskLevel} Test Paper`}
      />
    </section>
  );
}
