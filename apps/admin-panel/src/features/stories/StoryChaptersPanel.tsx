import { BookOpen, Edit2, Music2, Trash2, Upload } from "lucide-react";
import type { StoryChapter } from "./story.types";
import {
  DEFAULT_STORY_AUDIO_OPTIONS,
  StoryAudioOptionsControl,
  type StoryAudioGenerationOptions,
} from "./StoryAudioOptionsControl";

type AudioProgress = {
  completed: number;
  total: number;
  retrying?: { part: number; attempt: number };
};

export function StoryChaptersPanel({
  chapters,
  busyKey,
  audioText,
  audioSettings,
  audioProgress,
  onAudioTextChange,
  onAudioSettingsChange,
  onUpload,
  onGenerate,
  onEdit,
  onTogglePublish,
  onDelete,
  onDeleteAudio,
  batchAudioOptions,
  onBatchAudioOptionsChange,
  onGenerateAll,
  onRetryFailed,
  batchBusy,
  batchProgress,
  failedChapterIds,
}: {
  chapters: StoryChapter[];
  busyKey: string;
  audioText: Record<string, string>;
  audioSettings: Record<string, StoryAudioGenerationOptions>;
  audioProgress: Record<string, AudioProgress>;
  onAudioTextChange: (chapterId: string, text: string) => void;
  onAudioSettingsChange: (
    chapterId: string,
    options: StoryAudioGenerationOptions,
  ) => void;
  onUpload: (chapter: StoryChapter, file?: File) => void;
  onGenerate: (
    chapter: StoryChapter,
    options: StoryAudioGenerationOptions,
  ) => void;
  onEdit: (chapter: StoryChapter) => void;
  onTogglePublish: (chapter: StoryChapter) => void;
  onDelete: (chapter: StoryChapter) => void;
  onDeleteAudio: (chapter: StoryChapter) => void;
  batchAudioOptions: StoryAudioGenerationOptions;
  onBatchAudioOptionsChange: (options: StoryAudioGenerationOptions) => void;
  onGenerateAll: () => void;
  onRetryFailed: () => void;
  batchBusy: boolean;
  batchProgress: { completed: number; total: number } | null;
  failedChapterIds: string[];
}) {
  return (
    <section className="rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <BookOpen size={18} /> Chapters & audio
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Select a voice and speed, then generate narration for every chapter.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <StoryAudioOptionsControl
            value={batchAudioOptions}
            onChange={onBatchAudioOptionsChange}
            compact
          />
          <button
            type="button"
            disabled={batchBusy || !chapters.length}
            onClick={onGenerateAll}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Music2 size={14} />
            {batchBusy ? "Generating all..." : "Generate all audio"}
          </button>
          {failedChapterIds.length ? (
            <button
              type="button"
              disabled={batchBusy}
              onClick={onRetryFailed}
              className="inline-flex h-10 items-center rounded-md border border-destructive/30 px-3 text-xs font-semibold text-destructive disabled:opacity-50"
            >
              Retry failed ({failedChapterIds.length})
            </button>
          ) : null}
        </div>
      </div>
      {batchBusy && batchProgress ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Generating chapter {batchProgress.completed}/{batchProgress.total}
        </p>
      ) : null}

      <div className="mt-4 grid gap-2">
        {chapters.map((chapter) => {
          const progress = audioProgress[chapter._id];
          const isGenerating = busyKey === `${chapter._id}:generate`;
          const hasAudio = Boolean(
            chapter.audioUrl || chapter.audioSegments?.length,
          );
          return (
            <article
              key={chapter._id}
              className="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border p-3"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-bold">
                  {chapter.chapterNumber}. {chapter.titleEn}{" "}
                  <span className="font-normal text-muted-foreground">
                    {chapter.titleZh}
                  </span>
                </h3>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {chapter.sentences?.length ?? 0} paragraphs · {chapter.wordCount} words ·{" "}
                  {chapter.publishStatus} · {hasAudio ? "audio ready" : "no audio"}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEdit(chapter)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-semibold"
                >
                  <Edit2 size={12} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePublish(chapter)}
                  className="rounded-md border border-border px-2 py-1.5 text-xs font-semibold"
                >
                  {chapter.publishStatus === "published" ? "Unpublish" : "Publish"}
                </button>
                <button
                  type="button"
                  aria-label={`Delete chapter ${chapter.chapterNumber}`}
                  onClick={() => onDelete(chapter)}
                  className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {isGenerating && progress ? (
                <p className="w-full text-xs text-muted-foreground">
                  {progress.retrying
                    ? `Retrying part ${progress.retrying.part} (attempt ${progress.retrying.attempt}/3)`
                    : `${progress.completed}/${progress.total} parts`}
                </p>
              ) : null}
              {hasAudio ? (
                <p className="w-full text-xs text-muted-foreground">
                  Audio ready ·{" "}
                  <button
                    type="button"
                    onClick={() => onDeleteAudio(chapter)}
                    className="text-destructive hover:underline"
                  >
                    Remove audio
                  </button>
                </p>
              ) : null}
              <details className="w-full">
                <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
                  Advanced audio
                </summary>
                <textarea
                  rows={2}
                  value={audioText[chapter._id] ?? chapter.rawText}
                  onChange={(event) =>
                    onAudioTextChange(chapter._id, event.target.value)
                  }
                  className="admin-input mt-2 font-serif"
                  aria-label={`Narration text for ${chapter.titleEn}`}
                />
                <StoryAudioOptionsControl
                  value={
                    audioSettings[chapter._id] ??
                    DEFAULT_STORY_AUDIO_OPTIONS
                  }
                  onChange={(options) =>
                    onAudioSettingsChange(chapter._id, options)
                  }
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold">
                    <Upload size={14} /> Upload audio
                    <input
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={(event) => {
                        onUpload(chapter, event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      onGenerate(
                        chapter,
                        audioSettings[chapter._id] ??
                          DEFAULT_STORY_AUDIO_OPTIONS,
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    <Music2 size={14} /> Generate only this
                  </button>
                </div>
              </details>
            </article>
          );
        })}
      </div>
      {!chapters.length ? (
        <p className="mt-4 rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Select a story to manage its chapters.
        </p>
      ) : null}
    </section>
  );
}
