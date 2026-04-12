import { GenericForm } from "@repo/forms";
import type { CourseBulkLessonItems } from "@/features/content/shared/courseBulkImport";
import { CourseDraftFormSync } from "@/features/content/shared/CourseDraftFormSync";
import { GrammarItemsFormSection } from "@/features/grammar/GrammarItemsFormSection";
import {
  createGrammarSchema,
  emptyGrammarItem,
  type CreateGrammarValues,
} from "@/features/grammar/schemas";

type GrammarCourseLessonDraft =
  CourseBulkLessonItems<CreateGrammarValues["items"][number]>;

type GrammarCourseDraftEditorProps = {
  lessons: GrammarCourseLessonDraft[];
  accessToken: string;
  formSeed: number;
  readingOptionsByLessonOrder?: Record<
    number,
    Array<{ value: string; label?: string; text?: string }>
  >;
  disabled?: boolean;
  isUploading?: boolean;
  onChange: (lessons: GrammarCourseLessonDraft[]) => void;
  onUpload: () => void;
  onClear: () => void;
};

function normalizeOrder(value: unknown, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(0, Math.trunc(parsed));
}

function createEmptyExample(order: number) {
  return {
    textZh: "",
    textPinyin: "",
    textEn: "",
    textAudio: "",
    order,
  };
}

function normalizeGrammarItems(
  items: CreateGrammarValues["items"],
): CreateGrammarValues["items"] {
  return items.map((item, index) => {
    const examples = Array.isArray(item.examples) && item.examples.length > 0
      ? item.examples
      : [createEmptyExample(1)];

    return {
      ...item,
      reading: item.reading ?? "",
      title: item.title ?? "",
      explanation: item.explanation ?? "",
      structure: item.structure ?? "",
      order: normalizeOrder(item.order, index + 1),
      examples: examples.map((example, exampleIndex) => ({
        ...example,
        textZh: example.textZh ?? "",
        textPinyin: example.textPinyin ?? "",
        textEn: example.textEn ?? "",
        textAudio: example.textAudio ?? "",
        order: normalizeOrder(example.order, exampleIndex + 1),
      })),
    };
  });
}

function ensureLessonItems(
  items: CreateGrammarValues["items"],
): CreateGrammarValues["items"] {
  if (items.length > 0) {
    return normalizeGrammarItems(items);
  }

  return normalizeGrammarItems([
    {
      ...emptyGrammarItem,
      reading: "",
      examples: [createEmptyExample(1)],
    },
  ]);
}

function itemsSnapshot(items: CreateGrammarValues["items"]): string {
  return JSON.stringify(items);
}

export function GrammarCourseDraftEditor({
  lessons,
  accessToken,
  formSeed,
  readingOptionsByLessonOrder = {},
  disabled = false,
  isUploading = false,
  onChange,
  onUpload,
  onClear,
}: GrammarCourseDraftEditorProps) {
  const sortedLessons = [...lessons].sort(
    (left, right) => left.lessonOrder - right.lessonOrder,
  );

  const totalItems = sortedLessons.reduce(
    (sum, lesson) => sum + lesson.items.length,
    0,
  );
  const totalExamples = sortedLessons.reduce(
    (sum, lesson) =>
      sum +
      lesson.items.reduce(
        (itemSum, item) => itemSum + (item.examples?.length ?? 0),
        0,
      ),
    0,
  );

  const blocked = disabled || isUploading;

  const updateLessonItems = (
    lessonOrder: number,
    nextItems: CreateGrammarValues["items"],
  ) => {
    const normalizedItems = normalizeGrammarItems(nextItems);
    let hasChange = false;

    const nextLessons = lessons.map((lesson) => {
      if (lesson.lessonOrder !== lessonOrder) {
        return lesson;
      }

      if (itemsSnapshot(lesson.items) === itemsSnapshot(normalizedItems)) {
        return lesson;
      }

      hasChange = true;
      return {
        ...lesson,
        items: normalizedItems,
      };
    });

    if (!hasChange) {
      return;
    }

    onChange(nextLessons);
  };

  return (
    <div className="space-y-4 rounded-md border border-border/50 bg-card/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Whole Course Draft (Grammar)
          </h4>
          <p className="text-xs text-muted-foreground">
            All lessons reuse the same grammar form sections as lesson create/edit.
            Review and upload when ready.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {sortedLessons.length} lesson(s), {totalItems} grammar point(s),{" "}
            {totalExamples} example(s)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="admin-button"
            disabled={blocked}
            onClick={onClear}
          >
            Clear Draft
          </button>
          <button
            type="button"
            className="admin-button admin-button-primary"
            disabled={blocked}
            onClick={onUpload}
          >
            {isUploading ? "Uploading..." : "Upload Reviewed Course Draft"}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {sortedLessons.map((lesson) => (
          <div
            key={`grammar-course-lesson-${lesson.lessonOrder}`}
            className="space-y-3 rounded-md border border-border/40 bg-muted/20 p-3"
          >
            <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Lesson {lesson.lessonOrder} ({lesson.items.length} grammar point(s))
            </h5>

            <GenericForm<CreateGrammarValues>
              key={`grammar-course-lesson-form-${formSeed}-${lesson.lessonOrder}`}
              schema={createGrammarSchema}
              initialValues={{
                items: ensureLessonItems(lesson.items),
              }}
              onSubmit={async () => undefined}
              className="space-y-4"
            >
              <CourseDraftFormSync<
                CreateGrammarValues,
                CreateGrammarValues["items"][number]
              >
                enabled={!blocked}
                fieldName={"items"}
                onItemsChange={(items) => {
                  updateLessonItems(lesson.lessonOrder, items);
                }}
              />

              <GrammarItemsFormSection
                accessToken={accessToken}
                disableMutations={blocked}
                lockStructure={false}
                showAddItemButton
                addItemButtonLabel="Add Grammar Point"
                readingFieldMode="select"
                readingOptionsByLessonOrder={readingOptionsByLessonOrder}
                lessonOrder={lesson.lessonOrder}
                readingPlaceholder="Not linked to a reading"
                readingDisabled={blocked}
              />
            </GenericForm>
          </div>
        ))}
      </div>
    </div>
  );
}
