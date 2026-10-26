import { useState } from "react";
import { NotebookPen, PencilLine, Plus, Trash2 } from "lucide-react";
import { isRichTextEmpty } from "@repo/ui";
import { MarkdownContent } from "@/components/MarkdownContent";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { grammarNoteToEditorHtml } from "../utils/grammar-note-format";
import { useGrammarNote } from "../hooks/useGrammarNote";

type GrammarNotePanelProps = {
  courseId: string;
  lessonId: string;
  grammarPointId: string;
  grammarPointTitle: string;
};

const ACTION_BUTTON_CLASS =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-amber-300/90 bg-white px-2 text-[11px] font-semibold text-amber-900 transition-colors hover:border-amber-400 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:border-amber-500/40 dark:bg-card dark:text-amber-100 dark:hover:bg-amber-500/15";

const DANGER_BUTTON_CLASS =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-red-300 bg-white px-2 text-[11px] font-semibold text-red-700 transition-colors hover:border-red-400 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50 dark:border-red-500/40 dark:bg-card dark:text-red-200 dark:hover:bg-red-500/15";

const ADD_BUTTON_CLASS =
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-amber-800 bg-amber-700 px-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:border-amber-400/60 dark:bg-amber-600 dark:text-amber-50 dark:hover:bg-amber-500";

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "recently";
  }

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function GrammarNotePanel({
  courseId,
  lessonId,
  grammarPointId,
  grammarPointTitle,
}: GrammarNotePanelProps) {
  const { note, saveNote, removeNote } = useGrammarNote({
    courseId,
    lessonId,
    grammarPointId,
  });
  const [draft, setDraft] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const startEditing = () => {
    setDraft(note ? grammarNoteToEditorHtml(note.markdown) : "");
    setStorageError(null);
    setIsConfirmingDelete(false);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setStorageError(null);
    setIsEditing(false);
    setDraft("");
  };

  const handleSave = () => {
    const markdown = draft.trim();
    if (!markdown || isRichTextEmpty(markdown)) {
      return;
    }

    try {
      saveNote(markdown);
      setStorageError(null);
      setIsEditing(false);
      setDraft("");
    } catch (error) {
      setStorageError(
        error instanceof Error
          ? error.message
          : "Could not save the note in this browser.",
      );
    }
  };

  const handleDelete = () => {
    try {
      removeNote();
      setStorageError(null);
      setIsConfirmingDelete(false);
      setIsEditing(false);
      setDraft("");
    } catch (error) {
      setStorageError(
        error instanceof Error
          ? error.message
          : "Could not delete the note in this browser.",
      );
    }
  };

  return (
    <section
      aria-label={`Note for ${grammarPointTitle}`}
      className="grid gap-2.5 rounded-md border border-amber-200/90 bg-linear-to-br from-amber-50/80 via-white to-amber-50/40 p-3 shadow-sm dark:border-amber-500/30 dark:from-amber-950/30 dark:via-card dark:to-amber-950/15"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-300/90 bg-white/90 text-amber-800 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
            <NotebookPen className="h-4 w-4" aria-hidden />
          </span>

          <div className="grid min-w-0 gap-0.5">
            <h4 className="text-sm font-black tracking-tight text-amber-950 dark:text-amber-100">
              My note
            </h4>
            <p className="text-[11px] leading-tight text-stone-500 dark:text-muted-foreground">
              {note
                ? `Saved ${formatUpdatedAt(note.updatedAt)} · stored in this browser`
                : "Saved locally in this browser only"}
            </p>
          </div>
        </div>

        {!isEditing && note ? (
          isConfirmingDelete ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                Delete this note?
              </span>
              <button
                type="button"
                onClick={handleDelete}
                className={DANGER_BUTTON_CLASS}
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(false)}
                className={ACTION_BUTTON_CLASS}
              >
                Keep
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={startEditing}
                className={ACTION_BUTTON_CLASS}
              >
                <PencilLine className="h-3.5 w-3.5" aria-hidden />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(true)}
                className={DANGER_BUTTON_CLASS}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Delete
              </button>
            </div>
          )
        ) : null}
      </div>

      {storageError ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-200"
        >
          {storageError}
        </p>
      ) : null}

      {isEditing ? (
        <MarkdownEditor
          value={draft}
          onChange={setDraft}
          onSave={handleSave}
          onCancel={cancelEditing}
          placeholder="Write a note in Markdown — examples, formulas, or a memory trick…"
        />
      ) : note ? (
        <div className="rounded-md border border-amber-200/80 bg-white/85 px-3 py-2 dark:border-amber-500/25 dark:bg-card/80">
          <MarkdownContent markdown={note.markdown} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-amber-300/90 bg-white/55 px-3 py-2.5 dark:border-amber-500/35 dark:bg-card/50">
          <p className="text-xs leading-relaxed text-stone-600 dark:text-muted-foreground">
            Add a Markdown note to remember this grammar point.
          </p>
          <button
            type="button"
            onClick={startEditing}
            className={ADD_BUTTON_CLASS}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add note
          </button>
        </div>
      )}
    </section>
  );
}
