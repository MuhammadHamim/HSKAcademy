import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  IExercise,
  IGrammar,
  LessonCharacter,
  IReading,
  IVocabulary,
} from "@repo/types";
import {
  fetchLessonExercisesByLessonId as fetchLessonExercisesByLessonIdFromFirestore,
  fetchLessonCharactersByLessonId as fetchLessonCharactersByLessonIdFromFirestore,
  fetchLessonGrammarByLessonId as fetchLessonGrammarByLessonIdFromFirestore,
  fetchLessonReadingsByLessonId as fetchLessonReadingsByLessonIdFromFirestore,
  fetchLessonVocabularyByLessonId as fetchLessonVocabularyByLessonIdFromFirestore,
} from "@/features/lesson/services/firestore-lesson-content.service";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

type CacheEntry<T> = {
  data: T;
  updatedAt: number;
};

type CacheMap<T> = Map<string, CacheEntry<T>>;
type InflightMap<T> = Map<string, Promise<T>>;

type LessonQueryOptions<T> = {
  enabled?: boolean;
  staleTimeMs?: number;
  initialData?: T;
};

type LessonQueryResult<T> = {
  data: T | undefined;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<void>;
};

const vocabularyCache: CacheMap<IVocabulary[]> = new Map();
const vocabularyInflight: InflightMap<IVocabulary[]> = new Map();

const readingsCache: CacheMap<IReading[]> = new Map();
const readingsInflight: InflightMap<IReading[]> = new Map();

const grammarCache: CacheMap<IGrammar[]> = new Map();
const grammarInflight: InflightMap<IGrammar[]> = new Map();

const charactersCache: CacheMap<LessonCharacter[]> = new Map();
const charactersInflight: InflightMap<LessonCharacter[]> = new Map();

const exercisesCache: CacheMap<IExercise[]> = new Map();
const exercisesInflight: InflightMap<IExercise[]> = new Map();

function normalizeLessonId(lessonId: string): string {
  return lessonId.trim();
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
}

function getFreshCachedValue<T>(
  cache: CacheMap<T>,
  lessonId: string,
  staleTimeMs: number,
): T | undefined {
  const cached = cache.get(lessonId);
  if (!cached) {
    return undefined;
  }

  if (!isFresh(cached.updatedAt, staleTimeMs)) {
    return undefined;
  }

  return cached.data;
}

function getCachedValue<T>(
  cache: CacheMap<T>,
  lessonId: string,
): T | undefined {
  return cache.get(lessonId)?.data;
}

function setCachedValue<T>(cache: CacheMap<T>, lessonId: string, data: T): T {
  cache.set(lessonId, {
    data,
    updatedAt: Date.now(),
  });

  return data;
}

