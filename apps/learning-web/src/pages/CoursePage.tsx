import { type PointerEvent, useEffect, useState } from "react";
import { Link, useLoaderData } from "react-router";
import { gsap } from "gsap";
import { ArrowRight, Check, Download, LoaderCircle, Sparkles } from "lucide-react";
import type { ICourse, ILesson } from "@repo/types";
import { shouldShowLocalizedLine } from "@/lib/titleDisplay";
import { toLowercasePinyin } from "@/lib/pinyin";
import { preloadLearningRoute } from "@/Route/route-preload";
import { useActivityTracking } from "@/features/activity/ActivityTrackingProvider";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";
import { prefersReducedMotion } from "@/lib/motion";
import { useAuth } from "@/hooks/useAuth";
import { ComingSoon } from "@/components/ComingSoon";
import { listViewedContent } from "@/features/content/content-view.service";
import {
  downloadCourseForOffline,
  getOfflineCourseDownloads,
} from "@/features/offline/course-download";

type CoursePageLoaderData = {
  course: ICourse;
  lessons: ILesson[];
  testPapers: LearnerTestPaper[];
};

const LESSON_MAX_ROTATION = 5;
const LESSON_IDLE_SHADOW = "0 12px 24px rgba(15,23,42,0.12)";
const LESSON_HOVER_SHADOW = "0 28px 50px rgba(37,99,235,0.25)";
const HOVER_MEDIA_QUERY = "(hover: hover) and (pointer: fine)";
type MotionSetter = ReturnType<typeof gsap.quickTo>;
type LessonMotionControllers = {
  liftY: MotionSetter;
  scale: MotionSetter;
  rotateX: MotionSetter;
  rotateY: MotionSetter;
  contentX: MotionSetter | null;
  contentY: MotionSetter | null;
  metaX: MotionSetter | null;
  metaY: MotionSetter | null;
  iconX: MotionSetter | null;
  iconY: MotionSetter | null;
  iconRotate: MotionSetter | null;
  iconScale: MotionSetter | null;
  arrowX: MotionSetter | null;
};

const lessonMotionControllers = new WeakMap<
  HTMLAnchorElement,
  LessonMotionControllers
>();

function supportsHoverMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(HOVER_MEDIA_QUERY).matches
  );
}

function shouldAnimateLessonPointer(
  event: PointerEvent<HTMLAnchorElement>,
): boolean {
  return (
    !prefersReducedMotion() &&
    event.pointerType !== "touch" &&
    supportsHoverMotion()
  );
}

function getLessonMotionControllers(
  card: HTMLAnchorElement,
): LessonMotionControllers {
  const cached = lessonMotionControllers.get(card);
  if (cached) {
    return cached;
  }

  const content = card.querySelector<HTMLDivElement>("[data-motion-content]");
  const meta = card.querySelector<HTMLDivElement>("[data-motion-meta]");
  const icon = card.querySelector<HTMLDivElement>("[data-motion-icon]");
  const arrow = card.querySelector<HTMLSpanElement>("[data-motion-arrow]");

  gsap.set(card, {
    transformPerspective: 1000,
    transformOrigin: "center",
    transformStyle: "preserve-3d",
  });
  gsap.set([content, meta, icon].filter(Boolean), {
    transformOrigin: "center",
    transformStyle: "preserve-3d",
  });

  const controllers: LessonMotionControllers = {
    liftY: gsap.quickTo(card, "y", { duration: 0.34, ease: "power3.out" }),
    scale: gsap.quickTo(card, "scale", { duration: 0.34, ease: "power3.out" }),
    rotateX: gsap.quickTo(card, "rotateX", { duration: 0.32, ease: "power3.out" }),
    rotateY: gsap.quickTo(card, "rotateY", { duration: 0.32, ease: "power3.out" }),
    contentX: content ? gsap.quickTo(content, "x", { duration: 0.3, ease: "power2.out" }) : null,
    contentY: content ? gsap.quickTo(content, "y", { duration: 0.3, ease: "power2.out" }) : null,
    metaX: meta ? gsap.quickTo(meta, "x", { duration: 0.3, ease: "power2.out" }) : null,
    metaY: meta ? gsap.quickTo(meta, "y", { duration: 0.3, ease: "power2.out" }) : null,
    iconX: icon ? gsap.quickTo(icon, "x", { duration: 0.26, ease: "power2.out" }) : null,
    iconY: icon ? gsap.quickTo(icon, "y", { duration: 0.26, ease: "power2.out" }) : null,
    iconRotate: icon ? gsap.quickTo(icon, "rotate", { duration: 0.28, ease: "power2.out" }) : null,
    iconScale: icon ? gsap.quickTo(icon, "scale", { duration: 0.28, ease: "power2.out" }) : null,
    arrowX: arrow ? gsap.quickTo(arrow, "x", { duration: 0.28, ease: "power2.out" }) : null,
  };

  lessonMotionControllers.set(card, controllers);
  return controllers;
}

