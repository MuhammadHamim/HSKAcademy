import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, BookOpenText, BookmarkPlus, ListChecks, Plus } from "lucide-react";
import { gsap } from "gsap";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  ICourse,
  ID,
  ILesson,
  IVocabGymPracticeConfig,
  IVocabulary,
  VocabGymOrderMode,
} from "@repo/types";
import { usePublishedCoursesQuery } from "@/features/course/queries";
import {
  type CreateVocabGymPracticeInput,
  VocabGymCreatePracticeModal,
} from "@/features/vocab-gym/components/VocabGymCreatePracticeModal";
import { VocabGymPracticeList } from "@/features/vocab-gym/components/VocabGymPracticeList";
import { VocabGymVocabularyList } from "@/features/vocab-gym/components/VocabGymVocabularyList";
import { VocabGymFilterBar } from "@/features/vocab-gym/components/VocabGymFilterBar";
import { CreatePracticeButton } from "@/features/vocab-gym/components/CreatePracticeButton";
import { useVocabGymVocabularyBrowse } from "@/features/vocab-gym/hooks/useVocabGymVocabularyBrowse";
import {
  patchVocabGymCloudState,
  preloadVocabGymCloudState,
} from "@/features/vocab-gym/queries";
import {
  fetchLessonsByCourseIds,
  sortLessonsByCourseOrder,
  fetchVocabularyByCourseIds,
} from "@/features/vocab-gym/services/vocab-gym-deck.service";
import { filterPracticeVocabulary } from "@/features/vocab-gym/utils/practice-deck";
import { VOCAB_GYM_WORD_LIMIT } from "@/features/vocab-gym/services/firestore-vocab-gym-progress.service";
import {
  buildPracticeAutoName,
  buildPracticeRouteSegment,
  normalizeIdList,
  sanitizePracticeName,
  validatePracticeLessonSelection,
} from "@/features/vocab-gym/utils/create-practice";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { useActivityTracking } from "@/features/activity/ActivityTrackingProvider";
import MyWordsPage from "@/pages/MyWordsPage";

function normalizeLessonCourseId(lesson: ILesson): ID {
  return typeof lesson.course === "string" ? lesson.course : lesson.course._id;
}

function generatePracticeId(): ID {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `practice-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`;
}

function mergeLessonsById(current: ILesson[], incoming: ILesson[]): ILesson[] {
  if (incoming.length < 1) {
    return current;
  }

  const merged = new Map<ID, ILesson>();

  for (const lesson of current) {
    merged.set(lesson._id, lesson);
  }

  for (const lesson of incoming) {
    merged.set(lesson._id, lesson);
  }

  return sortLessonsByCourseOrder(Array.from(merged.values()));
}