async function fetchLessonContentCached<T>(options: {
  lessonId: string;
  cache: CacheMap<T>;
  inflight: InflightMap<T>;
  fetcher: (lessonId: string) => Promise<T>;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<T> {
  const staleTimeMs = options.staleTimeMs ?? LESSON_CONTENT_QUERY_STALE_TIME_MS;
  const normalizedLessonId = normalizeLessonId(options.lessonId);

  if (!normalizedLessonId) {
    throw new Error("Lesson id is required.");
  }

  if (!options.force) {
    const cachedEntry = options.cache.get(normalizedLessonId);
    if (cachedEntry) {
      if (!isFresh(cachedEntry.updatedAt, staleTimeMs)) {
        const existingRefresh = options.inflight.get(normalizedLessonId);
        if (!existingRefresh) {
          const backgroundRefresh = options
            .fetcher(normalizedLessonId)
            .then((data) =>
              setCachedValue(options.cache, normalizedLessonId, data),
            )
            .finally(() => {
              options.inflight.delete(normalizedLessonId);
            });

          options.inflight.set(normalizedLessonId, backgroundRefresh);
          void backgroundRefresh.catch(() => {
            // Keep stale cache on transient refresh failures.
          });
        }
      }

      return cachedEntry.data;
    }
  }

  const inflight = options.inflight.get(normalizedLessonId);
  if (inflight) {
    return inflight;
  }

  const request = options
    .fetcher(normalizedLessonId)
    .then((data) => setCachedValue(options.cache, normalizedLessonId, data))
    .finally(() => {
      options.inflight.delete(normalizedLessonId);
    });

  options.inflight.set(normalizedLessonId, request);
  return request;
}

function useLessonContentQuery<T>(options: {
  lessonId: string;
  cache: CacheMap<T>;
  inflight: InflightMap<T>;
  fetcher: (lessonId: string) => Promise<T>;
  queryOptions?: LessonQueryOptions<T>;
}): LessonQueryResult<T> {
  const normalizedLessonId = useMemo(
    () => normalizeLessonId(options.lessonId),
    [options.lessonId],
  );
  const enabled = options.queryOptions?.enabled ?? true;
  const staleTimeMs =
    options.queryOptions?.staleTimeMs ?? LESSON_CONTENT_QUERY_STALE_TIME_MS;
  const [data, setData] = useState<T | undefined>(() => {
    if (options.queryOptions?.initialData !== undefined && normalizedLessonId) {
      return setCachedValue(
        options.cache,
        normalizedLessonId,
        options.queryOptions.initialData,
      );
    }

    if (!normalizedLessonId) {
      return undefined;
    }

    return (
      getFreshCachedValue(options.cache, normalizedLessonId, staleTimeMs) ??
      getCachedValue(options.cache, normalizedLessonId)
    );
  });
  const [isPending, setIsPending] = useState(
    () => enabled && data === undefined,
  );
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (
      options.queryOptions?.initialData === undefined ||
      !normalizedLessonId
    ) {
      return;
    }

    setData(
      setCachedValue(
        options.cache,
        normalizedLessonId,
        options.queryOptions.initialData,
      ),
    );
    setIsPending(false);
  }, [normalizedLessonId, options.cache, options.queryOptions?.initialData]);

  const runFetch = useCallback(
    async (force: boolean) => {
      if (!enabled || !normalizedLessonId) {
        return;
      }

      setIsFetching(true);
      setError(null);
      if (data === undefined) {
        setIsPending(true);
      }

      try {
        const nextData = await fetchLessonContentCached({
          lessonId: normalizedLessonId,
          cache: options.cache,
          inflight: options.inflight,
          fetcher: options.fetcher,
          staleTimeMs,
          force,
        });
        setData(nextData);
      } catch (caughtError) {
        setError(caughtError);
      } finally {
        setIsFetching(false);
        setIsPending(false);
      }
    },
    [
      data,
      enabled,
      normalizedLessonId,
      options.cache,
      options.fetcher,
      options.inflight,
      staleTimeMs,
    ],
  );

  useEffect(() => {
    if (!enabled) {
      setIsPending(false);
      return;
    }

    if (!normalizedLessonId) {
      setIsPending(false);
      setData(undefined);
      return;
    }

    const cached = getFreshCachedValue(
      options.cache,
      normalizedLessonId,
      staleTimeMs,
    );
    if (cached !== undefined) {
      setData(cached);
      setIsPending(false);
      setError(null);
      return;
    }

    void runFetch(false);
  }, [enabled, normalizedLessonId, options.cache, runFetch, staleTimeMs]);

  return {
    data,
    isPending,
    isFetching,
    isError: Boolean(error),
    error,
    refetch: () => runFetch(true),
  };
}

export const firestoreLessonQueryKeys = {
  vocabulary: (lessonId: string) =>
    ["firestore-lesson-content", "vocabulary", lessonId] as const,
  readings: (lessonId: string) =>
    ["firestore-lesson-content", "readings", lessonId] as const,
  grammar: (lessonId: string) =>
    ["firestore-lesson-content", "grammar", lessonId] as const,
  characters: (lessonId: string) =>
    ["firestore-lesson-content", "characters", lessonId] as const,
  exercises: (lessonId: string) =>
    ["firestore-lesson-content", "exercises", lessonId] as const,
};

export function primeLessonContentCache(options: {
  lessonId: string;
  vocabulary?: IVocabulary[];
  readings?: IReading[];
  grammar?: IGrammar[];
  characters?: LessonCharacter[];
  exercises?: IExercise[];
}): void {
  const normalizedLessonId = normalizeLessonId(options.lessonId);
  if (!normalizedLessonId) {
    return;
  }

  if (options.vocabulary !== undefined) {
    setCachedValue(vocabularyCache, normalizedLessonId, options.vocabulary);
  }

  if (options.readings !== undefined) {
    setCachedValue(readingsCache, normalizedLessonId, options.readings);
  }

  if (options.grammar !== undefined) {
    setCachedValue(grammarCache, normalizedLessonId, options.grammar);
  }

  if (options.characters !== undefined) {
    setCachedValue(charactersCache, normalizedLessonId, options.characters);
  }

  if (options.exercises !== undefined) {
    setCachedValue(exercisesCache, normalizedLessonId, options.exercises);
  }
}