function engageLesson(card: HTMLAnchorElement): void {
  if (prefersReducedMotion()) {
    return;
  }

  const motion = getLessonMotionControllers(card);
  motion.liftY(-8);
  motion.scale(1.025);
  motion.contentY?.(-2);
  motion.metaY?.(2);
  motion.iconY?.(-5);
  motion.iconScale?.(1.1);
  motion.iconRotate?.(4);
  motion.arrowX?.(6);
  gsap.to(card, {
    boxShadow: LESSON_HOVER_SHADOW,
    filter: "saturate(1.08) brightness(1.02)",
    duration: 0.42,
    ease: "power3.out",
  });
}

function handleLessonPointerMove(
  event: PointerEvent<HTMLAnchorElement>,
): void {
  if (!shouldAnimateLessonPointer(event)) {
    return;
  }

  const card = event.currentTarget;
  const motion = getLessonMotionControllers(card);
  const bounds = card.getBoundingClientRect();
  const relativeX = (event.clientX - bounds.left) / bounds.width;
  const relativeY = (event.clientY - bounds.top) / bounds.height;
  motion.liftY(-8);
  motion.scale(1.025);
  motion.rotateY((relativeX - 0.5) * LESSON_MAX_ROTATION * 2);
  motion.rotateX((0.5 - relativeY) * LESSON_MAX_ROTATION * 1.35);
  motion.contentX?.((relativeX - 0.5) * 4);
  motion.contentY?.(-2 + (0.5 - relativeY) * 2);
  motion.metaX?.((relativeX - 0.5) * 3);
  motion.metaY?.(2 + (relativeY - 0.5) * 2);
  motion.iconX?.((relativeX - 0.5) * 7);
  motion.iconY?.(-5 + (0.5 - relativeY) * 4);
  motion.iconRotate?.((relativeX - 0.5) * 12);
  motion.arrowX?.(6 + (relativeX - 0.5) * 3);
}

function resetLesson(card: HTMLAnchorElement): void {
  if (prefersReducedMotion()) {
    return;
  }

  const motion = getLessonMotionControllers(card);
  motion.liftY(0);
  motion.scale(1);
  motion.rotateX(0);
  motion.rotateY(0);
  motion.contentX?.(0);
  motion.contentY?.(0);
  motion.metaX?.(0);
  motion.metaY?.(0);
  motion.iconX?.(0);
  motion.iconY?.(0);
  motion.iconRotate?.(0);
  motion.iconScale?.(1);
  motion.arrowX?.(0);
  gsap.to(card, {
    boxShadow: LESSON_IDLE_SHADOW,
    filter: "saturate(1) brightness(1)",
    duration: 0.38,
    ease: "power3.out",
  });
}

