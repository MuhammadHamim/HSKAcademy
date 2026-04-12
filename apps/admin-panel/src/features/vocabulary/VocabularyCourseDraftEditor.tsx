import { GenericForm } from "@repo/forms";
import type { CourseBulkLessonItems } from "@/features/content/shared/courseBulkImport";
import { CourseDraftFormSync } from "@/features/content/shared/CourseDraftFormSync";
import { VocabularyItemsFormSection } from "@/features/vocabulary/VocabularyItemsFormSection";
import {
  createVocabularySchema,
  emptyVocabularyItem,
  type CreateVocabularyValues,
} from "@/features/vocabulary/schemas";

type VocabularyCourseLessonDraft =
  CourseBulkLessonItems<CreateVocabularyValues["items"][number]>;

type VocabularyCourseDraftEditorProps = {
  lessons: VocabularyCourseLessonDraft[];
  accessToken: string;
  formSeed: number;
  readingOptionsByLessonOrder?: Record<
    number,
    Array<{ value: string; label?: string; text?: string }>
  >;
  disabled?: boolean;
  isUploading?: boolean;
  onChange: (lessons: VocabularyCourseLessonDraft[]) => void;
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

function normalizeVocabularyItems(
  items: CreateVocabularyValues["items"],
): CreateVocabularyValues["items"] {
  return items.map((item, index) => ({
    ...item,
    reading: item.reading ?? "",
    titleZh: item.titleZh ?? "",
    pinyin: item.pinyin ?? "",
    titleEn: item.titleEn ?? "",
    partsOfSpeech: item.partsOfSpeech ?? "",
    audioUrl: item.audioUrl ?? "",
    order: normalizeOrder(item.order, index + 1),
  }));
}

function ensureLessonItems(
  items: CreateVocabularyValues["items"],
): CreateVocabularyValues["items"] {
  if (items.length > 0) {
    return normalizeVocabularyItems(items);
  }

  return normalizeVocabularyItems([
    {
      ...emptyVocabularyItem,
      reading: "",
    },
  ]);
}

function itemsSnapshot(items: CreateVocabularyValues["items"]): string {
  return JSON.stringify(items);
}

export function VocabularyCourseDraftEditor({
  lessons,
  accessToken,
  formSeed,
  readingOptionsByLessonOrder = {},
  disabled = false,
  isUploading = false,
  onChange,
  onUpload,
  onClear,
}: VocabularyCourseDraftEditorProps) {
  const sortedLessons = [...lessons].sort(
    (left, right) => left.lessonOrder - right.lessonOrder,
  );

  const totalItems = sortedLessons.reduce(
    (sum, lesson) => sum + lesson.items.length,
    0,
  );

  const blocked = disabled || isUploading;

  const updateLessonItems = (
    lessonOrder: number,
    nextItems: CreateVocabularyValues["items"],
  ) => {
    const normalizedItems = normalizeVocabularyItems(nextItems);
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
            Whole Course Draft (Vocabulary)
          </h4>
          <p className="text-xs text-muted-foreground">
            All lessons reuse the same vocabulary form sections as lesson
            create/edit. Review and upload when ready.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {sortedLessons.length} lesson(s), {totalItems} vocabulary item(s)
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
            key={`vocabulary-course-lesson-${lesson.lessonOrder}`}
            className="space-y-3 rounded-md border border-border/40 bg-muted/20 p-3"
          >
            <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Lesson {lesson.lessonOrder} ({lesson.items.length} vocabulary item(s))
            </h5>

            <GenericForm<CreateVocabularyValues>
              key={`vocabulary-course-lesson-form-${formSeed}-${lesson.lessonOrder}`}
              schema={createVocabularySchema}
              initialValues={{
                items: ensureLessonItems(lesson.items),
              }}
              onSubmit={async () => undefined}
              className="space-y-4"
            >
              <CourseDraftFormSync<
                CreateVocabularyValues,
                CreateVocabularyValues["items"][number]
              >
                enabled={!blocked}
                fieldName={"items"}
                onItemsChange={(items) => {
                  updateLessonItems(lesson.lessonOrder, items);
                }}
              />

              <VocabularyItemsFormSection
                accessToken={accessToken}
                disableMutations={blocked}
                lockStructure={false}
                showAddItemButton
                addItemButtonLabel="Add Vocabulary Row"
                readingFieldMode="select"
                readingOptionsByLessonOrder={readingOptionsByLessonOrder}
                lessonOrder={lesson.lessonOrder}
                readingPlaceholder="Not linked to a reading"
                readingDisabled={blocked}
                defaultReadingId=""
              />
            </GenericForm>
          </div>
        ))}
      </div>
    </div>
  );
}
