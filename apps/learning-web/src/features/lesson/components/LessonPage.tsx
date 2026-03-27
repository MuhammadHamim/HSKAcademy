import { Link, useLoaderData } from "react-router";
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
import { WorkbookContent } from "./WorkbookContent";
import { useLessonProgress } from "../hooks/useLessonProgress";

const STANDARD_TABS = [
  { key: "vocabulary", label: "Vocabulary" },
  { key: "reading", label: "Reading" },
  { key: "grammar", label: "Grammar" },
  { key: "characters", label: "Characters" },
  { key: "culture", label: "Culture" },
  { key: "flashcards", label: "Flashcards" },
  { key: "exercises", label: "Exercises" },
] as const;

const WORKBOOK_TABS = [
  { key: "listening", label: "Listening" },
  { key: "reading", label: "Reading" },
  { key: "writing", label: "Writing" },
] as const;

export function LessonPage() {
  const data = useLoaderData() as LessonLoaderData;
  const {
    activeScope,
    activeStandardTab,
    activeWorkbookTab,
    setActiveStandardTab,
    setActiveWorkbookTab,
  } = useLessonPreferencesStore();

  const progress = useLessonProgress({
    courseId: data.course._id,
    lessonId: data.lesson._id,
    activeScope,
    activeStandardTab,
  });

  return (
    <div className="lesson-shell">
      <LessonHeader
        course={data.course}
        lesson={data.lesson}
        progress={progress}
      />

      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <div className="toolbar">
          <span>Jump to lesson:</span>
          {data.lessons.map((lesson) => (
            <Link
              key={lesson._id}
              className={`tab ${lesson._id === data.lesson._id ? "active" : ""}`}
              to={`/course/${data.course.slug}/lesson/${lesson.order}`}
            >
              {lesson.order}
            </Link>
          ))}
        </div>
      </div>

      {activeScope === "standard" ? (
        <>
          <div className="tabbar">
            {STANDARD_TABS.map((tab) => (
              <button
                type="button"
                key={tab.key}
                className={`tab ${activeStandardTab === tab.key ? "active" : ""}`}
                onClick={() => setActiveStandardTab(tab.key)}
              >
                {tab.label}
              </button>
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
        </>
      ) : (
        <>
          <div className="tabbar">
            {WORKBOOK_TABS.map((tab) => (
              <button
                type="button"
                key={tab.key}
                className={`tab ${activeWorkbookTab === tab.key ? "active" : ""}`}
                onClick={() => setActiveWorkbookTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeWorkbookTab === "listening" ? (
            <WorkbookContent
              tab="listening"
              readings={data.readings}
              vocabulary={data.vocabulary}
              grammar={data.grammar}
            />
          ) : null}
          {activeWorkbookTab === "reading" ? (
            <WorkbookContent
              tab="reading"
              readings={data.readings}
              vocabulary={data.vocabulary}
              grammar={data.grammar}
            />
          ) : null}
          {activeWorkbookTab === "writing" ? (
            <WorkbookContent
              tab="writing"
              readings={data.readings}
              vocabulary={data.vocabulary}
              grammar={data.grammar}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
