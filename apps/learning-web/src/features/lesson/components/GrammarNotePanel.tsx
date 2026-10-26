import { useState } from "react";
import { NotebookPen, PencilLine, Plus, Trash2 } from "lucide-react";
import { isRichTextEmpty, RichTextContent } from "@repo/ui";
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
  "inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

const DANGER_BUTTON_CLASS =
  "inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-destructive/25 bg-card px-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40";

const ADD_BUTTON_CLASS =
  "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";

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
      className="grid min-w-0 gap-2.5 rounded-xl border border-border/50 bg-card/75 p-3 shadow-sm sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary shadow-sm">
            <NotebookPen className="h-4 w-4" aria-hidden />
          </span>

          <div className="grid min-w-0 gap-0.5">
            <h4 className="text-sm font-black tracking-tight text-foreground">
              My note
            </h4>
            <p className="text-[11px] leading-tight text-muted-foreground">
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
            <div className="flex flex-wrap items-center gap-1.5">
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
          placeholder="Add examples, formulas, or a memory trick…"
        />
      ) : note ? (
        <div className="min-w-0 overflow-x-auto rounded-xl border border-border/50 bg-card p-3 shadow-sm sm:p-4">
          {/^\s*</.test(note.markdown) && !note.markdown.includes("hsk-note-")
            ? <RichTextContent value={note.markdown} className="break-words [overflow-wrap:anywhere]" />
            : <MarkdownContent markdown={note.markdown} />}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-amber-300/90 bg-white/55 px-3 py-2.5 dark:border-amber-500/35 dark:bg-card/50">
          <p className="text-xs leading-relaxed text-muted-foreground">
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
