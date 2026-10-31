import { BookPlus, Plus } from "lucide-react";
import type { Genre, StoryDraft } from "./story-import.service";

const GENRES: Array<{ value: Genre; label: string }> = [
  { value: "slice-of-life", label: "Slice of Life" },
  { value: "mystery", label: "Mystery" },
  { value: "romance", label: "Romance" },
  { value: "sci-fi", label: "Sci-Fi" },
  { value: "historical", label: "Historical" },
  { value: "wuxia", label: "Wuxia" },
  { value: "adventure", label: "Adventure" },
  { value: "horror", label: "Horror" },
  { value: "comedy", label: "Comedy" },
  { value: "other", label: "Other" },
];

export function StoryMetadataForm({
  value,
  existing,
  canPublish,
  busy,
  onChange,
  onSave,
  onNew,
}: {
  value: StoryDraft;
  existing: boolean;
  canPublish: boolean;
  busy: boolean;
  onChange: (value: StoryDraft) => void;
  onSave: () => void;
  onNew: () => void;
}) {
  const update = (patch: Partial<StoryDraft>) =>
    onChange({ ...value, ...patch });

  return (
    <section className="rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <BookPlus size={18} />{" "}
            {existing ? "Story details" : "Create a story"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {existing
              ? "Update story details here. Select this story to add or manage its chapters."
              : "This creates an empty story. Select it afterward to add chapters."}
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-2 text-xs font-semibold"
        >
          <Plus size={14} /> New
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="English title">
          <input
            required
            maxLength={160}
            value={value.titleEn}
            onChange={(event) => update({ titleEn: event.target.value })}
            className="admin-input"
            placeholder="The City Half Marathon"
          />
        </Field>
        <Field label="Chinese title">
          <input
            required
            maxLength={120}
            value={value.titleZh}
            onChange={(event) => update({ titleZh: event.target.value })}
            className="admin-input font-serif"
            placeholder="城市半程马拉松"
          />
        </Field>
        <Field label="Pinyin (optional)">
          <input
            value={value.titlePinyin ?? ""}
            onChange={(event) => update({ titlePinyin: event.target.value })}
            className="admin-input"
            placeholder="Auto-generated if empty"
          />
        </Field>
        <Field label="Story URL slug (optional)">
          <input
            value={value.slug ?? ""}
            onChange={(event) => update({ slug: event.target.value })}
            className="admin-input"
            placeholder="Generated from English title"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="HSK level">
            <select
              value={value.hskLevel}
              onChange={(event) =>
                update({ hskLevel: Number(event.target.value) })
              }
              className="admin-input"
            >
              {Array.from({ length: 9 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  HSK {index + 1}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Genre">
            <select
              value={value.genre}
              onChange={(event) =>
                update({ genre: event.target.value as Genre })
              }
              className="admin-input"
            >
              {GENRES.map((genre) => (
                <option key={genre.value} value={genre.value}>
                  {genre.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Tags (comma separated)">
          <input
            value={(value.tags ?? []).join(", ")}
            onChange={(event) =>
              update({
                tags: event.target.value
                  .split(",")
                  .map((tag) => tag.trim())
                  .filter(Boolean),
              })
            }
            className="admin-input"
            placeholder="school, daily life"
          />
        </Field>
        <label className="flex items-center justify-between gap-3 self-end rounded-md border border-border px-3 py-2.5 text-sm font-medium">
          Featured story
          <input
            type="checkbox"
            checked={value.isFeatured ?? false}
            onChange={(event) => update({ isFeatured: event.target.checked })}
            className="h-4 w-4 accent-primary"
          />
        </label>
        <Field label="Story visibility">
          <select
            value={value.publishStatus ?? "draft"}
            onChange={(event) =>
              update({
                publishStatus: event.target.value as "draft" | "published",
              })
            }
            className="admin-input"
          >
            <option value="draft">Draft</option>
            <option value="published" disabled={!canPublish}>
              Published
            </option>
          </select>
        </Field>
        <Field label="Short description">
          <textarea
            required
            maxLength={2000}
            rows={3}
            value={value.description}
            onChange={(event) => update({ description: event.target.value })}
            className="admin-input resize-y"
            placeholder="A brief introduction to this story."
          />
        </Field>
        <Field label="Chinese description (optional)">
          <textarea
            maxLength={2000}
            rows={3}
            value={value.descriptionZh ?? ""}
            onChange={(event) => update({ descriptionZh: event.target.value })}
            className="admin-input resize-y font-serif"
            placeholder="故事简介。"
          />
        </Field>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onSave}
        className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
      >
        <BookPlus size={16} />{" "}
        {existing ? "Save story details" : "Create empty story"}
      </button>
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: import("react").ReactNode;
}) {
  return (
    <label className="block text-xs font-semibold">
      {label}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}
