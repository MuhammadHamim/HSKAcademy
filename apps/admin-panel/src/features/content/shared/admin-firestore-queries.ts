import { useQuery } from "@tanstack/react-query";
import type {
  IAdminExercise,
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  IVocabulary,
} from "@repo/types";
import { fetchAdminCoursesData } from "@/features/courses/services/admin-course-data.service";
import { fetchAdminExerciseData } from "@/features/exercises/services/admin-exercise-data.service";
import { fetchAdminGrammarData } from "@/features/grammar/services/admin-grammar-data.service";
import { fetchAdminLessonsData } from "@/features/lessons/services/admin-lesson-data.service";
import { fetchAdminReadingData } from "@/features/readings/services/admin-reading-data.service";
import { fetchAdminVocabularyData } from "@/features/vocabulary/services/admin-vocabulary-data.service";

type QueryOptions = {
  enabled?: boolean;
  staleTime?: number;
};

type AdminListParams = Record<string, string | number | boolean | undefined>;

export function useAdminCoursesFirestoreQuery(options?: QueryOptions) {
  return useQuery<ICourse[]>({
    queryKey: ["admin", "courses", "firestore"],
    queryFn: () => fetchAdminCoursesData(),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}

export function useAdminLessonsFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  return useQuery<ILesson[]>({
    queryKey: ["admin", "lessons", "firestore", params ?? {}],
    queryFn: () => fetchAdminLessonsData(params),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}

export function useAdminReadingsFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  return useQuery<IReading[]>({
    queryKey: ["admin", "readings", "firestore", params ?? {}],
    queryFn: () => fetchAdminReadingData(params),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}

export function useAdminVocabularyFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  return useQuery<IVocabulary[]>({
    queryKey: ["admin", "vocabulary", "firestore", params ?? {}],
    queryFn: () => fetchAdminVocabularyData(params),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}

export function useAdminGrammarFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  return useQuery<IGrammar[]>({
    queryKey: ["admin", "grammar", "firestore", params ?? {}],
    queryFn: () => fetchAdminGrammarData(params),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}

export function useAdminExercisesFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  return useQuery<IAdminExercise[]>({
    queryKey: ["admin", "exercises", "firestore", params ?? {}],
    queryFn: () => fetchAdminExerciseData(params),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}
