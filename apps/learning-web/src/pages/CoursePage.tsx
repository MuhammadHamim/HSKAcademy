import { Link, useLoaderData } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
import { shouldShowLocalizedLine } from "@/lib/titleDisplay";
import { toLowercasePinyin } from "@/lib/pinyin";
import { preloadLearningRoute } from "@/Route/route-preload";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

type CoursePageLoaderData = {
  course: ICourse;
  lessons: ILesson[];
  testPapers: LearnerTestPaper[];
};

export default function CoursePage() {
  const { course, lessons, testPapers } = useLoaderData() as CoursePageLoaderData;
  const standardCount = lessons.filter(
    (lesson) => lesson.type === "standard",
  ).length;
  const showCourseZh = shouldShowLocalizedLine(course.titleZh, course.titleEn);
  const showCoursePinyin = shouldShowLocalizedLine(
    course.titlePinyin,
    showCourseZh ? course.titleZh : course.titleEn,
  );

  return (
    <section className="grid gap-6">
      <article
        className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
        data-motion-item
      >
        <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-red-700">
          HSK {course.level}
        </span>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl">
          {course.titleEn}
        </h1>
        {showCourseZh ? (
          <p className="mt-2 text-3xl font-black tracking-tight text-red-700 sm:text-4xl">
            {course.titleZh}
          </p>
        ) : null}
        {showCoursePinyin ? (
          <p className="mt-1 text-xs font-semibold lowercase tracking-[0.12em] text-amber-700">
            {toLowercasePinyin(course.titlePinyin)}
          </p>
        ) : null}
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-stone-600">
          {course.description ||
            "Master core words, sentence patterns, and listening confidence with guided lesson progression."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {lessons.length} total lessons
          </span>
          <span className="inline-flex rounded-md border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
            {standardCount} guided modules
          </span>
        </div>
      </article>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div
          className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
          data-motion-item
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl font-black tracking-tight text-stone-900">
              Course Curriculum
            </h2>
            <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
              0 / {lessons.length} completed
            </span>
          </div>
            {lessons.map((lesson) => (
            <Link
              key={lesson._id}
              className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/70 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50/60 hover:shadow-sm"
              to={`/course/${course.slug}/lesson/${lesson.order}`}
              onMouseEnter={() => {
                preloadLearningRoute(
                  `/course/${course.slug}/lesson/${lesson.order}`,
                );
              }}
              onFocus={() => {
                preloadLearningRoute(
                  `/course/${course.slug}/lesson/${lesson.order}`,
                );
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm font-bold text-stone-700">
                  Lesson {lesson.order}
                </strong>
                <span className="inline-flex rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-600">
                  {lesson.type}
                </span>
              </div>
              <div className="text-base font-bold text-stone-900">
                {lesson.titleEn}
              </div>
              {shouldShowLocalizedLine(lesson.titleZh, lesson.titleEn) ? (
                <div className="learning-zh-contrast text-2xl font-black leading-tight text-red-700">
                  {lesson.titleZh}
                </div>
              ) : null}
              {shouldShowLocalizedLine(
                lesson.titlePinyin,
                shouldShowLocalizedLine(lesson.titleZh, lesson.titleEn)
                  ? lesson.titleZh
                  : lesson.titleEn,
              ) ? (
                <div className="learning-pinyin-contrast text-xs font-semibold lowercase tracking-widest text-amber-700">
                  {toLowercasePinyin(lesson.titlePinyin)}
                </div>
              ) : null}
            </Link>
          ))}
            {course.level === 3 || course.level === 4 ? (
              <div className="mt-4 grid gap-3 border-t border-stone-200 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-black text-stone-900">Test Papers</h3>
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">New</span>
                </div>
                <p className="text-sm text-stone-600">Practice complete HSK {course.level} test papers with the same interactive question experience.</p>
                {testPapers.map((paper) => (
                  <Link key={paper._id} className="grid gap-1 rounded-md border border-amber-200 bg-amber-50/50 p-4 transition hover:border-amber-400 hover:bg-amber-50" to={`/course/${course.slug}/test-paper/${paper._id}`}>
                    <strong className="text-sm font-bold text-stone-800">{paper.titleEn}</strong>
                    <span className="text-sm text-stone-600">{paper.titleZh} · {paper.items.length} question sets</span>
                  </Link>
                ))}
                {testPapers.length === 0 ? <p className="text-sm text-stone-500">Test papers are being prepared for this course.</p> : null}
              </div>
            ) : null}
        </div>

        <aside className="grid gap-4" data-motion-item>
          <div className="grid gap-3 rounded-md border border-rose-200/80 bg-linear-to-br from-rose-50 to-orange-50 p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">
              Mock Exam
            </p>
            <h3 className="text-lg font-black tracking-tight text-stone-900">
              Evaluate your readiness for HSK {course.level}
            </h3>
            <p className="text-sm text-stone-600">
              Simulate full-question pacing and track confidence before your
              next real exam.
            </p>
            <button
              type="button"
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:translate-y-0.5"
            >
              Start Exam
            </button>
          </div>

          <div className="grid gap-3 rounded-md border border-emerald-200/80 bg-linear-to-br from-emerald-50 to-teal-50 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-base font-extrabold text-stone-900">
                Focus Areas
              </strong>
              <span className="inline-flex rounded-md border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-700">
                15%
              </span>
            </div>
            <div
              className="h-2 overflow-hidden rounded-md bg-emerald-200"
              aria-hidden
            >
              <span className="block h-full w-[15%] bg-emerald-600" />
            </div>
            <div className="flex items-center justify-between gap-2 text-sm text-stone-700">
              <span>Vocabulary</span>
              <span>Flashcards</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-sm text-stone-700">
              <span>Grammar</span>
              <span>Sentence drills</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
