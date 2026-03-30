import type {
  IAdminExercise,
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  IVocabulary,
} from "@repo/types";
import { Link } from "react-router";
import { AdminCard } from "@/components/admin/PageScaffold";
import { ScrollArea } from "@/components/ui/scroll-area";

export type CurriculumSectionId =
  | "readings"
  | "vocabulary"
  | "grammar"
  | "exercises";

export type CurriculumItemAction = "duplicate" | "delete";

type LessonContentOverviewProps = {
  selectedCourse: ICourse | undefined;
  selectedLesson: ILesson | undefined;
  readings: IReading[];
  vocabulary: IVocabulary[];
  grammar: IGrammar[];
  exercises: IAdminExercise[];
  isLoading: boolean;
  onRequestItemAction?: (args: {
    sectionId: CurriculumSectionId;
    action: CurriculumItemAction;
    itemId: string;
    itemLabel: string;
  }) => void;
  actionsDisabled?: boolean;
};

type ContentSection = {
  id: CurriculumSectionId;
  title: string;
  description: string;
  managePath: string;
  count: number;
  previewItems: Array<{
    id: string;
    label: string;
    subtitle?: string;
  }>;
};

function SectionLoadingSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          key={`section-loading-row-${index}`}
          className="animate-pulse rounded-md border border-border/50 bg-muted/20 px-3 py-3"
        >
          <div className="h-3 w-1/3 rounded-md bg-muted/60" />
          <div className="mt-2 h-3 w-2/3 rounded-md bg-muted/40" />
        </div>
      ))}
    </div>
  );
}

function createContentSections({
  readings,
  vocabulary,
  grammar,
  exercises,
}: Pick<
  LessonContentOverviewProps,
  "readings" | "vocabulary" | "grammar" | "exercises"
>): ContentSection[] {
  return [
    {
      id: "readings",
      title: "Readings",
      description: "Dialogue and passage blocks for the selected lesson.",
      managePath: "/readings",
      count: readings.length,
      previewItems: readings.map((item) => ({
        id: item._id,
        label: `#${item.order} ${item.titleEn}`,
        subtitle: item.titleZh,
      })),
    },
    {
      id: "vocabulary",
      title: "Vocabulary",
      description: "Words and linked reading vocabulary entries.",
      managePath: "/vocabulary",
      count: vocabulary.length,
      previewItems: vocabulary.map((item) => ({
        id: item._id,
        label: `${item.titleZh} (${item.pinyin})`,
        subtitle: item.titleEn,
      })),
    },
    {
      id: "grammar",
      title: "Grammar",
      description: "Grammar points with structures and examples.",
      managePath: "/grammar",
      count: grammar.length,
      previewItems: grammar.map((item) => ({
        id: item._id,
        label: `#${item.order} ${item.title}`,
        subtitle: item.structure,
      })),
    },
    {
      id: "exercises",
      title: "Exercises",
      description: "Interactive exercise rows grouped by type and section.",
      managePath: "/exercises",
      count: exercises.length,
      previewItems: exercises.map((item) => ({
        id: item._id,
        label: `#${item.order} ${item.title.en}`,
        subtitle: `${item.type} • ${item.section}`,
      })),
    },
  ];
}

export function LessonContentOverview({
  selectedCourse,
  selectedLesson,
  readings,
  vocabulary,
  grammar,
  exercises,
  isLoading,
  onRequestItemAction,
  actionsDisabled = false,
}: LessonContentOverviewProps) {
  const sections = createContentSections({
    readings,
    vocabulary,
    grammar,
    exercises,
  });

  return (
    <div className="space-y-4">
      <AdminCard className="space-y-3">
        <h3 className="text-base font-bold text-foreground">Current Scope</h3>
        {!selectedCourse ? (
          <p className="text-sm text-muted-foreground">
            Select a course to start organized content management.
          </p>
        ) : !selectedLesson ? (
          <div className="space-y-2">
            <div className="text-sm font-medium text-foreground">
              {selectedCourse.titleEn}
            </div>
            <p className="text-sm text-muted-foreground">
              Select a lesson to inspect and manage all content types in one
              place.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="admin-pill">{selectedCourse.titleEn}</span>
              <span className="admin-pill">
                Lesson #{selectedLesson.order} {selectedLesson.titleEn}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Open any content studio below with this scope already selected.
            </p>
          </div>
        )}
      </AdminCard>

      <div className="grid gap-4 xl:grid-cols-2">
        {sections.map((section) => (
          <AdminCard key={section.id} className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-foreground">
                  {section.title}
                </h4>
                <p className="text-sm text-muted-foreground">
                  {section.description}
                </p>
              </div>
              <span className="admin-pill">{section.count} items</span>
            </div>

            {!selectedLesson ? (
              <p className="text-sm text-muted-foreground">
                Choose a lesson to load {section.title.toLowerCase()}.
              </p>
            ) : isLoading ? (
              <SectionLoadingSkeleton />
            ) : section.previewItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No {section.title.toLowerCase()} in this lesson yet.
              </p>
            ) : (
              <ScrollArea className="h-64 pr-3">
                <ul className="space-y-2 text-sm text-foreground">
                  {section.previewItems.map((item) => (
                    <li
                      key={`${section.id}-${item.id}`}
                      className="rounded-md border border-border/50 bg-muted/20 px-2 py-2"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-0.5">
                          <p
                            className="wrap-break-word font-medium leading-snug text-foreground"
                            title={item.label}
                          >
                            {item.label}
                          </p>
                          {item.subtitle ? (
                            <p
                              className="wrap-break-word text-xs text-muted-foreground"
                              title={item.subtitle}
                            >
                              {item.subtitle}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                          <Link
                            to={`${section.managePath}?mode=manage&edit=${encodeURIComponent(item.id)}`}
                            className="admin-button h-7 w-full px-2 text-xs sm:w-auto"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            className="admin-button h-7 w-full px-2 text-xs sm:w-auto"
                            disabled={actionsDisabled}
                            onClick={() => {
                              onRequestItemAction?.({
                                sectionId: section.id,
                                action: "duplicate",
                                itemId: item.id,
                                itemLabel: item.label,
                              });
                            }}
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            className="admin-button h-7 w-full border-destructive/30 px-2 text-xs text-destructive hover:bg-destructive/10 sm:w-auto"
                            disabled={actionsDisabled}
                            onClick={() => {
                              onRequestItemAction?.({
                                sectionId: section.id,
                                action: "delete",
                                itemId: item.id,
                                itemLabel: item.label,
                              });
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                to={`${section.managePath}?mode=manage`}
                className="admin-button admin-button-primary w-full justify-center whitespace-nowrap sm:w-auto"
              >
                Manage {section.title}
              </Link>
              <Link
                to={section.managePath}
                className="admin-button w-full justify-center whitespace-nowrap sm:w-auto"
              >
                Add {section.title}
              </Link>
            </div>
          </AdminCard>
        ))}
      </div>
    </div>
  );
}
