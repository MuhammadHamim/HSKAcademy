import { useState } from "react";
import { Sparkles, BookOpen, ArrowRight } from "lucide-react";
import type { ICourse } from "@repo/types";
import { CourseGrid } from "./CourseGrid";

type CourseVersion = ICourse["version"];

export function VersionedCourseLibrary({
  courses,
}: {
  courses: ICourse[];
}) {
  const [activeVersion, setActiveVersion] = useState<CourseVersion>("HSK2.0");

  const hsk2Courses = courses.filter((course) => course.version !== "HSK3.0");
  const visibleCourses = courses.filter(
    (course) => course.version === activeVersion,
  );

  return (
    <div className="grid gap-5">
      {/* Flagship Version Switcher Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200/80 bg-stone-50/70 p-2.5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between dark:border-stone-800 dark:bg-stone-900/40">
        <div
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-200/70 p-1 dark:bg-stone-800/80"
          role="tablist"
          aria-label="HSK Curriculum Standard"
        >
          {/* HSK 2.0 Tab */}
          <button
            type="button"
            role="tab"
            aria-selected={activeVersion === "HSK2.0"}
            onClick={() => setActiveVersion("HSK2.0")}
            className={`group relative flex min-h-10 items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-bold transition-all sm:text-sm ${
              activeVersion === "HSK2.0"
                ? "border border-stone-200 bg-white text-stone-900 shadow-xs dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                : "text-stone-600 hover:bg-white/50 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800/60 dark:hover:text-stone-200"
            }`}
          >
            <span>HSK 2.0</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                activeVersion === "HSK2.0"
                  ? "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                  : "bg-stone-300/40 text-stone-500 dark:bg-stone-700/50 dark:text-stone-400"
              }`}
            >
              Classic 1–6
            </span>
          </button>

          {/* HSK 3.0 Tab (Flagship Highlight) */}
          <button
            type="button"
            role="tab"
            aria-selected={activeVersion === "HSK3.0"}
            onClick={() => setActiveVersion("HSK3.0")}
            className={`group relative flex min-h-10 items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-black transition-all sm:text-sm ${
              activeVersion === "HSK3.0"
                ? "border border-amber-400/40 bg-gradient-to-r from-stone-900 via-stone-800 to-stone-950 text-white shadow-md ring-1 ring-amber-400/30 dark:from-stone-900 dark:to-stone-950"
                : "border border-amber-300/60 bg-amber-50/90 text-stone-800 hover:border-amber-400 hover:bg-amber-100/80 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-stone-100 dark:hover:bg-amber-500/20"
            }`}
          >
            <Sparkles
              className={`h-3.5 w-3.5 transition-transform group-hover:scale-110 ${
                activeVersion === "HSK3.0"
                  ? "text-amber-400 fill-amber-400/20"
                  : "text-amber-500"
              }`}
            />
            <span>HSK 3.0</span>
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                activeVersion === "HSK3.0"
                  ? "border border-amber-400/40 bg-amber-400/20 text-amber-200"
                  : "border border-amber-300 bg-amber-200/80 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/20 dark:text-amber-200"
              }`}
            >
              ✦ New 3.0
            </span>
          </button>
        </div>

        {/* Informative Curriculum Context Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {activeVersion === "HSK3.0" ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-100/60 px-3 py-1 text-xs font-semibold text-amber-900 shadow-2xs dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
              </span>
              <span>Official 9-Band Grading Standards (2025)</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600 shadow-2xs dark:border-stone-700/70 dark:bg-stone-800/60 dark:text-stone-300">
              <BookOpen className="h-3.5 w-3.5 text-stone-400" />
              <span>Standard 6-Level Track (Legacy)</span>
            </div>
          )}
        </div>
      </div>

      {/* Courses Display */}
      {visibleCourses.length > 0 ? (
        <CourseGrid
          courses={visibleCourses}
          premiumStyle={activeVersion === "HSK3.0"}
        />
      ) : activeVersion === "HSK3.0" ? (
        <div className="relative overflow-hidden rounded-xl border border-amber-300/40 bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950 p-6 text-white shadow-md sm:p-8">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl"
            aria-hidden
          />
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>HSK 3.0 Flagship Curriculum</span>
            </div>
            <h3 className="mt-3 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Official 9-Band Courses Coming Soon
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-300">
              The updated 2025 HSK 3.0 curriculum is being rolled out with expanded 9-band vocabulary benchmarks, practical dialogues, and authentic assessment workflows. In the meantime, you can explore the complete HSK 2.0 tracks.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveVersion("HSK2.0")}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-black uppercase tracking-wider text-stone-950 transition-colors hover:bg-amber-300 shadow-sm"
              >
                <span>Switch to HSK 2.0 Tracks ({hsk2Courses.length} Available)</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-stone-200 bg-white/80 px-4 py-6 text-sm text-stone-600 dark:border-stone-800 dark:bg-stone-900/60 dark:text-stone-300">
          Courses for HSK 2.0 are being prepared. Updates will be available soon.
        </p>
      )}
    </div>
  );
}
