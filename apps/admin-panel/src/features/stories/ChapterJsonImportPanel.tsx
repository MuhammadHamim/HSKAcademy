import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  CHAPTER_JSON_EXAMPLE,
  CHAPTER_JSON_PROMPT,
} from "./chapter-demo-content";
import { isChapterDraft, type ChapterDraft } from "./story-import.service";

export function ChapterJsonImportPanel({
  onAutoFill,
}: {
  onAutoFill: (chapter: ChapterDraft) => void;
}) {
  const [json, setJson] = useState("");
  const [preview, setPreview] = useState<ChapterDraft | null>(null);

  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  const parse = () => {
    try {
      const value: unknown = JSON.parse(json);
      if (!isChapterDraft(value)) {
        throw new Error(
          "Use one chapter object with English and Chinese titles and translated paragraph lines.",
        );
      }
      setPreview({
        titleEn: value.titleEn,
        titleZh: value.titleZh,
        titlePinyin: value.titlePinyin,
        audioUrl: value.audioUrl,
        publishStatus: value.publishStatus ?? "draft",
        focusedWords: value.focusedWords,
        paragraphs: value.paragraphs.map(({ hanzi, translation }) => ({
          hanzi,
          translation,
        })),
      });
      toast.success("Chapter JSON is ready to fill the editor.");
    } catch (error) {
      setPreview(null);
      toast.error(error instanceof Error ? error.message : "Invalid JSON.");
    }
  };

  const autoFill = () => {
    if (!preview) return;
    onAutoFill(preview);
    setJson("");
    setPreview(null);
    toast.success("Chapter fields filled. Review or edit them before saving.");
  };

  return (
    <section className="rounded-md border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Fill chapter from JSON</h2>
          <p className="text-sm text-muted-foreground">
            This chapter will be added to the selected story. You can edit every
            field after auto-fill.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            void copy(CHAPTER_JSON_PROMPT, "Prompt + chapter format copied.")
          }
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
        >
          <Copy size={15} /> Copy prompt + format
        </button>
      </div>
      <textarea
        value={json}
        onChange={(event) => setJson(event.target.value)}
        rows={14}
        placeholder={CHAPTER_JSON_EXAMPLE}
        className="admin-input mt-4 resize-y font-mono text-xs leading-5"
        aria-label="Paste chapter JSON"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={parse}
          className="rounded-md border border-border px-4 py-2 text-sm font-semibold"
        >
          Validate & preview
        </button>
        {preview ? (
          <button
            type="button"
            onClick={autoFill}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
          >
            <Check size={15} /> Auto-fill chapter fields
          </button>
        ) : null}
        <button
          type="button"
          onClick={() =>
            void copy(CHAPTER_JSON_EXAMPLE, "Chapter JSON example copied.")
          }
          className="inline-flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Copy size={14} /> Copy example only
        </button>
      </div>
      {preview ? (
        <p className="mt-3 rounded-md bg-primary/5 p-3 text-sm">
          Preview: <strong>{preview.titleEn}</strong> ·{" "}
          {preview.paragraphs.length} translated lines ·{" "}
          {preview.publishStatus ?? "draft"} ·{" "}
          {preview.focusedWords?.length ?? 0} focused words
        </p>
      ) : null}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Show exact demo JSON
        </summary>
        <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs">
          {CHAPTER_JSON_EXAMPLE}
        </pre>
      </details>
    </section>
  );
}
