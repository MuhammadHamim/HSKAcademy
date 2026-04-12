import { GenericForm } from "@repo/forms";
import type { CourseBulkLessonItems } from "@/features/content/shared/courseBulkImport";
import { CourseDraftFormSync } from "@/features/content/shared/CourseDraftFormSync";
import { ReadingItemsFormSection } from "@/features/readings/ReadingItemsFormSection";
import {
  createReadingsSchema,
  emptyReadingItem,
  type CreateReadingsValues,
} from "@/features/readings/schemas";

type ReadingCourseLessonDraft =
  CourseBulkLessonItems<CreateReadingsValues["items"][number]>;

type ReadingCourseDraftEditorProps = {
  lessons: ReadingCourseLessonDraft[];
  accessToken: string;
  formSeed: number;
  disabled?: boolean;
  isUploading?: boolean;
  onChange: (lessons: ReadingCourseLessonDraft[]) => void;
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

function createEmptyContentBlock(order: number) {
  return {
    narrator: "",
    textZh: "",
    textPinyin: "",
    textEn: "",
    textAudio: "",
    order,
  };
}

function normalizeReadingItems(
  items: CreateReadingsValues["items"],
): CreateReadingsValues["items"] {
  return items.map((item, index) => {
    const content = Array.isArray(item.content) && item.content.length > 0
      ? item.content
      : [createEmptyContentBlock(1)];

    return {
      ...item,
      titleZh: item.titleZh ?? "",
      titlePinyin: item.titlePinyin ?? "",
      titleEn: item.titleEn ?? "",
      listeningUrl: item.listeningUrl ?? "",
      order: normalizeOrder(item.order, index + 1),
      content: content.map((block, blockIndex) => ({
        ...block,
        narrator: block.narrator ?? "",
        textZh: block.textZh ?? "",
        textPinyin: block.textPinyin ?? "",
        textEn: block.textEn ?? "",
        textAudio: block.textAudio ?? "",
        order: normalizeOrder(block.order, blockIndex + 1),
      })),
    };
  });
}

function ensureLessonItems(
  items: CreateReadingsValues["items"],
): CreateReadingsValues["items"] {
  if (items.length > 0) {
    return normalizeReadingItems(items);
  }

  return normalizeReadingItems([
    {
      ...emptyReadingItem,
      content: [createEmptyContentBlock(1)],
    },
  ]);
}

function itemsSnapshot(items: CreateReadingsValues["items"]): string {
  return JSON.stringify(items);
}

export function ReadingCourseDraftEditor({
  lessons,
  accessToken,
  formSeed,
  disabled = false,
  isUploading = false,
  onChange,
  onUpload,
  onClear,
}: ReadingCourseDraftEditorProps) {
  const sortedLessons = [...lessons].sort(
    (left, right) => left.lessonOrder - right.lessonOrder,
  );

  const totalItems = sortedLessons.reduce(
    (sum, lesson) => sum + lesson.items.length,
    0,
  );
  const totalBlocks = sortedLessons.reduce(
    (sum, lesson) =>
      sum +
      lesson.items.reduce(
        (itemSum, item) => itemSum + (item.content?.length ?? 0),
        0,
      ),
    0,
  );

  const blocked = disabled || isUploading;

  const updateLessonItems = (
    lessonOrder: number,
    nextItems: CreateReadingsValues["items"],
  ) => {
    const normalizedItems = normalizeReadingItems(nextItems);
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
            Whole Course Draft (Readings)
          </h4>
          <p className="text-xs text-muted-foreground">
            All auto-filled lessons reuse the same form sections as lesson
            create/edit. Review and upload when ready.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {sortedLessons.length} lesson(s), {totalItems} reading item(s),{" "}
            {totalBlocks} content block(s)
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
            key={`reading-course-lesson-${lesson.lessonOrder}`}
            className="space-y-3 rounded-md border border-border/40 bg-muted/20 p-3"
          >
            <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Lesson {lesson.lessonOrder} ({lesson.items.length} reading item(s))
            </h5>

            <GenericForm<CreateReadingsValues>
              key={`reading-course-lesson-form-${formSeed}-${lesson.lessonOrder}`}
              schema={createReadingsSchema}
              initialValues={{
                items: ensureLessonItems(lesson.items),
              }}
              onSubmit={async () => undefined}
              className="space-y-4"
            >
              <CourseDraftFormSync<
                CreateReadingsValues,
                CreateReadingsValues["items"][number]
              >
                enabled={!blocked}
                fieldName={"items"}
                onItemsChange={(items) => {
                  updateLessonItems(lesson.lessonOrder, items);
                }}
              />

              <ReadingItemsFormSection
                accessToken={accessToken}
                disableMutations={blocked}
                lockStructure={false}
                showAddItemButton
                addItemButtonLabel="Add Reading Item"
              />
            </GenericForm>
          </div>
        ))}
      </div>
    </div>
  );
}
