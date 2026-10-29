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
          className="course-version-tab course-version-tab-hsk2 min-h-11 rounded-md border px-4 py-2 text-sm font-bold transition-all"
        >
          HSK 2.0
        </button>
        {hasHsk3 ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeVersion === "HSK3.0"}
            onClick={() => setActiveVersion("HSK3.0")}
            className="course-version-tab course-version-tab-hsk3 min-h-11 rounded-md border px-4 py-2 text-sm font-black transition-all"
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
