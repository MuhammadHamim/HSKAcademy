import { useEffect, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { CheckboxField, FieldArray, GenericForm, TextField } from "@repo/forms";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useSearchParams } from "react-router";
import { z } from "zod";
import { toast } from "sonner";
import type { ExerciseType } from "@repo/types";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { useAdminCoursesFirestoreQuery } from "@/features/content/shared/admin-firestore-queries";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import { LessonListeningAudioPlaylistField } from "@/features/lessons/LessonListeningAudioPlaylistField";
import { ExerciseRowCard } from "@/features/exercises/components/ExerciseRowCard";
import { ExerciseLessonAutoFillPanel } from "@/features/exercises/components/ExerciseLessonAutoFillPanel";
import {
  emptyExerciseItem,
  normalizeExerciseSection,
  type CreateExercisesValues,
} from "@/features/exercises/schemas";
import {
  getExercisePayloadTemplate,
  parseJsonObject,
  toCourseOptions,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { EXERCISE_REQUIRED_PAYLOAD_KEYS } from "@/features/exercises/schemas";
import { useAdminAuthStore } from "@/stores/auth-store";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";
import {
  createAdminTestPaperData,
  deleteAdminTestPaperData,
  fetchAdminTestPaperData,
  type IAdminTestPaper,
  updateAdminTestPaperData,
  updateAdminTestPaperPublication,
} from "./services/admin-test-paper-data.service";

const HSK3_ROWS: Array<{
  type: ExerciseType;
  section: "Listening" | "Reading" | "Writing";
}> = [
  { type: "listen-choose-picture", section: "Listening" },
  { type: "listen-decide-true-false-sentence", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "match-sentences", section: "Reading" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "choose-right-answers", section: "Reading" },
  { type: "rearrange-words", section: "Writing" },
];
const HSK4_ROWS: Array<{
  type: ExerciseType;
  section: "Listening" | "Reading" | "Writing";
}> = [
  { type: "listen-decide-true-false-sentence", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "rearrange-sentences", section: "Reading" },
  { type: "choose-right-answers", section: "Reading" },
  { type: "rearrange-words", section: "Writing" },
  { type: "picture-to-sentence", section: "Writing" },
];

const testPaperSchema = z.object({
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  audioUrls: z.array(z.string()).default([]),
  isPublished: z.boolean().default(false),
  items: z
    .array(
      z.object({
        type: z.string(),
        section: z.string(),
        titleZh: z.string().min(1),
        titleEn: z.string().min(1),
        order: z.coerce.number(),
        audioUrl: z.string(),
        payloadJson: z.string().min(2),
      }),
    )
    .min(1),
});
type TestPaperFormValues = z.infer<typeof testPaperSchema>;

type Props = { accessToken: string };

function rowsForLevel(level: number, start: number) {
  const sequence = level === 3 ? HSK3_ROWS : HSK4_ROWS;
  return sequence.map(({ type, section }, offset) => ({
    ...emptyExerciseItem,
    type,
    section,
    order: start + offset,
    payloadJson: getExercisePayloadTemplate(type),
  }));
}

function paperToForm(paper: IAdminTestPaper): TestPaperFormValues {
  return {
    titleZh: paper.titleZh,
    titleEn: paper.titleEn,
    audioUrls: paper.audioUrls,
    isPublished: paper.isPublished,
    items: paper.items.map((item) => {
      const payload = { ...item } as Record<string, unknown>;
      delete payload._id;
      delete payload.course;
      delete payload.testPaper;
      delete payload.type;
      delete payload.section;
      delete payload.title;
      delete payload.order;
      delete payload.createdAt;
      delete payload.updatedAt;
      return {
        type: item.type,
        section: normalizeExerciseSection(item.section, item.type),
        titleZh: item.title.zh,
        titleEn: item.title.en,
        order: item.order,
        audioUrl:
          typeof item.audio === "string"
            ? item.audio
            : typeof item.audioUrl === "string"
              ? item.audioUrl
              : "",
        payloadJson: JSON.stringify(payload, null, 2),
      };
    }),
  };
}

export function TestPapersManager({ accessToken }: Props) {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const storedCourseId = useCurriculumScopeStore((state) => state.courseId);
  const setStoredCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const [courseId, setCourseId] = useState(storedCourseId);
  const [papers, setPapers] = useState<IAdminTestPaper[]>([]);
  const [editing, setEditing] = useState<IAdminTestPaper | null>(null);
  const [view, setView] = useState<"form" | "manage">(
    searchParams.get("mode") === "manage" ? "manage" : "form",
  );
  const [formSeed, setFormSeed] = useState(0);
  const [status, setStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingPublicationId, setTogglingPublicationId] = useState("");
  const coursesQuery = useAdminCoursesFirestoreQuery();
  const courses = coursesQuery.data ?? [];
  const selectedCourse = courses.find((course) => course._id === courseId);
  const access = useAdminAuthStore((state) => state.accessToken) ?? accessToken;
  const [isNearTop, setIsNearTop] = useState(true);

  useEffect(() => {
    const requestedView = searchParams.get("mode");
    if (requestedView === "form" || requestedView === "manage") {
      setView(requestedView);
    }
  }, [searchParams]);

  useEffect(() => {
    if (storedCourseId && storedCourseId !== courseId) {
      setCourseId(storedCourseId);
    }
  }, [courseId, storedCourseId]);

  useEffect(() => {
    let isActive = true;
    void fetchAdminTestPaperData(courseId || undefined)
      .then((items) => {
        if (isActive) {
          setPapers(items);
        }
      })
      .catch((error) => {
        if (isActive) {
          setStatus(toErrorMessage(error));
        }
      });

    return () => {
      isActive = false;
    };
  }, [courseId]);

  useEffect(() => {
    const scrollContainer = document.querySelector("main");
    if (!(scrollContainer instanceof HTMLElement)) return;

    const updateScrollState = () => {
      setIsNearTop(scrollContainer.scrollTop < 240);
    };
    updateScrollState();
    scrollContainer.addEventListener("scroll", updateScrollState, {
      passive: true,
    });
    return () => scrollContainer.removeEventListener("scroll", updateScrollState);
  }, []);

  const refresh = async () => {
    setPapers(await fetchAdminTestPaperData(courseId || undefined));
  };

  const handleCourseChange = (value: string) => {
    setCourseId(value);
    setStoredCourseId(value);
    setEditing(null);
    setStatus("");
  };

  const cancelUpdate = () => {
    setEditing(null);
    setStatus("");
    setFormSeed((seed) => seed + 1);
  };

  const scrollContainer = () => {
    const element = document.querySelector("main");
    if (!(element instanceof HTMLElement)) return;
    element.scrollTo({
      top: isNearTop ? element.scrollHeight : 0,
      behavior: "smooth",
    });
  };

  return (
    <PageScaffold
      title="Test Paper Studio"
      description="Create HSK3 and HSK4 test papers with the same question builders and audio tools used by exercises."
      actions={
        <span className="admin-pill">{papers.length} papers loaded</span>
      }
    >
      <AdminCard className="space-y-4">
        <ScopeSelectorCard
          title="Test Paper Course"
          description="Select the HSK3 or HSK4 course before creating or managing papers."
          courseOptions={toCourseOptions(courses)}
          lessonOptions={[]}
          initialCourseId={courseId}
          initialLessonId=""
          onCourseChange={handleCourseChange}
          onLessonChange={() => undefined}
          onApply={() => undefined}
        />
      </AdminCard>

      {view === "form" ? (
        <AdminCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                {editing ? "Update Test Paper" : "Create Test Paper"}
              </h3>
              <p className="text-sm text-muted-foreground">
                Reuse exercise rows, auto-fill, and upload one or more listening
                tracks.
              </p>
            </div>
            {editing ? (
              <button
                type="button"
                className="admin-button"
                onClick={cancelUpdate}
              >
                Cancel Update
              </button>
            ) : null}
          </div>
          {!selectedCourse ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select a course first.
            </p>
          ) : null}
          <GenericForm<TestPaperFormValues>
            key={`${courseId}-${editing?._id ?? "new"}-${formSeed}`}
            schema={testPaperSchema}
            initialValues={
              editing
                ? paperToForm(editing)
                : {
                    titleZh: "",
                    titleEn: "",
                    audioUrls: [],
                    isPublished: false,
                    items: selectedCourse
                      ? rowsForLevel(selectedCourse.level, 1)
                      : [emptyExerciseItem],
                  }
            }
            onSubmit={async (values) => {
              if (!selectedCourse) return;
              try {
                setIsSubmitting(true);
                const items = values.items.map((item, index) => {
                  const payload = parseJsonObject(item.payloadJson);
                  const audio =
                    item.audioUrl.trim() ||
                    (typeof payload.audio === "string"
                      ? payload.audio.trim()
                      : "");
                  if (audio) {
                    payload.audio = audio;
                    delete payload.audioUrl;
                  }
                  const missing = EXERCISE_REQUIRED_PAYLOAD_KEYS[
                    item.type as ExerciseType
                  ].filter(
                    (key) =>
                      payload[key] == null ||
                      (typeof payload[key] === "string" &&
                        !String(payload[key]).trim()),
                  );
                  if (missing.length > 0)
                    throw new Error(
                      `Question #${index + 1} is missing: ${missing.join(", ")}`,
                    );
                  return {
                    ...payload,
                    type: item.type,
                    section: item.section,
                    title: { zh: item.titleZh, en: item.titleEn },
                    order: item.order,
                    course: selectedCourse._id,
                  };
                });
                const payload = {
                  ...values,
                  course: selectedCourse._id,
                  items,
                };
                if (editing)
                  await updateAdminTestPaperData(editing._id, payload);
                else await createAdminTestPaperData(payload);
                await refresh();
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "test-papers"],
                });
                toast.success(
                  editing ? "Test paper updated" : "Test paper created",
                );
                setStatus(
                  editing
                    ? "Test paper updated successfully."
                    : "Test paper created successfully.",
                );
                setEditing(null);
                setFormSeed((seed) => seed + 1);
              } catch (error) {
                setStatus(toErrorMessage(error));
                toast.error(toErrorMessage(error));
              } finally {
                setIsSubmitting(false);
              }
            }}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <TextField name="titleZh" label="Title (Chinese)" />
              <TextField name="titleEn" label="Title (English)" />
            </div>
            <LessonListeningAudioPlaylistField
              name="audioUrls"
              label="Test Paper Listening Audio"
              accessToken={access}
              description="Upload up to five tracks. They appear in the Listening tab like lesson audio."
            />
            <CheckboxField name="isPublished" label="Publish to learners" />
            {!editing ? (
              <ExerciseLessonAutoFillPanel
                autoExpandRows
                disabled={!selectedCourse || isSubmitting}
                onStatus={setStatus}
              />
            ) : null}
            <FieldArray<TestPaperFormValues> name="items">
              {(array) => (
                <div className="space-y-4">
                  {!editing ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="admin-button"
                        disabled={selectedCourse?.level !== 3}
                        onClick={() => {
                          array.replace(rowsForLevel(3, 1));
                          setStatus(
                            "Loaded the HSK3 test paper set with 8 ordered question groups.",
                          );
                        }}
                      >
                        Add HSK3 Test Paper Set
                      </button>
                      <button
                        type="button"
                        className="admin-button"
                        disabled={selectedCourse?.level !== 4}
                        onClick={() => {
                          array.replace(rowsForLevel(4, 1));
                          setStatus(
                            "Loaded the HSK4 test paper set with 9 ordered question groups.",
                          );
                        }}
                      >
                        Add HSK4 Test Paper Set
                      </button>
                      <button
                        type="button"
                        className="admin-button"
                        onClick={() =>
                          array.append(
                            emptyExerciseItem as TestPaperFormValues["items"][number],
                          )
                        }
                      >
                        <Plus size={14} /> Add Question
                      </button>
                    </div>
                  ) : null}
                  {array.fields.map((field, index) => (
                    <ExerciseRowCard
                      key={field.id}
                      index={index}
                      editorMode="guided"
                      isEditing={Boolean(editing)}
                      canRemove={
                        !editing && array.fields.length > 1 && !isSubmitting
                      }
                      accessToken={access}
                      onRemove={() => array.remove(index)}
                      onStatus={setStatus}
                    />
                  ))}
                  <button
                    type="submit"
                    className="admin-button admin-button-primary"
                    disabled={!selectedCourse || isSubmitting}
                  >
                    {isSubmitting
                      ? "Saving..."
                      : editing
                        ? "Update Test Paper"
                        : "Create Test Paper"}
                  </button>
                </div>
              )}
            </FieldArray>
          </GenericForm>
          {status ? (
            <p className="text-sm text-muted-foreground">{status}</p>
          ) : null}
        </AdminCard>
      ) : null}

      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold">Manage Test Papers</h3>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setView("manage");
              void refresh();
            }}
          >
            Refresh
          </button>
        </div>
        {papers.map((paper) => (
          <div
            key={paper._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/50 p-3"
          >
            <div>
              <p className="font-semibold">{paper.titleEn}</p>
              <p className="text-xs text-muted-foreground">
                {paper.titleZh} · {paper.items.length} questions ·{" "}
                {paper.isPublished ? "Published" : "Draft"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="admin-button"
                onClick={() => {
                  setCourseId(paper.course);
                  setStoredCourseId(paper.course);
                  setEditing(paper);
                  setView("form");
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="admin-button"
                disabled={togglingPublicationId === paper._id}
                onClick={async () => {
                  try {
                    setTogglingPublicationId(paper._id);
                    await updateAdminTestPaperPublication(
                      paper._id,
                      !paper.isPublished,
                    );
                    await refresh();
                    await queryClient.invalidateQueries({
                      queryKey: ["admin", "test-papers"],
                    });
                    toast.success(
                      paper.isPublished
                        ? "Test paper moved to draft"
                        : "Test paper published",
                    );
                  } catch (error) {
                    toast.error(toErrorMessage(error));
                  } finally {
                    setTogglingPublicationId("");
                  }
                }}
              >
                {paper.isPublished ? "Draft" : "Publish"}
              </button>
              <button
                type="button"
                className="admin-button"
                onClick={async () => {
                  await deleteAdminTestPaperData(paper._id);
                  await refresh();
                  toast.success("Test paper deleted");
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {papers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Select a course to load test papers.
          </p>
        ) : null}
      </AdminCard>
      <button
        type="button"
        className="admin-button admin-button-primary fixed bottom-5 right-5 z-40 h-11 w-11 p-0 shadow-md"
        onClick={scrollContainer}
        aria-label={isNearTop ? "Scroll to bottom" : "Scroll to top"}
        title={isNearTop ? "Scroll to bottom" : "Scroll to top"}
      >
        {isNearTop ? <ArrowDown size={18} /> : <ArrowUp size={18} />}
      </button>
    </PageScaffold>
  );
}
