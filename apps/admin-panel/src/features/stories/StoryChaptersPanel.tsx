import {
  BookOpen,
  Edit2,
  LoaderCircle,
  Music2,
  Trash2,
  Upload,
} from "lucide-react";
import type { StoryChapter } from "./story.types";
import {
  DEFAULT_STORY_AUDIO_OPTIONS,
  StoryAudioOptionsControl,
  type StoryAudioGenerationOptions,
} from "./StoryAudioOptionsControl";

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
}: {
  chapters: StoryChapter[];
  busyKey: string;
  audioText: Record<string, string>;
  audioSettings: Record<string, StoryAudioGenerationOptions>;
  audioProgress: Record<
    string,
    {
      completed: number;
      total: number;
      retrying?: { part: number; attempt: number };
    }
  >;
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
}) {
  return (
    <section className="mt-6 rounded-md border border-border bg-card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <BookOpen size={18} /> Chapters & audio
      </h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {chapters.map((chapter) => (
          <article
            key={chapter._id}
            className="min-w-0 rounded-md border border-border p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-bold">
                {chapter.chapterNumber}. {chapter.titleEn}{" "}
                <span className="font-normal text-muted-foreground">
                  {chapter.titleZh}
                </span>
              </h3>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => onEdit(chapter)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold"
                >
                  <Edit2 size={12} /> Edit
                </button>
                <button
                  type="button"
                  aria-label={`Delete chapter ${chapter.chapterNumber}`}
                  title="Delete chapter"
                  onClick={() => onDelete(chapter)}
                  className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {chapter.sentences?.length ?? 0} translated paragraphs ·{" "}
              {chapter.wordCount} words · {chapter.publishStatus}
            </p>
            <button
              type="button"
              onClick={() => onTogglePublish(chapter)}
              className="mt-2 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold"
            >
              {chapter.publishStatus === "published"
                ? "Unpublish chapter"
                : "Publish chapter"}
            </button>
            {chapter.audioUrl && (
              <div className="mt-3 flex items-center gap-2">
                <audio className="h-9 min-w-0 flex-1" controls src={chapter.audioUrl} />
                <button
                  type="button"
                  onClick={() => onDeleteAudio(chapter)}
                  disabled={busyKey === `${chapter._id}:audio-delete`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-destructive/30 px-2 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            )}
            {chapter.audioSegments?.length ? (
              <details className="mt-3 rounded-md border border-border px-3 py-2">
                <summary className="cursor-pointer text-xs font-semibold">
                  Generated parts ({chapter.audioSegments.length})
                  {chapter.audioSegmentsStatus === "incomplete"
                    ? " · partial, retry to finish"
                    : chapter.audioSegmentsStatus === "generating"
                      ? " · generation in progress"
                      : " · ready"}
                </summary>
                <div className="mt-2 grid gap-2">
                  {chapter.audioSegments.map((segment) => (
                    <audio
                      key={`${segment.index}:${segment.url}`}
                      className="h-8 w-full"
                      controls
                      src={segment.url}
                      aria-label={`Narration part ${segment.index + 1}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAudio(chapter)}
                  disabled={busyKey === `${chapter._id}:audio-delete`}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <Trash2 size={12} /> Remove generated audio
                </button>
              </details>
            ) : null}
            <textarea
              rows={3}
              value={audioText[chapter._id] ?? chapter.rawText}
              onChange={(event) =>
                onAudioTextChange(chapter._id, event.target.value)
              }
              className="admin-input mt-3 font-serif"
              aria-label={`Narration text for ${chapter.titleEn}`}
            />
            <StoryAudioOptionsControl
              value={audioSettings[chapter._id] ?? DEFAULT_STORY_AUDIO_OPTIONS}
              onChange={(options) =>
                onAudioSettingsChange(chapter._id, options)
              }
            />
            <div className="mt-3 flex flex-wrap gap-2">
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
                disabled={busyKey === `${chapter._id}:generate`}
                onClick={() =>
                  onGenerate(
                    chapter,
                    audioSettings[chapter._id] ?? DEFAULT_STORY_AUDIO_OPTIONS,
                  )
                }
                className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
              >
                <Music2 size={14} />
                {busyKey === `${chapter._id}:generate` ? "Generating parts" : "Generate audio"}
              </button>
              {busyKey === `${chapter._id}:generate` && audioProgress[chapter._id] ? (
                <span className="self-center text-xs text-muted-foreground">
                  {audioProgress[chapter._id]?.retrying
                    ? `Retrying part ${audioProgress[chapter._id]?.retrying?.part} (attempt ${audioProgress[chapter._id]?.retrying?.attempt}/3)`
                    : `${audioProgress[chapter._id]?.completed}/${audioProgress[chapter._id]?.total} parts`}
                </span>
              ) : null}
              {busyKey.startsWith(chapter._id) && (
                <LoaderCircle size={16} className="animate-spin" />
              )}
            </div>
          </article>
        ))}
      </div>
      {!chapters.length && (
        <p className="mt-4 rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Select a story to manage its chapters.
        </p>
      )}
    </section>
  );
}
