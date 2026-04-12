import { Link } from "react-router";
import {
  Award,
  BookOpenText,
  Flame,
  GraduationCap,
  Landmark,
  Plane,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import type { ICourse } from "@repo/types";
import { toLowercasePinyin } from "@/lib/pinyin";
import { preloadLearningRoute } from "@/Route/route-preload";

type CourseGridProps = {
  courses: ICourse[];
};

const COURSE_TONES: Record<number, string> = {
  1: "bg-emerald-500 dark:bg-emerald-600",
  2: "bg-sky-500 dark:bg-sky-600",
  3: "bg-orange-500 dark:bg-orange-600",
  4: "bg-indigo-500 dark:bg-indigo-600",
  5: "bg-violet-600 dark:bg-violet-700",
  6: "bg-slate-800 dark:bg-slate-900",
};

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
    words: "150 Words",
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
              "group relative isolate grid min-h-77.5 grid-rows-[auto_1fr_auto_auto] gap-3 overflow-hidden rounded-md border border-white/20 p-5 text-white shadow-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:shadow-[0_20px_40px_rgba(0,0,0,0.5)]",
              COURSE_TONES[course.level] ?? "bg-slate-500 dark:bg-slate-600",
            ].join(" ")}
          >
            <span className="pointer-events-none absolute -right-4 -bottom-4 h-28 w-28 rounded-tl-3xl bg-white/10 blur-xl transition-all group-hover:bg-white/20" />

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-md border border-white/30 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                HSK {course.level}
              </span>
              <span
                className={[
                  "inline-flex rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-widest transition-colors",
                  course.isPublished
                    ? "border-white/30 bg-white/10 text-white"
                    : "border-white/20 bg-black/10 text-white/90",
                ].join(" ")}
              >
                {course.isPublished ? "ACTIVE" : "DRAFT"}
              </span>
            </div>

            <div className="grid content-start gap-1">
              <h3 className="text-2xl font-black leading-tight tracking-tight text-white">
                {course.titleEn}
              </h3>
              <p className="text-lg font-semibold leading-tight text-white">
                {course.titleZh}
              </p>
              <p className="text-xs lowercase tracking-[0.14em] text-white/90">
                {toLowercasePinyin(course.titlePinyin)}
              </p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-white/95">
                {visual.stage} / {visual.subtitle}
              </p>
            </div>

            <div
              className="grid place-items-center text-white/20 transition-all group-hover:text-white/40 group-hover:scale-110"
              aria-hidden
            >
              <Icon size={72} strokeWidth={1.5} />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
                {visual.words}
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                  Track {course.order}
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white transition-transform group-hover:translate-x-1">
                  <ArrowRight size={14} strokeWidth={2.5} />
                </span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
