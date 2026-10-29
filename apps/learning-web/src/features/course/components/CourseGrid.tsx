import { type FocusEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import { gsap } from "gsap";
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
import { prefersReducedMotion } from "@/lib/motion";
import { preloadLearningRoute } from "@/Route/route-preload";

type CourseGridProps = {
  courses: ICourse[];
  premiumStyle?: boolean;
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

const MAX_CARD_ROTATION = 6;
const CARD_IDLE_SHADOW = "0 16px 30px rgba(15,23,42,0.2)";
const CARD_HOVER_SHADOW = "0 34px 60px rgba(15,23,42,0.34)";
const HOVER_MEDIA_QUERY = "(hover: hover) and (pointer: fine)";

type MotionSetter = ReturnType<typeof gsap.quickTo>;

type CardMotionControllers = {
  liftY: MotionSetter;
  scale: MotionSetter;
  rotateX: MotionSetter;
  rotateY: MotionSetter;
  contentX: MotionSetter | null;
  contentY: MotionSetter | null;
  metaX: MotionSetter | null;
  metaY: MotionSetter | null;
  arrowX: MotionSetter | null;
  iconX: MotionSetter | null;
  iconY: MotionSetter | null;
  iconRotate: MotionSetter | null;
  iconScale: MotionSetter | null;
};

const cardMotionControllers = new WeakMap<
  HTMLAnchorElement,
  CardMotionControllers
>();

function getCardMotionElements(card: HTMLAnchorElement): {
  content: HTMLDivElement | null;
  meta: HTMLDivElement | null;
  arrow: HTMLSpanElement | null;
  icon: HTMLDivElement | null;
} {
  return {
    content: card.querySelector<HTMLDivElement>("[data-course-content]"),
    meta: card.querySelector<HTMLDivElement>("[data-course-meta]"),
    arrow: card.querySelector<HTMLSpanElement>("[data-course-arrow]"),
    icon: card.querySelector<HTMLDivElement>("[data-course-icon]"),
  };
}

function supportsHoverMotion(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return window.matchMedia(HOVER_MEDIA_QUERY).matches;
}

function shouldAnimateHoverPointer(
  event: PointerEvent<HTMLAnchorElement>,
): boolean {
  if (prefersReducedMotion()) {
    return false;
  }

  if (event.pointerType === "touch") {
    return false;
  }

  return supportsHoverMotion();
}

function getOrCreateCardMotionControllers(
  card: HTMLAnchorElement,
): CardMotionControllers {
  const cached = cardMotionControllers.get(card);
  if (cached) {
    return cached;
  }

  const { content, meta, arrow, icon } = getCardMotionElements(card);

  gsap.set(card, {
    transformPerspective: 1000,
    transformOrigin: "center",
    transformStyle: "preserve-3d",
  });

  if (content || meta || icon) {
    gsap.set([content, meta, icon].filter(Boolean), {
      transformOrigin: "center",
      transformStyle: "preserve-3d",
    });
  }

  if (icon) {
    gsap.set(icon, {
      transformOrigin: "center",
    });
  }

  const controllers: CardMotionControllers = {
    liftY: gsap.quickTo(card, "y", {
      duration: 0.34,
      ease: "power3.out",
    }),
    scale: gsap.quickTo(card, "scale", {
      duration: 0.34,
      ease: "power3.out",
    }),
    rotateX: gsap.quickTo(card, "rotateX", {
      duration: 0.32,
      ease: "power3.out",
    }),
    rotateY: gsap.quickTo(card, "rotateY", {
      duration: 0.32,
      ease: "power3.out",
    }),
    contentX: content
      ? gsap.quickTo(content, "x", {
          duration: 0.3,
          ease: "power2.out",
        })
      : null,
    contentY: content
      ? gsap.quickTo(content, "y", {
          duration: 0.3,
          ease: "power2.out",
        })
      : null,
    metaX: meta
      ? gsap.quickTo(meta, "x", {
          duration: 0.3,
          ease: "power2.out",
        })
      : null,
    metaY: meta
      ? gsap.quickTo(meta, "y", {
          duration: 0.3,
          ease: "power2.out",
        })
      : null,
    arrowX: arrow
      ? gsap.quickTo(arrow, "x", {
          duration: 0.28,
          ease: "power2.out",
        })
      : null,
    iconX: icon
      ? gsap.quickTo(icon, "x", {
          duration: 0.26,
          ease: "power2.out",
        })
      : null,
    iconY: icon
      ? gsap.quickTo(icon, "y", {
          duration: 0.26,
          ease: "power2.out",
        })
      : null,
    iconRotate: icon
      ? gsap.quickTo(icon, "rotate", {
          duration: 0.28,
          ease: "power2.out",
        })
      : null,
    iconScale: icon
      ? gsap.quickTo(icon, "scale", {
          duration: 0.28,
          ease: "power2.out",
        })
      : null,
  };

  cardMotionControllers.set(card, controllers);
  return controllers;
}

function engageCard(card: HTMLAnchorElement): void {
  if (prefersReducedMotion()) {
    return;
  }

  const controllers = getOrCreateCardMotionControllers(card);
  const { icon } = getCardMotionElements(card);

  controllers.liftY(-9);
  controllers.scale(1.02);
  controllers.contentY?.(-2);
  controllers.metaY?.(2);
  controllers.arrowX?.(5);

  gsap.to(card, {
    boxShadow: CARD_HOVER_SHADOW,
    filter: "saturate(1.06) brightness(1.02)",
    duration: 0.42,
    ease: "power3.out",
  });

  if (icon) {
    controllers.iconY?.(-8);
    controllers.iconScale?.(1.08);
    controllers.iconRotate?.(2.5);
  }
}

function handleCardPointerMove(event: PointerEvent<HTMLAnchorElement>): void {
  if (!shouldAnimateHoverPointer(event)) {
    return;
  }

  const card = event.currentTarget;
  const controllers = getOrCreateCardMotionControllers(card);
  const bounds = card.getBoundingClientRect();
  const relativeX = (event.clientX - bounds.left) / bounds.width;
  const relativeY = (event.clientY - bounds.top) / bounds.height;

  controllers.liftY(-9);
  controllers.scale(1.02);
  controllers.rotateY((relativeX - 0.5) * (MAX_CARD_ROTATION * 2));
  controllers.rotateX((0.5 - relativeY) * (MAX_CARD_ROTATION * 1.45));
  controllers.contentX?.((relativeX - 0.5) * 3.2);
  controllers.contentY?.(-2 + (0.5 - relativeY) * 2.2);
  controllers.metaX?.((relativeX - 0.5) * 2.4);
  controllers.metaY?.(2 + (relativeY - 0.5) * 2.4);
  controllers.arrowX?.(5 + (relativeX - 0.5) * 2.5);
  controllers.iconX?.((relativeX - 0.5) * 6.5);
  controllers.iconY?.(-8 + (0.5 - relativeY) * 5);
  controllers.iconRotate?.((relativeX - 0.5) * 11);
}

function resetCardTransform(card: HTMLAnchorElement): void {
  if (prefersReducedMotion()) {
    return;
  }

  const controllers = getOrCreateCardMotionControllers(card);

  controllers.liftY(0);
  controllers.scale(1);
  controllers.rotateX(0);
  controllers.rotateY(0);
  controllers.contentX?.(0);
  controllers.contentY?.(0);
  controllers.metaX?.(0);
  controllers.metaY?.(0);
  controllers.arrowX?.(0);
  controllers.iconX?.(0);
  controllers.iconY?.(0);
  controllers.iconRotate?.(0);
  controllers.iconScale?.(1);

  gsap.to(card, {
    boxShadow: CARD_IDLE_SHADOW,
    filter: "saturate(1) brightness(1)",
    duration: 0.38,
    ease: "power3.out",
  });
}

function handleCardPointerEnter(event: PointerEvent<HTMLAnchorElement>): void {
  if (!shouldAnimateHoverPointer(event)) {
    return;
  }

  engageCard(event.currentTarget);
}

function handleCardFocus(event: FocusEvent<HTMLAnchorElement>): void {
  engageCard(event.currentTarget);
}

function handleCardPointerLeave(event: PointerEvent<HTMLAnchorElement>): void {
  if (prefersReducedMotion()) {
    return;
  }

  resetCardTransform(event.currentTarget);
}

function handleCardBlur(event: FocusEvent<HTMLAnchorElement>): void {
  resetCardTransform(event.currentTarget);
}

function handleCardPointerDown(event: PointerEvent<HTMLAnchorElement>): void {
  if (prefersReducedMotion() || event.pointerType !== "touch") {
    return;
  }

  gsap.to(event.currentTarget, {
    scale: 0.985,
    duration: 0.12,
    ease: "power2.out",
  });
}

function handleCardPointerUp(event: PointerEvent<HTMLAnchorElement>): void {
  if (prefersReducedMotion() || event.pointerType !== "touch") {
    return;
  }

  gsap.to(event.currentTarget, {
    scale: 1,
    duration: 0.2,
    ease: "power2.out",
  });
}

export function CourseGrid({ courses, premiumStyle = false }: CourseGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((course, index) => {
        const visual = COURSE_VISUALS[course.level] ?? FALLBACK_VISUAL;
        const Icon = visual.icon;

        return (
          <Link
            key={course._id}
            to={`/course/${course.slug}`}
            reloadDocument
            onPointerEnter={(event) => {
              preloadLearningRoute(`/course/${course.slug}`);
              handleCardPointerEnter(event);
            }}
            onFocus={(event) => {
              preloadLearningRoute(`/course/${course.slug}`);
              handleCardFocus(event);
            }}
            onPointerMove={handleCardPointerMove}
            onPointerLeave={handleCardPointerLeave}
            onPointerDown={handleCardPointerDown}
            onPointerUp={handleCardPointerUp}
            onPointerCancel={(event) => {
              handleCardPointerUp(event);
              handleCardPointerLeave(event);
            }}
            onBlur={handleCardBlur}
            data-scroll-motion
            data-scroll-delay={String((index % 3) * 0.04)}
            className={[
              "relative isolate grid min-h-77.5 grid-rows-[auto_1fr_auto_auto] gap-3 overflow-hidden rounded-md border p-5 text-white transition-[box-shadow,filter] duration-300",
              premiumStyle
                ? "border-amber-200/80 bg-linear-to-br from-slate-950 via-indigo-950 to-amber-950 ring-1 ring-amber-300/50 dark:border-amber-300/50 dark:ring-amber-200/40"
                : `border-white/20 dark:border-white/10 ${COURSE_TONES[course.level] ?? "bg-slate-500 dark:bg-slate-600"}`,
            ].join(" ")}
            style={{
              willChange: "transform, box-shadow",
              boxShadow: CARD_IDLE_SHADOW,
              transformStyle: "preserve-3d",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-md border border-white/30 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                HSK {course.level}
              </span>
              {premiumStyle ? <span className="rounded-md border border-amber-200/70 bg-amber-200/15 px-2.5 py-1 text-[11px] font-black uppercase tracking-widest text-amber-100">Premium · HSK 3.0</span> : null}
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

            <div data-course-content className="grid content-start gap-1">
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
              data-course-icon
              className="grid place-items-center text-white/30 transition-colors duration-300"
              aria-hidden
            >
              <Icon size={72} strokeWidth={1.5} />
            </div>

            <div
              data-course-meta
              className="flex items-center justify-between gap-2"
            >
              <span className="inline-flex rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
                {visual.words}
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">
                  Track {course.order}
                </span>
                <span
                  data-course-arrow
                  className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white"
                >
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
