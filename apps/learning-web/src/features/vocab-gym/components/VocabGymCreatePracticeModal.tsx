import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type {
  ID,
  VocabGymFlashDirection,
  VocabGymLessonSelectionMode,
} from "@repo/types";

type CourseOption = {
  id: ID;
  label: string;
};

type LessonOption = {
  id: ID;
  courseId: ID;
  label: string;
  order: number;
};

export type CreateVocabGymPracticeInput = {
  targetCount: number;
  courseIds: ID[];
  lessonSelectionMode: VocabGymLessonSelectionMode;
  lessonIds: ID[];
  lessonRangeStartId?: ID | null;
  lessonRangeEndId?: ID | null;
  direction: VocabGymFlashDirection;
};

type VocabGymCreatePracticeModalProps = {
  open: boolean;
  busy?: boolean;
  courseOptions: CourseOption[];
  lessonOptions: LessonOption[];
  onClose: () => void;
  onCreate: (input: CreateVocabGymPracticeInput) => Promise<void>;
};

function toggleSelection(current: ID[], itemId: ID): ID[] {
  if (current.includes(itemId)) {
    return current.filter((entry) => entry !== itemId);
  }

  return [...current, itemId];
}

function uniqueIds(values: ID[]): ID[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  );
}

const DEFAULT_DRAFT: CreateVocabGymPracticeInput = {
  targetCount: 20,
  courseIds: [],
  lessonSelectionMode: "all",
  lessonIds: [],
  lessonRangeStartId: null,
  lessonRangeEndId: null,
  direction: "zh-en",
};

function compactLessonOptionLabel(label: string): string {
  const cleanLabel = label.trim();
  if (!cleanLabel) {
    return "Lesson";
  }

  const sections = cleanLabel.split(":");
  const prefix = sections[0]?.trim() ?? cleanLabel;
  const title = sections.slice(1).join(":").trim();

  if (!title) {
    return prefix;
  }

  const maxChars = 28;
  const shortTitle =
    title.length > maxChars ? `${title.slice(0, maxChars - 1)}…` : title;

  return `${prefix}: ${shortTitle}`;
}

