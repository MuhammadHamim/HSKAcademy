import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { ComingSoon } from "@/components/ComingSoon";
import {
  useUpdateUserProgress,
  useUserProgress,
  useVocabularies,
} from "@/hooks/useFirestore";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export default function VocabularyListPage() {
  const { lessonId: lessonIdParam } = useParams();
  const lessonId = normalizeString(lessonIdParam);

  const { isAuthenticated, firebaseUser } = useAuth();

  const vocabularyQuery = useVocabularies(lessonId);
  const progressQuery = useUserProgress(firebaseUser?.uid ?? "");
  const {
    updateUserProgress,
    isSaving,
    error: updateError,
  } = useUpdateUserProgress();

  const activeCourseId =
    vocabularyQuery.data[0]?.course ?? progressQuery.data[0]?.course ?? "";

  const activeProgressRecord = useMemo(() => {
    if (!activeCourseId) {
      return progressQuery.data[0];
    }

    return (
      progressQuery.data.find((entry) => entry.course === activeCourseId) ??
      progressQuery.data[0]
    );
  }, [activeCourseId, progressQuery.data]);

  const completedVocabularyIds = useMemo(() => {
    if (
      !lessonId ||
      !activeProgressRecord ||
      !isRecord(activeProgressRecord.lessons)
    ) {
      return new Set<string>();
    }

    const lessonProgressValue = activeProgressRecord.lessons[lessonId];
    if (!isRecord(lessonProgressValue)) {
      return new Set<string>();
    }

    const completedValue = lessonProgressValue.completedVocabularyIds;
    if (!Array.isArray(completedValue)) {
      return new Set<string>();
    }

    return new Set(
      completedValue
        .map((entry) => normalizeString(entry))
        .filter((entry) => Boolean(entry)),
    );
  }, [activeProgressRecord, lessonId]);

  const markVocabularyCompleted = async (vocabularyId: string) => {
    if (!firebaseUser || !lessonId || !activeCourseId) {
      return;
    }

    const normalizedVocabularyId = normalizeString(vocabularyId);
    if (!normalizedVocabularyId) {
      return;
    }

    const existingLessons = isRecord(activeProgressRecord?.lessons)
      ? activeProgressRecord.lessons
      : {};

    const existingLessonEntry = isRecord(existingLessons[lessonId])
      ? existingLessons[lessonId]
      : {};

    const existingCompletedValue = existingLessonEntry.completedVocabularyIds;
    const existingCompletedIds = Array.isArray(existingCompletedValue)
      ? existingCompletedValue
          .map((entry) => normalizeString(entry))
          .filter((entry) => Boolean(entry))
      : [];

    const nextCompletedIds = Array.from(
      new Set([...existingCompletedIds, normalizedVocabularyId]),
    );

    await updateUserProgress({
      userId: firebaseUser.uid,
      courseId: activeCourseId,
      patch: {
        lastVisitedLesson: lessonId,
        lessons: {
          ...existingLessons,
          [lessonId]: {
            ...existingLessonEntry,
            completedVocabularyIds: nextCompletedIds,
            updatedAt: new Date().toISOString(),
          },
        },
      },
    });
  };

  const shouldShowFirstLoad =
    vocabularyQuery.loading && vocabularyQuery.data.length === 0;

  return (
    <section className="space-y-4">
      <header
        className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm"
        data-motion-item
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          Realtime Vocabulary
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900">
          Instant Vocabulary Feed
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Lesson id:{" "}
          <span className="font-semibold text-stone-800">
            {lessonId || "missing"}
          </span>
        </p>

        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700">
            Source: {vocabularyQuery.fromCache ? "cache" : "server"}
          </span>
          <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700">
            Sync: {vocabularyQuery.syncing ? "syncing" : "live"}
          </span>
          <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700">
            Pending writes: {vocabularyQuery.hasPendingWrites ? "yes" : "no"}
          </span>
          <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700">
            Auth: {isAuthenticated ? "signed in" : "guest"}
          </span>
        </div>
      </header>

      {vocabularyQuery.error ? (
        <article
          className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          data-motion-item
        >
          {vocabularyQuery.error.message}
        </article>
      ) : null}

      {updateError ? (
        <article
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          data-motion-item
        >
          {updateError.message}
        </article>
      ) : null}

      {!lessonId ? (
        <article
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          data-motion-item
        >
          Missing lesson id. Open this page using{" "}
          <span className="font-semibold">
            /realtime/vocabulary/&lt;lessonId&gt;
          </span>
          .
        </article>
      ) : null}

      {shouldShowFirstLoad ? (
        <article
          className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm"
          data-motion-item
        >
          <p className="text-sm text-stone-600">
            Performing first load. After this, cached data renders instantly and
            syncs in the background.
          </p>
        </article>
      ) : (
        <article
          className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm"
          data-motion-item
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-stone-900">
              Vocabulary ({vocabularyQuery.data.length})
            </h2>
            {vocabularyQuery.syncing ? (
              <span className="text-xs text-stone-500">
                Refreshing from network...
              </span>
            ) : null}
          </div>

          <div className="space-y-2">
            {vocabularyQuery.data.map((vocabulary, index) => {
              const isCompleted = completedVocabularyIds.has(vocabulary._id);

              return (
                <div
                  key={vocabulary._id}
                  className="rounded-md border border-stone-200/80 bg-stone-50/70 p-3"
                  data-scroll-motion
                  data-scroll-delay={String((index % 4) * 0.04)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-stone-900">
                        {vocabulary.titleZh}
                      </p>
                      <p className="text-sm text-stone-700">
                        {vocabulary.pinyin} • {vocabulary.titleEn}
                      </p>
                    </div>

                    {isAuthenticated && activeCourseId ? (
                      <button
                        type="button"
                        className="rounded-md border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                        onClick={() => {
                          void markVocabularyCompleted(vocabulary._id);
                        }}
                        disabled={isSaving || isCompleted}
                      >
                        {isCompleted
                          ? "Completed"
                          : isSaving
                            ? "Saving..."
                            : "Mark Completed"}
                      </button>
                    ) : (
                      <span className="text-xs text-stone-500">
                        Login to sync progress
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {vocabularyQuery.data.length === 0 && !vocabularyQuery.loading ? (
              <ComingSoon title="Vocabulary updates are coming soon" description="Vocabulary for this lesson is being prepared." />
            ) : null}
          </div>
        </article>
      )}

      <footer className="text-sm text-stone-600" data-motion-item>
        <Link
          className="font-semibold text-red-700 hover:text-red-800"
          to="/courses"
        >
          Back to courses
        </Link>
      </footer>
    </section>
  );
}
