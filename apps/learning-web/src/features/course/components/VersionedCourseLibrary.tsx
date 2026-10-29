import { useState } from "react";
import type { ICourse } from "@repo/types";
import { CourseGrid } from "./CourseGrid";

type CourseVersion = ICourse["version"];

export function VersionedCourseLibrary({
  courses,
}: {
  courses: ICourse[];
}) {
  const [activeVersion, setActiveVersion] = useState<CourseVersion>("HSK2.0");
  const hasHsk3 = courses.some((course) => course.version === "HSK3.0");
  const visibleCourses = courses.filter(
    (course) => course.version === activeVersion,
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Course version">
        <button
          type="button"
          role="tab"
          aria-selected={activeVersion === "HSK2.0"}
          onClick={() => setActiveVersion("HSK2.0")}
          className={`min-h-11 rounded-md border px-4 py-2 text-sm font-bold transition-colors ${activeVersion === "HSK2.0" ? "course-version-selected border-red-300 bg-red-50 text-red-800 shadow-sm ring-2 ring-red-200/70" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}
        >
          HSK 2.0
        </button>
        {hasHsk3 ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeVersion === "HSK3.0"}
            onClick={() => setActiveVersion("HSK3.0")}
            className={`test-paper-tab min-h-11 rounded-md border px-4 py-2 text-sm font-black transition-colors ${activeVersion === "HSK3.0" ? "course-version-selected border-lime-500 bg-lime-100 text-lime-950 shadow-sm ring-2 ring-lime-300/70 dark:border-lime-300 dark:bg-lime-400/25 dark:text-lime-50" : "border-lime-400 bg-lime-50 text-lime-900 hover:bg-lime-100 dark:border-lime-300/80 dark:bg-lime-500/15 dark:text-lime-100"}`}
          >
            ✦ HSK 3.0
          </button>
        ) : null}
      </div>
      {visibleCourses.length ? (
        <CourseGrid courses={visibleCourses} premiumStyle={activeVersion === "HSK3.0"} />
      ) : (
        <p className="rounded-md border border-stone-200 bg-white/80 px-4 py-5 text-sm text-stone-600">
          Courses for HSK 2.0 are being prepared. Updates will be available soon.
        </p>
      )}
    </div>
  );
}