export function VocabGymCreatePracticeModal({
  open,
  busy = false,
  courseOptions,
  lessonOptions,
  onClose,
  onCreate,
}: VocabGymCreatePracticeModalProps) {
  const [draft, setDraft] =
    useState<CreateVocabGymPracticeInput>(DEFAULT_DRAFT);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!open) {
      return;
    }

    setDraft(DEFAULT_DRAFT);
    setLocalError("");
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const selectedCourses = uniqueIds(draft.courseIds);

  const availableLessons = useMemo(() => {
    if (selectedCourses.length < 1) {
      return [];
    }

    const selectedSet = new Set(selectedCourses);
    return lessonOptions.filter((lesson) => selectedSet.has(lesson.courseId));
  }, [lessonOptions, selectedCourses]);

  const createDisabled = busy;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (createDisabled) {
      return;
    }

    if (selectedCourses.length < 1) {
      setLocalError("Select at least one course.");
      return;
    }

    if (
      draft.lessonSelectionMode === "single" &&
      draft.lessonIds.length !== 1
    ) {
      setLocalError("Choose one lesson for single lesson mode.");
      return;
    }

    if (
      draft.lessonSelectionMode === "multiple" &&
      uniqueIds(draft.lessonIds).length < 1
    ) {
      setLocalError("Choose one or more lessons for multiple lesson mode.");
      return;
    }

    if (draft.lessonSelectionMode === "range") {
      const fromId = draft.lessonRangeStartId?.trim() ?? "";
      const toId = draft.lessonRangeEndId?.trim() ?? "";
      if (!fromId || !toId) {
        setLocalError("Choose both start and end lessons for range mode.");
        return;
      }
    }

    setLocalError("");

    await onCreate({
      ...draft,
      targetCount: Math.min(120, Math.max(1, Math.trunc(draft.targetCount))),
      courseIds: selectedCourses,
      lessonIds: uniqueIds(draft.lessonIds),
      lessonRangeStartId: draft.lessonRangeStartId?.trim() || null,
      lessonRangeEndId: draft.lessonRangeEndId?.trim() || null,
    });
  };

  if (!open) {
    return null;
  }

  if (typeof document === "undefined") {
    return null;
  }

  const modalContent = (
    <div className="fixed inset-0 z-500 flex items-center justify-center bg-black/55 p-2 backdrop-blur-[1px] sm:p-4 md:p-6">
      <article
        role="dialog"
        aria-modal="true"
        aria-label="Create practice"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-border bg-card p-3 shadow-xl sm:max-h-[calc(100dvh-2rem)] sm:p-4 md:max-h-[calc(100dvh-3rem)] md:p-5"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Vocab Gym
            </p>
            <h2 className="text-lg font-semibold text-foreground">
              Create practice
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick target size, courses, lesson scope, and flashcard direction.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Close create practice modal"
          >
            <X size={16} aria-hidden />
          </button>
        </header>

        <form
          className="mt-3 flex min-h-0 flex-1 flex-col gap-3 sm:mt-4 sm:gap-4"
          onSubmit={submit}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto pr-0.5 sm:space-y-4 sm:pr-1">
            <section className="grid gap-3 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm text-foreground">
                Vocabulary count
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={draft.targetCount}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    setDraft((current) => ({
                      ...current,
                      targetCount: Number.isFinite(parsed)
                        ? Math.min(120, Math.max(1, parsed))
                        : 20,
                    }));
                  }}
                  className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                  disabled={busy}
                />
              </label>

              <label className="grid gap-1 text-sm text-foreground">
                Direction
                <select
                  value={draft.direction}
                  onChange={(event) => {
                    setDraft((current) => ({
                      ...current,
                      direction: event.target.value as VocabGymFlashDirection,
                    }));
                  }}
                  className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                  disabled={busy}
                >
                  <option value="zh-en">Chinese to English</option>
                  <option value="en-zh">English to Chinese</option>
                  <option value="pinyin-zh">Pinyin to Chinese</option>
                </select>
              </label>
            </section>

            <section className="min-w-0 rounded-md border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Courses
              </p>
              <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {courseOptions.map((course) => {
                  const selected = selectedCourses.includes(course.id);

                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => {
                        setDraft((current) => ({
                          ...current,
                          courseIds: toggleSelection(
                            current.courseIds,
                            course.id,
                          ),
                        }));
                      }}
                      disabled={busy}
                      className={[
                        "h-9 rounded-md border px-3 text-sm font-semibold transition",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:border-primary/30 hover:bg-primary/10 hover:text-primary",
                      ].join(" ")}
                    >
                      {course.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="min-w-0 rounded-md border border-border bg-muted/20 p-3">
              <label className="grid gap-1 text-sm text-foreground sm:max-w-xs">
                Lesson scope
                <select
                  value={draft.lessonSelectionMode}
                  onChange={(event) => {
                    const mode = event.target
                      .value as VocabGymLessonSelectionMode;
                    setDraft((current) => ({
                      ...current,
                      lessonSelectionMode: mode,
                      lessonIds:
                        mode === "single"
                          ? current.lessonIds.slice(0, 1)
                          : current.lessonIds,
                    }));
                  }}
                  className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                  disabled={busy}
                >
                  <option value="all">All lessons in selected courses</option>
                  <option value="single">Single lesson</option>
                  <option value="multiple">Multiple lessons</option>
                  <option value="range">Lesson range</option>
                </select>
              </label>

              {availableLessons.length < 1 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Select at least one course to load lesson options.
                </p>
              ) : null}

              {draft.lessonSelectionMode === "single" ? (
                <label className="mt-3 grid gap-1 text-sm text-foreground sm:max-w-md">
                  Lesson
                  <select
                    value={draft.lessonIds[0] ?? ""}
                    onChange={(event) => {
                      const lessonId = event.target.value;
                      setDraft((current) => ({
                        ...current,
                        lessonIds: lessonId ? [lessonId] : [],
                      }));
                    }}
                    className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                    disabled={busy || availableLessons.length < 1}
                  >
                    <option value="">Choose one lesson</option>
                    {availableLessons.map((lesson) => (
                      <option key={lesson.id} value={lesson.id}>
                        {compactLessonOptionLabel(lesson.label)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {draft.lessonSelectionMode === "multiple" ? (
                <div className="mt-3 max-h-56 overflow-x-hidden overflow-y-auto pr-1">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {availableLessons.map((lesson) => {
                      const selected = draft.lessonIds.includes(lesson.id);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => {
                            setDraft((current) => ({
                              ...current,
                              lessonIds: toggleSelection(
                                current.lessonIds,
                                lesson.id,
                              ),
                            }));
                          }}
                          disabled={busy}
                          className={[
                            "min-w-0 rounded-md border px-3 py-2 text-left text-sm font-semibold leading-snug wrap-break-word transition",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:border-primary/30 hover:bg-primary/10 hover:text-primary",
                          ].join(" ")}
                        >
                          {lesson.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {draft.lessonSelectionMode === "range" ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="grid min-w-0 gap-1 text-sm text-foreground">
                    Start lesson
                    <select
                      value={draft.lessonRangeStartId ?? ""}
                      onChange={(event) => {
                        setDraft((current) => ({
                          ...current,
                          lessonRangeStartId: event.target.value || null,
                        }));
                      }}
                      className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                      disabled={busy || availableLessons.length < 1}
                    >
                      <option value="">Choose start lesson</option>
                      {availableLessons.map((lesson) => (
                        <option
                          key={`range-start-${lesson.id}`}
                          value={lesson.id}
                        >
                          {compactLessonOptionLabel(lesson.label)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="grid min-w-0 gap-1 text-sm text-foreground">
                    End lesson
                    <select
                      value={draft.lessonRangeEndId ?? ""}
                      onChange={(event) => {
                        setDraft((current) => ({
                          ...current,
                          lessonRangeEndId: event.target.value || null,
                        }));
                      }}
                      className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 pr-8 text-sm text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
                      disabled={busy || availableLessons.length < 1}
                    >
                      <option value="">Choose end lesson</option>
                      {availableLessons.map((lesson) => (
                        <option
                          key={`range-end-${lesson.id}`}
                          value={lesson.id}
                        >
                          {compactLessonOptionLabel(lesson.label)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}
            </section>

            {localError ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {localError}
              </p>
            ) : null}
          </div>

          <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border pt-3 pb-[max(0px,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Saving..." : "Create practice"}
            </button>
          </footer>
        </form>
      </article>
    </div>
  );

  return createPortal(modalContent, document.body);
}