export async function preloadLessonVocabulary(options: {
  lessonId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<IVocabulary[]> {
  return fetchLessonContentCached({
    lessonId: options.lessonId,
    cache: vocabularyCache,
    inflight: vocabularyInflight,
    fetcher: fetchLessonVocabularyByLessonIdFromFirestore,
    staleTimeMs: options.staleTimeMs,
    force: options.force,
  });
}

export async function preloadLessonReadings(options: {
  lessonId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<IReading[]> {
  return fetchLessonContentCached({
    lessonId: options.lessonId,
    cache: readingsCache,
    inflight: readingsInflight,
    fetcher: fetchLessonReadingsByLessonIdFromFirestore,
    staleTimeMs: options.staleTimeMs,
    force: options.force,
  });
}

export async function preloadLessonGrammar(options: {
  lessonId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<IGrammar[]> {
  return fetchLessonContentCached({
    lessonId: options.lessonId,
    cache: grammarCache,
    inflight: grammarInflight,
    fetcher: fetchLessonGrammarByLessonIdFromFirestore,
    staleTimeMs: options.staleTimeMs,
    force: options.force,
  });
}

export async function preloadLessonCharacters(options: {
  lessonId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<LessonCharacter[]> {
  return fetchLessonContentCached({
    lessonId: options.lessonId,
    cache: charactersCache,
    inflight: charactersInflight,
    fetcher: fetchLessonCharactersByLessonIdFromFirestore,
    staleTimeMs: options.staleTimeMs,
    force: options.force,
  });
}

export async function preloadLessonExercises(options: {
  lessonId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<IExercise[]> {
  return fetchLessonContentCached({
    lessonId: options.lessonId,
    cache: exercisesCache,
    inflight: exercisesInflight,
    fetcher: fetchLessonExercisesByLessonIdFromFirestore,
    staleTimeMs: options.staleTimeMs,
    force: options.force,
  });
}

export function lessonVocabularyFirestoreQueryOptions(lessonId: string) {
  return {
    queryKey: firestoreLessonQueryKeys.vocabulary(lessonId),
    queryFn: () => preloadLessonVocabulary({ lessonId }),
  };
}

export function lessonReadingsFirestoreQueryOptions(lessonId: string) {
  return {
    queryKey: firestoreLessonQueryKeys.readings(lessonId),
    queryFn: () => preloadLessonReadings({ lessonId }),
  };
}

export function lessonGrammarFirestoreQueryOptions(lessonId: string) {
  return {
    queryKey: firestoreLessonQueryKeys.grammar(lessonId),
    queryFn: () => preloadLessonGrammar({ lessonId }),
  };
}

export function lessonCharactersFirestoreQueryOptions(lessonId: string) {
  return {
    queryKey: firestoreLessonQueryKeys.characters(lessonId),
    queryFn: () => preloadLessonCharacters({ lessonId }),
  };
}

export function lessonExercisesFirestoreQueryOptions(lessonId: string) {
  return {
    queryKey: firestoreLessonQueryKeys.exercises(lessonId),
    queryFn: () => preloadLessonExercises({ lessonId }),
  };
}

export function useLessonVocabularyFirestoreQuery(
  lessonId: string,
  options?: LessonQueryOptions<IVocabulary[]>,
) {
  return useLessonContentQuery({
    lessonId,
    cache: vocabularyCache,
    inflight: vocabularyInflight,
    fetcher: fetchLessonVocabularyByLessonIdFromFirestore,
    queryOptions: options,
  });
}

export function useLessonReadingsFirestoreQuery(
  lessonId: string,
  options?: LessonQueryOptions<IReading[]>,
) {
  return useLessonContentQuery({
    lessonId,
    cache: readingsCache,
    inflight: readingsInflight,
    fetcher: fetchLessonReadingsByLessonIdFromFirestore,
    queryOptions: options,
  });
}

export function useLessonGrammarFirestoreQuery(
  lessonId: string,
  options?: LessonQueryOptions<IGrammar[]>,
) {
  return useLessonContentQuery({
    lessonId,
    cache: grammarCache,
    inflight: grammarInflight,
    fetcher: fetchLessonGrammarByLessonIdFromFirestore,
    queryOptions: options,
  });
}

export function useLessonCharactersFirestoreQuery(
  lessonId: string,
  options?: LessonQueryOptions<LessonCharacter[]>,
) {
  return useLessonContentQuery({
    lessonId,
    cache: charactersCache,
    inflight: charactersInflight,
    fetcher: fetchLessonCharactersByLessonIdFromFirestore,
    queryOptions: options,
  });
}

export function useLessonExercisesFirestoreQuery(
  lessonId: string,
  options?: LessonQueryOptions<IExercise[]>,
) {
  return useLessonContentQuery({
    lessonId,
    cache: exercisesCache,
    inflight: exercisesInflight,
    fetcher: fetchLessonExercisesByLessonIdFromFirestore,
    queryOptions: options,
  });
}
