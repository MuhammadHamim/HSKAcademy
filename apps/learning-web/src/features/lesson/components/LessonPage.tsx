import { Link, useLoaderData } from "react-router";
import {
  BookOpenText,
  Brain,
  Languages,
  LibraryBig,
  PenSquare,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import type { LessonLoaderData } from "./lesson.types";
import { LessonHeader } from "./LessonHeader";
import { VocabularyTab } from "./VocabularyTab";
import { ReadingTab } from "./ReadingTab";
import { GrammarTab } from "./GrammarTab";
import { CharactersTab } from "./CharactersTab";
import { CultureTab } from "./CultureTab";
import { FlashcardsTab } from "./FlashcardsTab";
import { ExercisesTab } from "./ExercisesTab";
import { useLessonProgress } from "../hooks/useLessonProgress";

const STANDARD_TABS = [
  {
    key: "vocabulary",
    label: "Vocabulary",
    icon: LibraryBig,
    tone: "from-rose-50 to-orange-50",
  },
  {
    key: "reading",
    label: "Reading",
    icon: BookOpenText,
    tone: "from-amber-50 to-orange-50",
  },
  {
    key: "grammar",
    label: "Grammar",
    icon: Languages,
    tone: "from-teal-50 to-cyan-50",
  },
  {
    key: "characters",
    label: "Characters",
    icon: PenSquare,
    tone: "from-fuchsia-50 to-rose-50",
  },
  {
    key: "culture",
    label: "Culture",
    icon: Sparkles,
    tone: "from-violet-50 to-indigo-50",
  },
  {
    key: "flashcards",
    label: "Flashcards",
    icon: Brain,
    tone: "from-emerald-50 to-teal-50",
  },
  {
    key: "exercises",
    label: "Exercises",
    icon: PenSquare,
    tone: "from-sky-50 to-cyan-50",
  },
] as const;

type StandardTabItem = (typeof STANDARD_TABS)[number];

function LessonTabButton({
  tab,
  active,
  onClick,
}: {
  tab: StandardTabItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = tab.icon as LucideIcon;

  return (
    <button
      type="button"
      className={[
        "group relative inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold transition-all duration-200 cursor-pointer",
        active
          ? "border-red-300 bg-linear-to-r from-red-100 to-orange-100 text-red-800 ring-2 ring-red-200 shadow-sm"
          : `border-stone-200 bg-linear-to-r ${tab.tone} text-stone-700 hover:-translate-y-0.5 hover:border-red-200 hover:text-red-700`,
      ].join(" ")}
      onClick={onClick}
    >
      <Icon size={14} aria-hidden />
      {tab.label}
      {active ? (
        <span className="absolute inset-x-1 -bottom-1.5 h-0.5 rounded-md bg-red-500" />
      ) : null}
    </button>
  );
}

export function LessonPage() {
  const data = useLoaderData() as LessonLoaderData;
  const { activeStandardTab, setActiveStandardTab } =
    useLessonPreferencesStore();

  const progress = useLessonProgress({
    courseId: data.course._id,
    lessonId: data.lesson._id,
    activeStandardTab,
  });

  return (
    <div className="grid gap-5">
      <LessonHeader
        course={data.course}
        lesson={data.lesson}
        progress={progress}
      />

      <section className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-black tracking-tight text-stone-900">
            Jump to lesson
          </h2>
          <span className="inline-flex rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
            {data.lessons.length} lessons
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-stone-600">Jump to lesson:</span>
          {data.lessons.map((lesson) => (
            <Link
              key={lesson._id}
              className={[
                "inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5",
                lesson._id === data.lesson._id
                  ? "border-red-300 bg-red-100 text-red-800 ring-2 ring-red-200"
                  : "border-stone-200 bg-white text-stone-700 hover:border-red-200 hover:bg-red-50/70 hover:text-red-700",
              ].join(" ")}
              to={`/course/${data.course.slug}/lesson/${lesson.order}`}
            >
              {lesson.order}
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-2 rounded-md border border-stone-200/80 bg-linear-to-r from-white via-amber-50/50 to-rose-50/50 p-3 shadow-sm">
        {STANDARD_TABS.map((tab) => (
          <LessonTabButton
            key={tab.key}
            tab={tab}
            active={activeStandardTab === tab.key}
            onClick={() => setActiveStandardTab(tab.key)}
          />
        ))}
      </div>

      {activeStandardTab === "vocabulary" ? (
        <VocabularyTab vocabulary={data.vocabulary} />
      ) : null}
      {activeStandardTab === "reading" ? (
        <ReadingTab readings={data.readings} />
      ) : null}
      {activeStandardTab === "grammar" ? (
        <GrammarTab grammar={data.grammar} />
      ) : null}
      {activeStandardTab === "characters" ? (
        <CharactersTab characters={data.characters} />
      ) : null}
      {activeStandardTab === "culture" ? (
        <CultureTab culture={data.culture} />
      ) : null}
      {activeStandardTab === "flashcards" ? (
        <FlashcardsTab
          vocabulary={data.vocabulary}
          courseId={data.course._id}
          lessonId={data.lesson._id}
        />
      ) : null}
      {activeStandardTab === "exercises" ? (
        <ExercisesTab
          exercises={data.exercises}
          courseId={data.course._id}
          lessonId={data.lesson._id}
        />
      ) : null}
    </div>
  );
}
