import { Edit2, Trash2 } from "lucide-react";
import type { Story } from "./story.types";

export function StoryLibraryPanel({
  stories,
  selectedId,
  onSelect,
  onToggle,
  onDelete,
}: {
  stories: Story[];
  selectedId: string;
  onSelect: (id: string) => void;
  onToggle: (story: Story) => void;
  onDelete: (story: Story) => void;
}) {
  return (
    <section className="rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Stories in Firestore</h2>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Create each story first, then select it to add and manage its chapters.
      </p>
      <div className="mt-3 space-y-2">
        {stories.map((story) => (
          <div
            key={story._id}
            className={`flex items-center gap-2 rounded-md border p-3 ${story._id === selectedId ? "border-primary/40 bg-primary/5" : "border-border"}`}
          >
            <button
              onClick={() => onSelect(story._id)}
              className="min-w-0 flex-1 text-left"
            >
              <span className="block truncate font-semibold">
                {story.titleEn}
              </span>
              <span className="text-xs text-muted-foreground">
                HSK {story.hskLevel} · {story.totalChapters} ch ·{" "}
                {story.publishStatus}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Edit ${story.titleEn}`}
              onClick={() => onSelect(story._id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold"
            >
              <Edit2 size={12} /> Edit
            </button>
            <button
              type="button"
              aria-label={`Delete ${story.titleEn}`}
              title="Delete story and all chapters"
              onClick={() => onDelete(story)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 size={15} />
            </button>
            <button
              onClick={() => onToggle(story)}
              className="rounded-md border border-border px-2 py-1 text-xs font-semibold"
            >
              {story.publishStatus === "published" ? "Live" : "Draft"}
            </button>
          </div>
        ))}
        {!stories.length && (
          <p className="text-sm text-muted-foreground">
            No stories yet. Create your first empty story to get started.
          </p>
        )}
      </div>
    </section>
  );
}
