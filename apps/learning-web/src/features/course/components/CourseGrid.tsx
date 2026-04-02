import { Link } from "react-router";
import {
  Award,
  BookOpenText,
  Flame,
  GraduationCap,
  Landmark,
  Plane,
  type LucideIcon,
} from "lucide-react";
import type { ICourse } from "@repo/types";
import { preloadLearningRoute } from "@/Route/route-preload";

type CourseGridProps = {
  courses: ICourse[];
};

const COURSE_TONES = [
  "from-teal-500 to-cyan-500",
  "from-orange-500 to-rose-500",
  "from-amber-500 to-orange-500",
  "from-fuchsia-500 to-rose-500",
];

type CourseVisualMeta = {
  stage: string;
  subtitle: string;
  words: string;
  icon: LucideIcon;
};

const COURSE_VISUALS: Record<number, CourseVisualMeta> = {
  1: {
    stage: "BEGINNER",
    subtitle: "Beginner Level",
    words: "300 Words",
    icon: Landmark,
  },
  2: {
    stage: "BASIC",
    subtitle: "Elementary Level",
    words: "300 Words",
    icon: GraduationCap,
  },
  3: {
    stage: "INTERMEDIATE",
    subtitle: "Intermediate Level",
    words: "600 Words",
    icon: BookOpenText,
  },
  4: {
    stage: "ADVANCED",
    subtitle: "Upper Intermediate",
    words: "1200 Words",
    icon: Flame,
  },
  5: {
    stage: "FLUENT",
    subtitle: "Fluent Level",
    words: "2500 Words",
    icon: Plane,
  },
  6: {
    stage: "NATIVE",
    subtitle: "Native Range",
    words: "5000+ Words",
    icon: Award,
  },
};

const FALLBACK_VISUAL: CourseVisualMeta = {
  stage: "ADVANCED",
  subtitle: "Extended Track",
  words: "5000+ Words",
  icon: Award,
};

export function CourseGrid({ courses }: CourseGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course, index) => {
        const visual = COURSE_VISUALS[course.level] ?? FALLBACK_VISUAL;
        const Icon = visual.icon;

        return (
          <Link
            key={course._id}
            to={`/course/${course.slug}`}
            onMouseEnter={() => {
              preloadLearningRoute(`/course/${course.slug}`);
            }}
            onFocus={() => {
              preloadLearningRoute(`/course/${course.slug}`);
            }}
            className={[
              "group relative isolate grid min-h-[310px] grid-rows-[auto_1fr_auto_auto] gap-3 overflow-hidden rounded-md border border-white/35 bg-gradient-to-br p-5 text-white shadow-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-xl",
              COURSE_TONES[index % COURSE_TONES.length],
            ].join(" ")}
          >
            <span className="pointer-events-none absolute -right-7 -bottom-8 h-28 w-28 rounded-md bg-white/15" />

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-md border border-white/45 bg-black/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
                HSK {course.level}
              </span>
              <span
                className={[
                  "inline-flex rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]",
                  course.isPublished
                    ? "border-white/45 bg-white/20"
                    : "border-white/35 bg-black/20",
                ].join(" ")}
              >
                {course.isPublished ? "ACTIVE" : "DRAFT"}
              </span>
            </div>

            <div className="grid content-start gap-1">
              <h3 className="text-2xl font-black leading-tight tracking-tight">
                {course.titleEn}
              </h3>
              <p className="text-lg font-semibold leading-tight text-white/95">
                {course.titleZh}
              </p>
              <p className="text-xs uppercase tracking-[0.14em] text-white/85">
                {course.titlePinyin}
              </p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-white/90">
                {visual.stage} / {visual.subtitle}
              </p>
            </div>

            <div className="grid place-items-center text-white/90" aria-hidden>
              <Icon size={58} strokeWidth={1.8} />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-md border border-white/40 bg-white/20 px-2.5 py-1 text-xs font-semibold">
                {visual.words}
              </span>
              <span className="inline-flex rounded-md border border-white/45 bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em]">
                Track {course.order}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
