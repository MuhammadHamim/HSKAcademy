import { useEffect } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { BookOpen, Check } from "lucide-react";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { pinyin } from "pinyin-pro";
import type { ChapterDraft } from "./story-import.service";
import { ChapterLineEditor } from "./ChapterLineEditor";

export type { ChapterDraft } from "./story-import.service";

export function ManualChapterForm({
  value,
  editing,
  busy,
  accessToken,
  onChange,
  onSave,
  onCancel,
}: {
  value: ChapterDraft;
  editing: boolean;
  busy: boolean;
  accessToken: string;
  onChange: (value: ChapterDraft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const audioForm = useForm<{ audioUrl: string }>({
    defaultValues: { audioUrl: value.audioUrl ?? "" },
  });
  const audioUrl = useWatch({ control: audioForm.control, name: "audioUrl" });
  const { setValue } = audioForm;

  useEffect(() => {
    const nextAudioUrl = value.audioUrl ?? "";
    if (nextAudioUrl !== (audioUrl ?? "")) {
      setValue("audioUrl", nextAudioUrl, {
        shouldDirty: false,
        shouldValidate: false,
      });
    }
  }, [audioUrl, setValue, value.audioUrl]);

  useEffect(() => {
    const nextAudioUrl = audioUrl?.trim() ?? "";
    if (nextAudioUrl !== (value.audioUrl?.trim() ?? "")) {
      onChange({ ...value, audioUrl: nextAudioUrl });
    }
  }, [audioUrl, onChange, value]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
      className="rounded-md border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <BookOpen size={18} /> {editing ? "Edit chapter" : "Add a chapter"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Add each Chinese line with its English meaning.
          </p>
        </div>
        {editing ? (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            Cancel edit
          </button>
        ) : null}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold">
          Chapter title (English)
          <input
            required
            maxLength={160}
            value={value.titleEn}
            onChange={(event) =>
              onChange({ ...value, titleEn: event.target.value })
            }
            className="admin-input mt-1.5"
          />
        </label>
        <label className="block text-xs font-semibold">
          Chapter title (Chinese)
          <input
            required
            maxLength={120}
            value={value.titleZh}
            onChange={(event) =>
              onChange({ ...value, titleZh: event.target.value })
            }
            className="admin-input mt-1.5 font-serif"
          />
        </label>
        <label className="block text-xs font-semibold sm:col-span-2">
          Chapter status
          <select
            value={value.publishStatus ?? "draft"}
            onChange={(event) =>
              onChange({
                ...value,
                publishStatus: event.target.value as "draft" | "published",
              })
            }
            className="admin-input mt-1.5 sm:max-w-xs"
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Chapter pinyin:{" "}
        {value.titleZh.trim()
          ? pinyin(value.titleZh.trim())
          : "Enter a Chinese title to generate it."}
      </p>
      <label className="mt-4 block text-xs font-semibold">
        Focused vocabulary / words (optional)
        <textarea
          rows={2}
          value={(value.focusedWords ?? []).join(", ")}
          onChange={(event) =>
            onChange({
              ...value,
              focusedWords: event.target.value
                .split(",")
                .map((word) => word.trim())
                .filter(Boolean),
            })
          }
          className="admin-input mt-1.5 font-serif"
          placeholder="遇见, 散步, 重要"
        />
        <span className="mt-1 block font-normal text-muted-foreground">
          Add Chinese words separated by commas. Meanings are loaded from the
          existing vocabulary collection.
        </span>
      </label>
      <div className="mt-4 rounded-md border border-border/70 bg-background p-3">
        <FormProvider {...audioForm}>
          <AudioUrlField
            name="audioUrl"
            label="Chapter audio"
            accessToken={accessToken}
            placeholder="Paste an audio URL"
            description="Upload an audio file or paste a hosted audio link."
          />
        </FormProvider>
      </div>
      <div className="mt-4">
        <ChapterLineEditor
          lines={value.paragraphs}
          onChange={(paragraphs) => onChange({ ...value, paragraphs })}
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
        >
          <Check size={15} />{" "}
          {busy ? "Saving…" : editing ? "Save chapter" : "Create chapter"}
        </button>
      </div>
    </form>
  );
}
