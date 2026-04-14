import { useMemo, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import {
  GenericForm,
  SelectField,
  TextField,
  TextareaField,
} from "@repo/forms";
import type {
  IAdminExercise,
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  ImportContentType,
  IVocabulary,
} from "@repo/types";
import { z } from "zod";
import {
  useAdminCoursesFirestoreQuery,
  useAdminExercisesFirestoreQuery,
  useAdminGrammarFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminReadingsFirestoreQuery,
  useAdminVocabularyFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  createAdminExerciseData,
  deleteAdminExerciseData,
  updateAdminExerciseData,
} from "@/features/exercises/services/admin-exercise-data.service";
import {
  createAdminGrammarData,
  deleteAdminGrammarData,
  updateAdminGrammarData,
} from "@/features/grammar/services/admin-grammar-data.service";
import {
  createAdminReadingData,
  deleteAdminReadingData,
  updateAdminReadingData,
} from "@/features/readings/services/admin-reading-data.service";
import {
  createAdminVocabularyData,
  deleteAdminVocabularyData,
  updateAdminVocabularyData,
} from "@/features/vocabulary/services/admin-vocabulary-data.service";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";

type ContentManagerProps = {
  accessToken: string;
};

const baseSchema = z.object({
  contentType: z.enum(["vocabulary", "reading", "grammar", "exercises"]),
  course: z.string().min(1),
  lesson: z.string().min(1),
  order: z.coerce.number().int().min(0),
  payloadJson: z.string().min(2),
});

const defaultPayloadByType: Record<
  ImportContentType,
  Record<string, unknown>
> = {
  vocabulary: {
    titleZh: "你好",
    pinyin: "ni hao",
    titleEn: "hello",
    partsOfSpeech: "interjection",
    audioUrl: "",
  },
  reading: {
    titleZh: "课文标题",
    titleEn: "Reading Title",
    titlePinyin: "ke wen biao ti",
    listeningUrl: "",
    content: [],
  },
  grammar: {
    title: "Basic Pattern",
    explanation: "Explain grammar usage",
    structure: "Subject + Verb + Object",
    examples: [],
  },
  exercises: {
    type: "read-choose-options",
    section: "Section A",
    title: { zh: "选择正确答案", en: "Choose the right answer" },
    question: "Select one option",
    options: [
      { id: "A", text: "Option A" },
      { id: "B", text: "Option B" },
      { id: "C", text: "Option C" },
    ],
    correctOptionId: "A",
  },
};

const ADMIN_RESOURCE_BY_CONTENT_TYPE: Record<ImportContentType, string> = {
  vocabulary: "vocabulary",
  reading: "readings",
  grammar: "grammar",
  exercises: "exercises",
};

export function ContentManager({ accessToken }: ContentManagerProps) {
  const queryClient = useQueryClient();
  const [contentType, setContentType] =
    useState<ImportContentType>("vocabulary");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [editingItemId, setEditingItemId] = useState<string>("");

  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });

  const courses = (coursesQuery.data ?? []) as ICourse[];

  const lessonsQuery = useAdminLessonsFirestoreQuery(
    {
      course: selectedCourseId || undefined,
      limit: 200,
      sort: "order",
    },
    {
      enabled: Boolean(selectedCourseId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const readingContentQuery = useAdminReadingsFirestoreQuery(
    {
      lesson: selectedLessonId || undefined,
      limit: 200,
      sort: "order",
    },
    {
      enabled: Boolean(selectedLessonId && contentType === "reading"),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const vocabularyContentQuery = useAdminVocabularyFirestoreQuery(
    {
      lesson: selectedLessonId || undefined,
      limit: 200,
      sort: "order",
    },
    {
      enabled: Boolean(selectedLessonId && contentType === "vocabulary"),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const grammarContentQuery = useAdminGrammarFirestoreQuery(
    {
      lesson: selectedLessonId || undefined,
      limit: 200,
      sort: "order",
    },
    {
      enabled: Boolean(selectedLessonId && contentType === "grammar"),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const exercisesContentQuery = useAdminExercisesFirestoreQuery(
    {
      lesson: selectedLessonId || undefined,
      limit: 200,
      sort: "order",
    },
    {
      enabled: Boolean(selectedLessonId && contentType === "exercises"),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const contentItems =
    contentType === "reading"
      ? ((readingContentQuery.data ?? []) as unknown as Array<
          Record<string, unknown>
        >)
      : contentType === "vocabulary"
        ? ((vocabularyContentQuery.data ?? []) as unknown as Array<
            Record<string, unknown>
          >)
        : contentType === "grammar"
          ? ((grammarContentQuery.data ?? []) as unknown as Array<
              Record<string, unknown>
            >)
          : ((exercisesContentQuery.data ?? []) as unknown as Array<
              Record<string, unknown>
            >);

  const courseOptions = courses.map((course) => ({
    value: course._id,
    label: `${course.slug} · ${course.titleEn}`,
  }));

  const lessonOptions = (lessonsQuery.data ?? []).map((lesson) => ({
    value: lesson._id,
    label: `#${lesson.order} ${lesson.titleEn}`,
  }));

  const selectedItem = useMemo(
    () =>
      contentItems.find((item) => String(item._id) === editingItemId),
    [contentItems, editingItemId],
  );

  const initialPayload = selectedItem
    ? JSON.stringify(selectedItem, null, 2)
    : JSON.stringify(defaultPayloadByType[contentType], null, 2);

  return (
    <section>
      <h2>Content CRUD</h2>
      <div className="card">
        <GenericForm
          schema={baseSchema}
          initialValues={{
            contentType,
            course: selectedCourseId,
            lesson: selectedLessonId,
            order: Number(selectedItem?.order ?? 1),
            payloadJson: initialPayload,
          }}
          onSubmit={async (values) => {
            const parsedPayload = JSON.parse(values.payloadJson) as Record<
              string,
              unknown
            >;
            const payload = {
              ...parsedPayload,
              course: values.course,
              lesson: values.lesson,
              order: values.order,
            };

            if (editingItemId) {
              if (values.contentType === "reading") {
                await updateAdminReadingData(
                  editingItemId,
                  payload as Partial<IReading>,
                  accessToken,
                );
              } else if (values.contentType === "vocabulary") {
                await updateAdminVocabularyData(
                  editingItemId,
                  payload as Partial<IVocabulary>,
                  accessToken,
                );
              } else if (values.contentType === "grammar") {
                await updateAdminGrammarData(
                  editingItemId,
                  payload as Partial<IGrammar>,
                  accessToken,
                );
              } else {
                await updateAdminExerciseData(
                  editingItemId,
                  payload as Partial<IAdminExercise>,
                  accessToken,
                );
              }
              setEditingItemId("");
            } else {
              if (values.contentType === "reading") {
                await createAdminReadingData(
                  payload as Partial<IReading>,
                  accessToken,
                );
              } else if (values.contentType === "vocabulary") {
                await createAdminVocabularyData(
                  payload as Partial<IVocabulary>,
                  accessToken,
                );
              } else if (values.contentType === "grammar") {
                await createAdminGrammarData(
                  payload as Partial<IGrammar>,
                  accessToken,
                );
              } else {
                await createAdminExerciseData(
                  payload as Partial<IAdminExercise>,
                  accessToken,
                );
              }
            }

            await queryClient.invalidateQueries({
              queryKey: [
                "admin",
                ADMIN_RESOURCE_BY_CONTENT_TYPE[values.contentType],
              ],
            });
          }}
        >
          <div className="row">
            <div style={{ gridColumn: "span 3" }}>
              <SelectField
                name="contentType"
                label="Content Type"
                options={[
                  { value: "vocabulary", label: "Vocabulary" },
                  { value: "reading", label: "Reading" },
                  { value: "grammar", label: "Grammar" },
                  { value: "exercises", label: "Exercises" },
                ]}
              />
            </div>
            <div style={{ gridColumn: "span 4" }}>
              <SelectField
                name="course"
                label="Course"
                options={courseOptions}
                placeholder="Select course"
              />
            </div>
            <div style={{ gridColumn: "span 4" }}>
              <SelectField
                name="lesson"
                label="Lesson"
                options={lessonOptions}
                placeholder="Select lesson"
              />
            </div>
            <div style={{ gridColumn: "span 1" }}>
              <TextField name="order" type="number" label="Order" />
            </div>
            <div style={{ gridColumn: "span 12" }}>
              <TextareaField
                name="payloadJson"
                label="Type-Specific Payload JSON"
                rows={14}
              />
            </div>
          </div>

          <div className="toolbar" style={{ marginTop: "0.8rem" }}>
            <button className="button primary" type="submit">
              {editingItemId ? "Update Content" : "Create Content"}
            </button>
            {editingItemId ? (
              <button
                type="button"
                className="button"
                onClick={() => setEditingItemId("")}
              >
                Cancel Edit
              </button>
            ) : null}
          </div>
        </GenericForm>
      </div>

      <div className="card list">
        <div className="toolbar">
          <label>Live Filters</label>
          <select
            className="select"
            value={contentType}
            onChange={(event) => {
              setContentType(event.target.value as ImportContentType);
              setEditingItemId("");
            }}
          >
            <option value="vocabulary">Vocabulary</option>
            <option value="reading">Reading</option>
            <option value="grammar">Grammar</option>
            <option value="exercises">Exercises</option>
          </select>
          <select
            className="select"
            value={selectedCourseId}
            onChange={(event) => setSelectedCourseId(event.target.value)}
          >
            <option value="">All courses</option>
            {courseOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={selectedLessonId}
            onChange={(event) => setSelectedLessonId(event.target.value)}
          >
            <option value="">All lessons</option>
            {lessonOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {contentItems.map((item) =>
          (() => {
            const titleObj =
              item.title && typeof item.title === "object"
                ? (item.title as { en?: string; zh?: string })
                : null;
            const itemTitle =
              titleObj?.en ??
              (typeof item.titleEn === "string" ? item.titleEn : undefined) ??
              (typeof item.title === "string" ? item.title : undefined) ??
              (typeof item.type === "string" ? item.type : undefined) ??
              "Untitled";

            return (
              <div
                key={String(item._id)}
                className="card"
                style={{ marginBottom: 0 }}
              >
                <div
                  className="toolbar"
                  style={{ justifyContent: "space-between" }}
                >
                  <strong>{itemTitle}</strong>
                  <span className="badge">
                    order: {String(item.order ?? "-")}
                  </span>
                </div>
                <pre
                  style={{ marginBottom: "0.75rem", whiteSpace: "pre-wrap" }}
                >
                  {JSON.stringify(item, null, 2)}
                </pre>
                <div className="toolbar">
                  <button
                    type="button"
                    className="button"
                    onClick={() => setEditingItemId(String(item._id))}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={async () => {
                      if (contentType === "reading") {
                        await deleteAdminReadingData(
                          String(item._id),
                          accessToken,
                        );
                      } else if (contentType === "vocabulary") {
                        await deleteAdminVocabularyData(
                          String(item._id),
                          accessToken,
                        );
                      } else if (contentType === "grammar") {
                        await deleteAdminGrammarData(
                          String(item._id),
                          accessToken,
                        );
                      } else {
                        await deleteAdminExerciseData(
                          String(item._id),
                          accessToken,
                        );
                      }
                      await queryClient.invalidateQueries({
                        queryKey: [
                          "admin",
                          ADMIN_RESOURCE_BY_CONTENT_TYPE[contentType],
                        ],
                      });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })(),
        )}
      </div>
    </section>
  );
}

