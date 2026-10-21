import { useEffect, useState } from "react";
import { Link, useLoaderData } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
import { shouldShowLocalizedLine } from "@/lib/titleDisplay";
import { toLowercasePinyin } from "@/lib/pinyin";
import { preloadLearningRoute } from "@/Route/route-preload";
import { useActivityTracking } from "@/features/activity/ActivityTrackingProvider";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

type CoursePageLoaderData = {
  course: ICourse;
  lessons: ILesson[];
  testPapers: LearnerTestPaper[];
};

export default function CoursePage() {
  const { course, lessons, testPapers } =
    useLoaderData() as CoursePageLoaderData;
  const [activeCurriculumTab, setActiveCurriculumTab] = useState<
    "lessons" | "test-papers"
  >(() =>
    typeof window !== "undefined" && window.location.pathname.endsWith("/test-papers")
      ? "test-papers"
      : "lessons",
  );
  const { updateContext } = useActivityTracking();

  useEffect(() => {
    const tabLabel =
      activeCurriculumTab === "lessons" ? "Lessons" : "Test Papers";
    updateContext({
      routePath: `/course/${course.slug}/${activeCurriculumTab}`,
      courseId: course._id,
      courseSlug: course.slug,
      section: "other",
      sectionLabel: tabLabel,
    });
  }, [activeCurriculumTab, course, updateContext]);

  useEffect(() => {
    const nextPath = `/course/${course.slug}/${activeCurriculumTab}`;
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(window.history.state, "", nextPath);
    }
  }, [activeCurriculumTab, course.slug]);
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
          <div className="grid gap-3">
            <h2 className="text-2xl font-black tracking-tight text-stone-900 dark:text-slate-100">
              Course Curriculum
            </h2>
            <div className="grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveCurriculumTab("lessons")}
                className={[
                  "min-h-12 rounded-md border px-3 py-2 text-sm font-bold transition-colors sm:text-base",
                  activeCurriculumTab === "lessons"
                    ? "border-red-300 bg-red-50 text-red-700 dark:border-red-400/60 dark:bg-red-500/15 dark:text-red-200"
                    : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-800",
                ].join(" ")}
              >
                Lessons ({lessons.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveCurriculumTab("test-papers")}
                className={[
                  "attention-glow test-paper-tab min-h-12 rounded-md border px-3 py-2 text-sm font-bold transition-colors sm:text-base",
                  activeCurriculumTab === "test-papers"
                    ? "border-amber-400 bg-amber-100 text-amber-800 shadow-sm ring-2 ring-amber-300/45 dark:border-amber-300/75 dark:bg-[#3a2410] dark:text-amber-100 dark:ring-2 dark:ring-amber-300/45 dark:shadow-[0_0_24px_rgba(245,158,11,0.24)]"
                    : "border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-400/55 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20",
                ].join(" ")}
              >
                Test Papers ({testPapers.length})
              </button>
            </div>
          </div>
          {activeCurriculumTab === "lessons" ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-500 dark:text-slate-400">
                  {lessons.length} lessons
                </span>
                <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200">
                  0 / {lessons.length} completed
                </span>
              </div>
              {lessons.map((lesson) => (
                <Link
                  key={lesson._id}
                  className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/70 p-4 text-stone-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50/60 hover:shadow-sm dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-red-400/60 dark:hover:bg-red-500/10"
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
                    <strong className="text-sm font-bold text-stone-700 dark:text-slate-200">
                      Lesson {lesson.order}
                    </strong>
                    <span className="inline-flex rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {lesson.type}
                    </span>
                  </div>
                  <div className="text-base font-bold text-stone-900 dark:text-slate-100">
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
            </>
          ) : (
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-black text-stone-900 dark:text-slate-100">
                  HSK {course.level} Test Papers
                </h3>
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200">
                  New
                </span>
              </div>
              <p className="text-sm text-stone-600 dark:text-slate-300">
                Practice complete test papers with the same interactive question
                experience.
              </p>
              {testPapers.map((paper) => (
                <Link
                  key={paper._id}
                  className="group grid gap-2 rounded-md border border-amber-200 bg-amber-50/50 p-4 transition-all hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50 hover:shadow-sm dark:border-cyan-400/60 dark:bg-[#101827] dark:shadow-[inset_0_1px_0_rgba(103,232,249,0.16),0_8px_24px_rgba(2,8,23,0.28)] dark:hover:border-amber-300 dark:hover:bg-[#16263c] dark:hover:shadow-[inset_0_1px_0_rgba(251,191,36,0.22),0_12px_30px_rgba(8,47,73,0.38)]"
                  to={`/course/${course.slug}/test-paper/${paper.slug}`}
                >
                  <strong className="text-sm font-bold text-stone-800 dark:text-cyan-50 dark:group-hover:text-amber-100">
                    {paper.titleEn}
                  </strong>
                  <span className="text-sm text-stone-600 dark:text-slate-300 dark:group-hover:text-slate-100">
                    {paper.titleZh} · {paper.items.length} question sets
                  </span>
                </Link>
              ))}
              {testPapers.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-slate-400">
                  Test papers are being prepared for this course.
                </p>
              ) : null}
            </div>
          )}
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