export default function VocabGymPage() {
  const navigate = useNavigate();
  const pageRootRef = useRef<HTMLElement | null>(null);
  const vocabularyTopRef = useRef<HTMLDivElement | null>(null);
  const vocabularyScrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const pendingVocabularyScrollRef = useRef(false);
  const vocabularyByCourseIdRef = useRef<Partial<Record<ID, IVocabulary[]>>>(
    {},
  );
  const vocabularyFetchInflightRef = useRef<Set<ID>>(new Set());

  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());
  const userId = useLearnerAuthStore((state) => state.user?._id ?? "");

  const toastSuccess = useLearnerToastStore((state) => state.success);
  const toastError = useLearnerToastStore((state) => state.error);
  const toastInfo = useLearnerToastStore((state) => state.info);

  const isAuthenticated = useMemo(
    () => isAccessTokenActive(accessToken) && Boolean(userId.trim()),
    [accessToken, userId],
  );

  const coursesQuery = usePublishedCoursesQuery({
    enabled: isAuthenticated,
    limit: 100,
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  });

  const allCourseIds = useMemo(
    () => (coursesQuery.data ?? []).map((course) => course._id),
    [coursesQuery.data],
  );

  const [vocabularyByCourseId, setVocabularyByCourseId] = useState<
    Partial<Record<ID, IVocabulary[]>>
  >({});
  const [lessonsPool, setLessonsPool] = useState<ILesson[]>([]);
  const [isLessonsLoading, setIsLessonsLoading] = useState(false);
  const [isVocabularyLoading, setIsVocabularyLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<Error | null>(null);

  const [savedPractices, setSavedPractices] = useState<
    IVocabGymPracticeConfig[]
  >([]);
  const savedPracticeWordCount = useMemo(
    () =>
      savedPractices.reduce(
        (total, practice) => total + practice.targetCount,
        0,
      ),
    [savedPractices],
  );
  const [activePracticeId, setActivePracticeId] = useState<ID | null>(null);
  const [isPracticeBusy, setIsPracticeBusy] = useState(false);
  const [isPracticeModalOpen, setIsPracticeModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = typeof window !== "undefined"
      ? window.location.pathname.split("/")[2]
      : "";
    return requestedTab === "practices" || requestedTab === "my-words"
      ? requestedTab
      : "vocabulary";
  });
  const [guideStep, setGuideStep] = useState(0);
  const { updateContext } = useActivityTracking();

  useEffect(() => {
    const tabLabel = activeTab === "practices"
      ? "Practices"
      : activeTab === "my-words" ? "My Words" : "Vocabulary";
    updateContext({
      routePath: `/vocab-gym/${activeTab}`,
      section: activeTab === "vocabulary" ? "vocabulary" : "other",
      sectionLabel: tabLabel,
    });
  }, [activeTab, updateContext]);

  useEffect(() => {
    const nextPath = `/vocab-gym/${activeTab}`;
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(window.history.state, "", nextPath);
    }
  }, [activeTab]);

  useEffect(() => {
    vocabularyByCourseIdRef.current = vocabularyByCourseId;
  }, [vocabularyByCourseId]);

  useEffect(() => {
    if (!isAuthenticated || allCourseIds.length < 1) {
      setLessonsPool([]);
      setIsLessonsLoading(false);
      return;
    }

    let cancelled = false;
    let deferredLessonsLoadTimeoutId: ReturnType<typeof setTimeout> | null =
      null;

    const loadLessons = async () => {
      setIsLessonsLoading(true);
      setCatalogError(null);

      try {
        const firstCourseId = allCourseIds[0]!;
        const firstLessons = await fetchLessonsByCourseIds([firstCourseId]);

        if (!cancelled) {
          setLessonsPool(firstLessons);
          setIsLessonsLoading(false);
        }

        const remainingCourseIds = allCourseIds.slice(1);
        if (remainingCourseIds.length < 1) {
          return;
        }

        deferredLessonsLoadTimeoutId = setTimeout(() => {
          void fetchLessonsByCourseIds(remainingCourseIds)
            .then((remainingLessons) => {
              if (cancelled || remainingLessons.length < 1) {
                return;
              }

              setLessonsPool((current) => {
                return mergeLessonsById(current, remainingLessons);
              });
            })
            .catch((caughtError) => {
              if (cancelled) {
                return;
              }

              setCatalogError(
                caughtError instanceof Error
                  ? caughtError
                  : new Error("Could not load lesson catalog."),
              );
            });
        }, 80);
      } catch (caughtError) {
        if (!cancelled) {
          setCatalogError(
            caughtError instanceof Error
              ? caughtError
              : new Error("Could not load lesson catalog."),
          );
          setLessonsPool([]);
          setIsLessonsLoading(false);
        }
      }
    };

    void loadLessons();

    return () => {
      cancelled = true;
      if (deferredLessonsLoadTimeoutId) {
        clearTimeout(deferredLessonsLoadTimeoutId);
      }
    };
  }, [allCourseIds, isAuthenticated]);

  const ensureVocabularyForCourseIds = useCallback(
    async (courseIds: ID[], foreground = true) => {
      const normalizedCourseIds = normalizeIdList(courseIds);
      if (normalizedCourseIds.length < 1) {
        return;
      }

      const missingCourseIds = normalizedCourseIds.filter((courseId) => {
        if (vocabularyByCourseIdRef.current[courseId]) {
          return false;
        }

        if (vocabularyFetchInflightRef.current.has(courseId)) {
          return false;
        }

        return true;
      });

      if (missingCourseIds.length < 1) {
        return;
      }

      for (const courseId of missingCourseIds) {
        vocabularyFetchInflightRef.current.add(courseId);
      }

      if (foreground) {
        const hasAnyVocabulary =
          Object.keys(vocabularyByCourseIdRef.current).length > 0;
        if (!hasAnyVocabulary) {
          setIsVocabularyLoading(true);
        }
      }

      setCatalogError(null);

      try {
        const fetchedEntries = await Promise.all(
          missingCourseIds.map(async (courseId) => {
            const vocabulary = await fetchVocabularyByCourseIds({
              courseIds: [courseId],
              maxFetchPerCourse: 800,
            });

            return {
              courseId,
              vocabulary,
            };
          }),
        );

        setVocabularyByCourseId((current) => {
          const next = {
            ...current,
          };

          for (const entry of fetchedEntries) {
            next[entry.courseId] = entry.vocabulary;
          }

          return next;
        });
      } catch (caughtError) {
        setCatalogError(
          caughtError instanceof Error
            ? caughtError
            : new Error("Could not load vocabulary catalog."),
        );
      } finally {
        for (const courseId of missingCourseIds) {
          vocabularyFetchInflightRef.current.delete(courseId);
        }

        if (foreground) {
          setIsVocabularyLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!isAuthenticated || allCourseIds.length < 1) {
      setVocabularyByCourseId({});
      vocabularyFetchInflightRef.current.clear();
      setIsVocabularyLoading(false);
      return;
    }

    void ensureVocabularyForCourseIds([allCourseIds[0]!], true);
  }, [allCourseIds, ensureVocabularyForCourseIds, isAuthenticated]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const root = pageRootRef.current;
    if (!root) {
      return;
    }

    const context = gsap.context(() => {
      gsap.fromTo(
        "[data-vocab-gym-animate]",
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "opacity,transform",
        },
      );
    }, root);

    return () => {
      context.revert();
    };
  }, []);

  useEffect(() => {
    return () => {
      vocabularyScrollTweenRef.current?.kill();
      vocabularyScrollTweenRef.current = null;
    };
  }, []);

  const vocabularyPool = useMemo(() => {
    return Object.values(vocabularyByCourseId).flatMap((items) => items ?? []);
  }, [vocabularyByCourseId]);

  const browse = useVocabGymVocabularyBrowse({
    courses: coursesQuery.data ?? [],
    lessons: lessonsPool,
    vocabulary: vocabularyPool,
  });

  const isAllCoursesSelected =
    browse.filters.selectedCourseId === browse.allCoursesValue;
  const selectedCourseId = browse.filters.selectedCourseId;

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    if (!selectedCourseId || selectedCourseId === browse.allCoursesValue) {
      return;
    }

    void ensureVocabularyForCourseIds([selectedCourseId], true);
  }, [
    browse.allCoursesValue,
    ensureVocabularyForCourseIds,
    isAuthenticated,
    selectedCourseId,
  ]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    if (!selectedCourseId || selectedCourseId === browse.allCoursesValue) {
      return;
    }

    const alreadyLoaded = lessonsPool.some((lesson) => {
      return normalizeLessonCourseId(lesson) === selectedCourseId;
    });

    if (alreadyLoaded) {
      return;
    }

    let cancelled = false;

    void fetchLessonsByCourseIds([selectedCourseId])
      .then((lessons) => {
        if (cancelled || lessons.length < 1) {
          return;
        }

        setLessonsPool((current) => mergeLessonsById(current, lessons));
      })
      .catch((caughtError) => {
        if (cancelled) {
          return;
        }

        setCatalogError(
          caughtError instanceof Error
            ? caughtError
            : new Error("Could not load lesson catalog."),
        );
      });

    return () => {
      cancelled = true;
    };
  }, [browse.allCoursesValue, isAuthenticated, lessonsPool, selectedCourseId]);

  useEffect(() => {
    if (!isAuthenticated || !isAllCoursesSelected || allCourseIds.length < 1) {
      return;
    }

    const missingCourseIds = allCourseIds.filter((courseId) => {
      return !vocabularyByCourseIdRef.current[courseId];
    });

    if (missingCourseIds.length < 1) {
      return;
    }

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const prefetchSequentially = async () => {
      for (const courseId of missingCourseIds) {
        if (cancelled) {
          return;
        }

        await ensureVocabularyForCourseIds([courseId], false);

        if (cancelled) {
          return;
        }

        await new Promise<void>((resolve) => {
          timeoutId = setTimeout(() => {
            resolve();
          }, 12);
        });
      }
    };

    timeoutId = setTimeout(() => {
      void prefetchSequentially();
    }, 80);

    return () => {
      cancelled = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [
    allCourseIds,
    ensureVocabularyForCourseIds,
    isAllCoursesSelected,
    isAuthenticated,
  ]);

  const loadedCourseCount = useMemo(() => {
    return allCourseIds.filter((courseId) => {
      return Boolean(vocabularyByCourseId[courseId]);
    }).length;
  }, [allCourseIds, vocabularyByCourseId]);

  const isPracticeCatalogReady = useMemo(() => {
    if (allCourseIds.length < 1) {
      return false;
    }

    return allCourseIds.every((courseId) => {
      const hasVocabulary = Boolean(vocabularyByCourseId[courseId]);
      const hasLessons = lessonsPool.some((lesson) => {
        return normalizeLessonCourseId(lesson) === courseId;
      });
      return hasVocabulary && hasLessons;
    });
  }, [allCourseIds, lessonsPool, vocabularyByCourseId]);

  const shouldShowCatalogLoading =
    coursesQuery.isPending ||
    isLessonsLoading ||
    (isVocabularyLoading && vocabularyPool.length < 1);

  const courseMap = useMemo(() => {
    const map = new Map<ID, ICourse>();
    for (const course of coursesQuery.data ?? []) {
      map.set(course._id, course);
    }
    return map;
  }, [coursesQuery.data]);

  const courseOptions = useMemo(() => {
    return (coursesQuery.data ?? []).map((course) => ({
      id: course._id,
      label: `HSK ${course.level}: ${course.titleEn}`,
      level: course.level,
      order: course.order,
    }));
  }, [coursesQuery.data]);

  const lessonOptionsForModal = useMemo(() => {
    return lessonsPool.map((lesson) => {
      const courseId = normalizeLessonCourseId(lesson);
      const course = courseMap.get(courseId);
      const lessonLabel = course
        ? `HSK ${course.level} · Lesson ${lesson.order}: ${lesson.titleEn}`
        : `Lesson ${lesson.order}: ${lesson.titleEn}`;

      return {
        id: lesson._id,
        courseId,
        label: lessonLabel,
        order: lesson.order,
        courseLevel: course?.level,
        courseOrder: course?.order,
      };
    });
  }, [courseMap, lessonsPool]);

  const loadPractices = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedPractices([]);
      setActivePracticeId(null);
      return;
    }

    try {
      const cloudState = await preloadVocabGymCloudState({
        userId,
      });
      const practices = cloudState?.practices ?? [];
      setSavedPractices(practices);
      setActivePracticeId((current) => {
        if (current && practices.some((entry) => entry.id === current)) {
          return current;
        }

        return null;
      });
    } catch (caughtError) {
      toastError(
        "Practice list failed",
        caughtError instanceof Error
          ? caughtError.message
          : "Could not load saved practice list.",
      );
    }
  }, [isAuthenticated, toastError, userId]);

  useEffect(() => {
    void loadPractices();
  }, [loadPractices]);

  useEffect(() => {
    if (!isPracticeModalOpen || !isAuthenticated || allCourseIds.length < 1) {
      return;
    }

    void ensureVocabularyForCourseIds(allCourseIds, true);

    const missingLessonCourseIds = allCourseIds.filter((courseId) => {
      return !lessonsPool.some(
        (lesson) => normalizeLessonCourseId(lesson) === courseId,
      );
    });

    if (missingLessonCourseIds.length < 1) {
      return;
    }

    let cancelled = false;
    void fetchLessonsByCourseIds(missingLessonCourseIds).then((lessons) => {
      if (cancelled || lessons.length < 1) {
        return;
      }

      setLessonsPool((current) => mergeLessonsById(current, lessons));
    });

    return () => {
      cancelled = true;
    };
  }, [
    allCourseIds,
    ensureVocabularyForCourseIds,
    isAuthenticated,
    isPracticeModalOpen,
    lessonsPool,
  ]);

  const persistPractices = useCallback(
    async (nextPractices: IVocabGymPracticeConfig[]) => {
      if (!isAuthenticated) {
        throw new Error("Sign in is required to save practice.");
      }

      setIsPracticeBusy(true);

      try {
        const nextState = await patchVocabGymCloudState({
          userId,
          patch: {
            practices: nextPractices,
          },
        });

        setSavedPractices(nextState.practices);
        return nextState.practices;
      } finally {
        setIsPracticeBusy(false);
      }
    },
    [isAuthenticated, userId],
  );

  const createPractice = useCallback(
    async (input: CreateVocabGymPracticeInput) => {
      const cleanCourseIds = normalizeIdList(input.courseIds);

      if (cleanCourseIds.length < 1) {
        toastError("Create failed", "Select at least one course.");
        return;
      }

      const availableLessons = lessonOptionsForModal.filter((lesson) => {
        return cleanCourseIds.includes(lesson.courseId);
      });
      const availableLessonIds = new Set(
        availableLessons.map((lesson) => lesson.id),
      );
      const scopedLessonIds = normalizeIdList(input.lessonIds).filter(
        (lessonId) => {
          return availableLessonIds.has(lessonId);
        },
      );

      const lessonValidation = validatePracticeLessonSelection({
        selectedCourseIds: cleanCourseIds,
        lessonSelectionMode: input.lessonSelectionMode,
        lessonIds: scopedLessonIds,
        lessonRangeStartId: input.lessonRangeStartId,
        lessonRangeEndId: input.lessonRangeEndId,
        availableLessons,
      });

      if (!lessonValidation.valid) {
        toastError("Create failed", lessonValidation.message);
        return;
      }

      const lessonIdsForMode =
        input.lessonSelectionMode === "single"
          ? scopedLessonIds.slice(0, 1)
          : input.lessonSelectionMode === "multiple"
            ? scopedLessonIds
            : [];
      const lessonRangeStartId =
        input.lessonSelectionMode === "range"
          ? input.lessonRangeStartId?.trim() || null
          : null;
      const lessonRangeEndId =
        input.lessonSelectionMode === "range"
          ? input.lessonRangeEndId?.trim() || null
          : null;

      const resolvedPracticeName =
        sanitizePracticeName(input.name) ||
        buildPracticeAutoName({
          targetCount: input.targetCount,
          selectedCourseIds: cleanCourseIds,
          lessonSelectionMode: input.lessonSelectionMode,
          lessonIds: lessonIdsForMode,
          lessonRangeStartId,
          lessonRangeEndId,
          courseOptions,
          lessonOptions: availableLessons,
        });

      const now = new Date().toISOString();
      const practiceCandidate: IVocabGymPracticeConfig = {
        id: generatePracticeId(),
        name: resolvedPracticeName,
        targetCount: input.targetCount,
        courseIds: cleanCourseIds,
        lessonSelectionMode: input.lessonSelectionMode,
        lessonIds: lessonIdsForMode,
        lessonRangeStartId,
        lessonRangeEndId,
        orderMode: "random",
        direction: input.direction,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      const availableVocabulary = filterPracticeVocabulary({
        practice: practiceCandidate,
        vocabularyPool,
        lessonsPool,
      });

      if (availableVocabulary.length < 1) {
        toastError(
          "Create failed",
          "No vocabulary is available in the selected course and lesson scope.",
        );
        return;
      }

      const nextPractice: IVocabGymPracticeConfig = {
        ...practiceCandidate,
        targetCount: Math.min(
          availableVocabulary.length,
          Math.max(1, Math.trunc(input.targetCount)),
        ),
      };

      if (
        savedPracticeWordCount + nextPractice.targetCount >
        VOCAB_GYM_WORD_LIMIT
      ) {
        toastError(
          "Practice limit reached",
          `Saved practices can include up to ${VOCAB_GYM_WORD_LIMIT.toLocaleString()} words total. Delete a practice or choose a smaller target to continue.`,
        );
        return;
      }

      try {
        const nextPractices = [nextPractice, ...savedPractices].slice(0, 30);
        const persistedPractices = await persistPractices(nextPractices);
        setActivePracticeId(nextPractice.id);
        setIsPracticeModalOpen(false);
        navigate(
          `/vocab-gym/practice/${buildPracticeRouteSegment(nextPractice.name, nextPractice.id)}`,
        );
        toastSuccess(
          "Practice created",
          `Saved ${nextPractice.targetCount} words.`,
        );

        if (!persistedPractices.some((entry) => entry.id === nextPractice.id)) {
          toastInfo(
            "Practice list trimmed",
            "Old practice items were pruned to keep the list compact.",
          );
        }
      } catch (caughtError) {
        toastError(
          "Practice save failed",
          caughtError instanceof Error
            ? caughtError.message
            : "Could not save the new practice.",
        );
      }
    },
    [
      courseOptions,
      lessonOptionsForModal,
      lessonsPool,
      navigate,
      persistPractices,
      savedPractices,
      savedPracticeWordCount,
      toastError,
      toastInfo,
      toastSuccess,
      vocabularyPool,
    ],
  );

  const deletePractice = useCallback(
    async (practiceId: ID) => {
      try {
        const nextPractices = savedPractices.filter(
          (entry) => entry.id !== practiceId,
        );
        const persistedPractices = await persistPractices(nextPractices);
        setActivePracticeId((current) => {
          if (current !== practiceId) {
            return current;
          }

          const next = persistedPractices[0];
          return next ? next.id : null;
        });
        toastInfo("Practice deleted", "The selected practice was removed.");
      } catch (caughtError) {
        toastError(
          "Delete failed",
          caughtError instanceof Error
            ? caughtError.message
            : "Could not delete this practice.",
        );
      }
    },
    [persistPractices, savedPractices, toastError, toastInfo],
  );

  const renamePractice = useCallback(
    async (practiceId: ID, name: string) => {
      const cleanName = sanitizePracticeName(name);
      if (!cleanName) {
        toastError("Title not saved", "Enter a title for this practice.");
        return false;
      }

      try {
        const updatedAt = new Date().toISOString();
        const nextPractices = savedPractices.map((entry) => {
          return entry.id === practiceId
            ? { ...entry, name: cleanName, updatedAt }
            : entry;
        });
        await persistPractices(nextPractices);
        toastSuccess("Practice title updated", cleanName);
        return true;
      } catch (caughtError) {
        toastError(
          "Title update failed",
          caughtError instanceof Error
            ? caughtError.message
            : "Could not save this practice title.",
        );
        return false;
      }
    },
    [persistPractices, savedPractices, toastError, toastSuccess],
  );

  const startPractice = useCallback(
    async (practiceId: ID) => {
      const targetPractice = savedPractices.find(
        (entry) => entry.id === practiceId,
      );
      if (!targetPractice) {
        navigate(`/vocab-gym/practice/${practiceId}`);
        return;
      }

      if (targetPractice.completedAt) {
        const nowIso = new Date().toISOString();
        const nextPractices = savedPractices.map((entry) => {
          if (entry.id !== practiceId) {
            return entry;
          }

          return {
            ...entry,
            completedAt: null,
            updatedAt: nowIso,
          };
        });

        try {
          await persistPractices(nextPractices);
        } catch (caughtError) {
          toastError(
            "Practice resume failed",
            caughtError instanceof Error
              ? caughtError.message
              : "Could not reset completion status before starting this practice.",
          );
        }
      }

      setActivePracticeId(practiceId);
      navigate(
        `/vocab-gym/practice/${buildPracticeRouteSegment(targetPractice.name, targetPractice.id)}`,
      );
    },
    [navigate, persistPractices, savedPractices, toastError],
  );

  const scrollVocabularyToTop = useCallback(() => {
    if (typeof window === "undefined") {
      return;
    }

    const target = vocabularyTopRef.current;
    if (!target) {
      return;
    }

    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement) {
      activeElement.blur();
    }

    const currentY = Math.max(
      0,
      window.scrollY,
      window.pageYOffset,
      document.documentElement.scrollTop,
    );
    const maxY = Math.max(
      0,
      Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight,
      ) - window.innerHeight,
    );
    const targetY = Math.min(
      maxY,
      Math.max(0, currentY + target.getBoundingClientRect().top - 96),
    );
    // Pagination should never push viewport down before moving up.
    const safeTargetY = Math.min(currentY, targetY);
    const distance = safeTargetY - currentY;

    if (Math.abs(distance) < 2) {
      return;
    }

    vocabularyScrollTweenRef.current?.kill();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.scrollTo({
        top: safeTargetY,
        behavior: "auto",
      });
      return;
    }

    const state = {
      y: currentY,
    };

    vocabularyScrollTweenRef.current = gsap.to(state, {
      y: safeTargetY,
      duration: Math.min(0.42, Math.max(0.22, Math.abs(distance) * 0.00042)),
      ease: "power2.out",
      overwrite: true,
      onUpdate: () => {
        window.scrollTo({
          top: state.y,
          behavior: "auto",
        });
      },
      onComplete: () => {
        vocabularyScrollTweenRef.current = null;
      },
      onInterrupt: () => {
        vocabularyScrollTweenRef.current = null;
      },
    });
  }, []);

  useLayoutEffect(() => {
    if (!pendingVocabularyScrollRef.current) {
      return;
    }

    if (typeof window === "undefined") {
      pendingVocabularyScrollRef.current = false;
      return;
    }

    pendingVocabularyScrollRef.current = false;

    scrollVocabularyToTop();
  }, [browse.page, browse.pageSize, scrollVocabularyToTop]);

  const handleVocabularyPageChange = useCallback(
    (nextPage: number) => {
      if (nextPage === browse.page) {
        return;
      }

      pendingVocabularyScrollRef.current = true;
      browse.setPage(nextPage);
    },
    [browse],
  );

  const handleVocabularyPageSizeChange = useCallback(
    (nextPageSize: number) => {
      if (nextPageSize === browse.pageSize) {
        return;
      }

      pendingVocabularyScrollRef.current = true;
      browse.setPageSize(nextPageSize);
    },
    [browse],
  );

  const resetVocabularyFilters = useCallback(() => {
    browse.setFilters({
      selectedCourseId: browse.allCoursesValue,
      selectedLessonId: "",
      orderMode: "lesson",
      query: "",
    });
  }, [browse]);

  if (!isAuthenticated) {
    return (
      <section className="grid gap-4">
        <article className="rounded-md border border-border bg-card p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Vocab Gym
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Build custom practice from your vocabulary
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to browse vocabulary by course and save practice presets.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/login"
              className="inline-flex h-9 items-center rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95"
            >
              Login
            </Link>
            <Link
              to="/courses"
              className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
            >
              Browse courses
            </Link>
          </div>
        </article>
      </section>
    );
  }

  return (
    <section ref={pageRootRef} className="grid min-w-0 gap-4">
      <article
        className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5"
        data-vocab-gym-animate
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <nav className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">
              <Link to="/" className="transition hover:text-foreground">
                Workspace
              </Link>
              <span>/</span>
              <span className="font-semibold text-foreground">Vocab Gym</span>
            </nav>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Vocab Gym
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              Vocabulary browser
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Filter by course and lesson, then create focused practice runs.
            </p>
          </div>

          <CreatePracticeButton
            onClick={() => setIsPracticeModalOpen(true)}
            className="w-full sm:w-auto"
          />
        </div>
      </article>

      <article
        className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5"
        data-vocab-gym-animate
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Start here
            </p>
            <h2 className="mt-1 text-lg font-semibold text-foreground">
              Create a practice in three steps
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Browse words when you want to study the catalog. Use Practices to
              choose a scope, set a card count, and start a saved flashcard run.
            </p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-muted-foreground">
            Step {guideStep + 1} of 3
          </span>
        </div>

        <div className="mt-4 grid gap-2 md:grid-cols-3">
          {[
            {
              title: "Browse vocabulary",
              detail: "Filter by course, lesson, search, or order.",
              icon: BookOpenText,
            },
            {
              title: "Create a practice",
              detail: "Choose lessons and the available card count.",
              icon: Plus,
            },
            {
              title: "Review and repeat",
              detail: "Open saved practices and work through the deck.",
              icon: ListChecks,
            },
          ].map((step, index) => {
            const Icon = step.icon;
            const selected = guideStep === index;

            return (
              <button
                key={step.title}
                type="button"
                onClick={() => setGuideStep(index)}
                aria-pressed={selected}
                className={[
                  "min-w-0 rounded-md border p-3 text-left transition",
                  selected
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-muted/20 text-muted-foreground hover:border-primary/40 hover:bg-primary/5",
                ].join(" ")}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-current/20 bg-background">
                    <Icon size={14} aria-hidden />
                  </span>
                  <span className="min-w-0 truncate">{step.title}</span>
                </span>
                <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">
                  {step.detail}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-col gap-3 rounded-md border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">
            {guideStep === 0
              ? "Start by finding the course or lesson vocabulary you want to understand."
              : guideStep === 1
                ? "When your scope is ready, create a practice. The available word count is calculated for your selection."
                : "Your saved practice keeps its lesson scope and can be restarted whenever you need review."}
          </p>
          <button
            type="button"
            onClick={() => {
              if (guideStep === 1) {
                setActiveTab("practices");
                setIsPracticeModalOpen(true);
                return;
              }

              setActiveTab(guideStep === 0 ? "vocabulary" : "practices");
            }}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-95"
          >
            {guideStep === 1
              ? "Create practice"
              : guideStep === 0
                ? "Browse words"
                : "Open practices"}
            <ArrowRight size={13} aria-hidden />
          </button>
        </div>
      </article>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0">
        <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-md border-border bg-card p-1 sm:w-auto">
          <TabsTrigger value="vocabulary" className="gap-2">
            <BookOpenText size={15} aria-hidden />
            Vocabulary
          </TabsTrigger>
          <TabsTrigger value="practices" className="gap-2">
            <ListChecks size={15} aria-hidden />
            Practices
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px]">
              {savedPractices.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="my-words" className="gap-2">
            <BookmarkPlus size={15} aria-hidden />
            My Words
          </TabsTrigger>
        </TabsList>

        <TabsContent value="vocabulary" className="min-w-0">
          <article
            className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm [overflow-anchor:none] sm:p-5"
            data-vocab-gym-animate
          >
            <VocabGymFilterBar
              query={browse.filters.query}
              allCoursesValue={browse.allCoursesValue}
              selectedCourseId={browse.filters.selectedCourseId}
              selectedLessonId={browse.filters.selectedLessonId}
              orderMode={browse.filters.orderMode}
              courseOptions={courseOptions}
              lessonOptions={browse.lessonsForCourse}
              onQueryChange={(query) => {
                browse.setFilters((current) => ({ ...current, query }));
              }}
              onCourseChange={(courseId) => {
                browse.setFilters((current) => ({
                  ...current,
                  selectedCourseId: courseId,
                }));
              }}
              onLessonChange={(lessonId) => {
                browse.setFilters((current) => ({
                  ...current,
                  selectedLessonId: lessonId as ID | "",
                }));
              }}
              onOrderChange={(mode) => {
                browse.setFilters((current) => ({
                  ...current,
                  orderMode: mode,
                }));
              }}
              onShuffle={() => {
                browse.setFilters((current) => ({
                  ...current,
                  orderMode: "random",
                }));
                browse.shuffle();
              }}
              onReset={resetVocabularyFilters}
            />

            <div ref={vocabularyTopRef} />

            <div className="mt-3 text-xs text-muted-foreground">
              {browse.filteredCount} total matches
            </div>

            {browse.isFilteringPending ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Updating matches...
              </p>
            ) : null}

            {isAllCoursesSelected && loadedCourseCount < allCourseIds.length ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Loading course vocabulary: {loadedCourseCount}/
                {allCourseIds.length}
              </p>
            ) : null}

            <div className="mt-3">
              {catalogError ? (
                <article className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {catalogError.message}
                </article>
              ) : null}

              {shouldShowCatalogLoading ? (
                <article className="rounded-md border border-border bg-card p-4 text-sm text-muted-foreground shadow-sm">
                  Loading vocabulary catalog...
                </article>
              ) : (
                <VocabGymVocabularyList
                  items={browse.pageItems}
                  totalCount={browse.filteredCount}
                  page={browse.page}
                  totalPages={browse.totalPages}
                  pageStart={browse.pageStart}
                  pageEnd={browse.pageEnd}
                  pageSize={browse.pageSize}
                  pageSizeOptions={browse.pageSizeOptions}
                  onPageChange={handleVocabularyPageChange}
                  onPageSizeChange={handleVocabularyPageSizeChange}
                />
              )}
            </div>
          </article>
        </TabsContent>

        <TabsContent value="practices" className="min-w-0">
          <aside
            className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5"
            data-vocab-gym-animate
          >
            <header className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Saved practice
                </p>
                <h2 className="text-lg font-semibold text-foreground">
                  Run a practice deck
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose a saved setup to open the dedicated practice page.
                </p>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  {savedPracticeWordCount.toLocaleString()} / {VOCAB_GYM_WORD_LIMIT.toLocaleString()} saved practice words.
                  Delete a practice to free space.
                </p>
              </div>
              <CreatePracticeButton
                onClick={() => setIsPracticeModalOpen(true)}
                className="w-full shrink-0 sm:w-auto"
              />
            </header>

            <VocabGymPracticeList
              practices={savedPractices}
              activePracticeId={activePracticeId}
              busy={isPracticeBusy}
              onStart={(practiceId) => {
                void startPractice(practiceId);
              }}
              onDelete={deletePractice}
              onRename={renamePractice}
            />
          </aside>
        </TabsContent>

        <TabsContent value="my-words" className="min-w-0">
          <MyWordsPage />
        </TabsContent>
      </Tabs>

      <VocabGymCreatePracticeModal
        open={isPracticeModalOpen}
        busy={isPracticeBusy}
        courseOptions={courseOptions}
        lessonOptions={lessonOptionsForModal}
        lessons={lessonsPool}
        vocabulary={vocabularyPool}
        catalogReady={isPracticeCatalogReady}
        onClose={() => {
          setIsPracticeModalOpen(false);
        }}
        onCreate={createPractice}
      />
    </section>
  );
}