export default function CoursePage() {
  const { course, lessons, testPapers } =
    useLoaderData() as CoursePageLoaderData;
  const { isAuthenticated, firebaseUser } = useAuth();
  const [viewedTestPaperIds, setViewedTestPaperIds] = useState<Set<string>>(
    () => new Set(),
  );
  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setViewedTestPaperIds(new Set());
      return () => {
        active = false;
      };
    }
    listViewedContent("test-paper")
      .then((ids) => {
        if (active) setViewedTestPaperIds(ids);
      })
      .catch((cause: unknown) => {
        console.error("Could not load test paper view state.", cause);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);
  const [activeCurriculumTab, setActiveCurriculumTab] = useState<
    "lessons" | "test-papers"
  >(() =>
    typeof window !== "undefined" &&
    window.location.pathname.endsWith("/test-papers")
      ? "test-papers"
      : "lessons",
  );
  const { updateContext } = useActivityTracking();
  const [offlineProgress, setOfflineProgress] = useState<number | null>(null);
  const [offlineReady, setOfflineReady] = useState(() => {
    const record = getOfflineCourseDownloads(firebaseUser?.uid ?? "").find(
      (item) => item.courseSlug === course.slug,
    );
    return record?.complete === true;
  });
  const [hasPartialOfflineDownload, setHasPartialOfflineDownload] = useState(
    () =>
      getOfflineCourseDownloads(firebaseUser?.uid ?? "").some(
        (item) => item.courseSlug === course.slug && !item.complete,
      ),
  );
  const [offlineMessage, setOfflineMessage] = useState("");

  const saveCourseOffline = async () => {
    if (!isAuthenticated || offlineProgress !== null) return;
    setOfflineProgress(0);
    setOfflineMessage("");
    try {
      await downloadCourseForOffline(
        firebaseUser?.uid ?? "",
        course,
        lessons,
        (completed, total) => {
        setOfflineProgress(total ? Math.round((completed / total) * 100) : 100);
        },
      );
      setOfflineReady(true);
      setHasPartialOfflineDownload(false);
      setOfflineMessage("Course content is saved on this device.");
    } catch {
      setHasPartialOfflineDownload(
        getOfflineCourseDownloads(firebaseUser?.uid ?? "").some(
          (item) => item.courseSlug === course.slug && !item.complete,
        ),
      );
      setOfflineMessage(
        "Download stopped. Check your connection and available device storage, then try again.",
      );
    } finally {
      setOfflineProgress(null);
    }
  };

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
        {course.version === "HSK3.0" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-amber-800 shadow-2xs dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200">
            <Sparkles className="h-3 w-3 text-amber-500" />
            HSK 3.0 • Band {course.level}
          </span>
        ) : (
          <span className="inline-flex rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-stone-700 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
            HSK {course.level} (2.0)
          </span>
        )}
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
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!isAuthenticated || offlineProgress !== null}
            onClick={() => void saveCourseOffline()}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-100 dark:hover:bg-blue-500/20"
            title={isAuthenticated ? "Save this course on this device" : "Sign in to download courses"}
          >
            {offlineProgress !== null ? (
              <LoaderCircle className="animate-spin" size={16} />
            ) : offlineReady ? (
              <Check size={16} />
            ) : (
              <Download size={16} />
            )}
            {offlineProgress !== null
              ? `Saving ${offlineProgress}%`
              : offlineReady
                ? "Saved for offline"
                : hasPartialOfflineDownload
                  ? "Resume offline download"
                  : "Download for offline"}
          </button>
          {!isAuthenticated ? (
            <span className="text-xs text-stone-500 dark:text-slate-400">
              Sign in while online to download course content.
            </span>
          ) : null}
          {offlineMessage ? (
            <span className="text-xs text-stone-600 dark:text-slate-300" role="status">
              {offlineMessage}
            </span>
          ) : null}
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
                  "test-paper-tab min-h-12 rounded-md border px-3 py-2 text-sm font-bold transition-colors sm:text-base",
                  activeCurriculumTab === "test-papers"
                    ? "border-lime-500 bg-lime-100 text-lime-950 shadow-sm ring-2 ring-lime-300/70 dark:border-lime-300 dark:bg-lime-400/25 dark:text-lime-50 dark:ring-lime-200/60"
                    : "border-lime-400 bg-lime-50 text-lime-900 hover:border-lime-500 hover:bg-lime-100 dark:border-lime-300/80 dark:bg-lime-500/15 dark:text-lime-100 dark:hover:bg-lime-400/25",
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
              {lessons.length === 0 ? (
                <ComingSoon
                  title="Course updates are coming soon"
                  description="Lessons for this course are being prepared. Please check back soon."
                />
              ) : lessons.map((lesson) => (
                <Link
                  key={lesson._id}
                  className="group relative isolate grid gap-2 overflow-hidden rounded-md border border-stone-200 bg-stone-50/70 p-4 text-stone-900 transition-colors duration-300 hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-blue-400/60 dark:hover:bg-blue-950/35"
                  to={`/course/${course.slug}/lesson/${lesson.order}`}
                  onPointerEnter={(event) => {
                    preloadLearningRoute(
                      `/course/${course.slug}/lesson/${lesson.order}`,
                    );
                    if (shouldAnimateLessonPointer(event)) {
                      engageLesson(event.currentTarget);
                    }
                  }}
                  onPointerMove={handleLessonPointerMove}
                  onPointerLeave={(event) => resetLesson(event.currentTarget)}
                  onPointerDown={(event) => {
                    if (!prefersReducedMotion() && event.pointerType === "touch") {
                      gsap.to(event.currentTarget, {
                        scale: 0.985,
                        duration: 0.12,
                        ease: "power2.out",
                      });
                    }
                  }}
                  onPointerUp={(event) => {
                    if (!prefersReducedMotion() && event.pointerType === "touch") {
                      gsap.to(event.currentTarget, {
                        scale: 1,
                        duration: 0.2,
                        ease: "power2.out",
                      });
                    }
                  }}
                  onPointerCancel={(event) => resetLesson(event.currentTarget)}
                  onFocus={(event) => {
                    preloadLearningRoute(
                      `/course/${course.slug}/lesson/${lesson.order}`,
                    );
                    engageLesson(event.currentTarget);
                  }}
                  onBlur={(event) => resetLesson(event.currentTarget)}
                  style={{
                    willChange: "transform, box-shadow",
                    boxShadow: "0 8px 18px rgba(15,23,42,0.1)",
                    transformStyle: "preserve-3d",
                  }}
                >
                  <div data-motion-content className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm font-bold text-blue-700 transition-colors group-hover:text-blue-800 dark:text-blue-200 dark:group-hover:text-cyan-100">
                      Lesson {lesson.order}
                    </strong>
                    <span className="inline-flex rounded-md border border-blue-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-700 transition-colors group-hover:border-blue-300 group-hover:bg-white dark:border-blue-500/40 dark:bg-slate-800/80 dark:text-blue-200 dark:group-hover:border-cyan-400/60 dark:group-hover:text-cyan-100">
                      {lesson.type}
                    </span>
                    </div>
                    <div className="text-base font-bold text-stone-900 transition-colors group-hover:text-blue-900 dark:text-slate-100 dark:group-hover:text-white">
                      {lesson.titleEn}
                    </div>
                  {shouldShowLocalizedLine(lesson.titleZh, lesson.titleEn) ? (
                    <div className="learning-zh-contrast text-2xl font-black leading-tight text-red-700 transition-colors group-hover:text-blue-700 dark:group-hover:text-cyan-200">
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
                  </div>
                  <span data-motion-meta data-motion-arrow className="absolute bottom-4 right-4 grid h-7 w-7 place-items-center rounded-md bg-blue-600/90 text-white shadow-sm transition-colors group-hover:bg-blue-700 dark:bg-blue-500 dark:group-hover:bg-cyan-400 dark:group-hover:text-slate-950">
                    <ArrowRight size={14} strokeWidth={2.5} />
                  </span>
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
                  className="group relative isolate grid gap-2 overflow-hidden rounded-md border border-stone-200 bg-stone-50/70 p-4 text-stone-900 transition-colors duration-300 hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-blue-400/60 dark:hover:bg-blue-950/35"
                  to={`/course/${course.slug}/test-paper/${paper.slug}`}
                  onPointerEnter={(event) => {
                    if (shouldAnimateLessonPointer(event)) {
                      engageLesson(event.currentTarget);
                    }
                  }}
                  onPointerMove={handleLessonPointerMove}
                  onPointerLeave={(event) => resetLesson(event.currentTarget)}
                  onPointerDown={(event) => {
                    if (!prefersReducedMotion() && event.pointerType === "touch") {
                      gsap.to(event.currentTarget, {
                        scale: 0.985,
                        duration: 0.12,
                        ease: "power2.out",
                      });
                    }
                  }}
                  onPointerUp={(event) => {
                    if (!prefersReducedMotion() && event.pointerType === "touch") {
                      gsap.to(event.currentTarget, {
                        scale: 1,
                        duration: 0.2,
                        ease: "power2.out",
                      });
                    }
                  }}
                  onPointerCancel={(event) => resetLesson(event.currentTarget)}
                  onFocus={(event) => engageLesson(event.currentTarget)}
                  onBlur={(event) => resetLesson(event.currentTarget)}
                  style={{
                    willChange: "transform, box-shadow",
                    boxShadow: LESSON_IDLE_SHADOW,
                    transformStyle: "preserve-3d",
                  }}
                >
                  {isAuthenticated && !viewedTestPaperIds.has(paper._id) ? (
                    <span className="absolute right-3 top-3 z-[1] rounded-md bg-primary px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                      New
                    </span>
                  ) : null}
                  <div data-motion-content className="grid gap-1 pr-8">
                    <strong className="text-sm font-bold text-stone-900 transition-colors group-hover:text-blue-900 dark:text-slate-100 dark:group-hover:text-white">
                      {paper.titleEn}
                    </strong>
                    <span className="text-sm text-stone-600 transition-colors group-hover:text-blue-800 dark:text-slate-300 dark:group-hover:text-blue-50">
                      {paper.titleZh} · {paper.items.length} question sets
                    </span>
                  </div>
                  <span data-motion-meta data-motion-arrow className="absolute bottom-3 right-3 grid h-7 w-7 place-items-center rounded-md bg-blue-600/90 text-white shadow-sm transition-colors group-hover:bg-blue-700 dark:bg-blue-500 dark:group-hover:bg-cyan-400 dark:group-hover:text-slate-950">
                    <ArrowRight size={14} strokeWidth={2.5} />
                  </span>
                </Link>
              ))}
              {testPapers.length === 0 ? (
                <ComingSoon
                  title="Test paper updates are coming soon"
                  description="Test papers for this course are being prepared."
                />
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
