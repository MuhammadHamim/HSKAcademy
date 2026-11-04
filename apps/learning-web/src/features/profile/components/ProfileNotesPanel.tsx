import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  FilePlus2,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { isRichTextEmpty, RichTextContent, RichTextEditor } from "@repo/ui";
import { useAuth } from "@/hooks/useAuth";
import {
  createLearnerNote,
  deleteLearnerNote,
  updateLearnerNote,
  watchLearnerNotes,
  type LearnerNote,
} from "@/features/profile/services/learner-notes.service";

type NoteDraft = {
  title: string;
  body: string;
};

const EMPTY_DRAFT: NoteDraft = { title: "", body: "" };

function formatNoteDate(value?: LearnerNote["updatedAt"]) {
  return (
    value?.toDate().toLocaleDateString(undefined, {
      dateStyle: "medium",
    }) ?? "Just now"
  );
}

export function ProfileNotesPanel() {
  const { firebaseUser } = useAuth();
  const [notes, setNotes] = useState<LearnerNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [draft, setDraft] = useState<NoteDraft>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firebaseUser) {
      setNotes([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    return watchLearnerNotes(
      firebaseUser.uid,
      (items) => {
        setNotes(items);
        setLoading(false);
      },
      () => {
        setError("Your notes could not be loaded. Please try again.");
        setLoading(false);
      },
    );
  }, [firebaseUser]);

  const activeNote = useMemo(
    () => notes.find((note) => note.id === activeNoteId) ?? null,
    [activeNoteId, notes],
  );

  const startNew = () => {
    setActiveNoteId(null);
    setDraft(EMPTY_DRAFT);
  };

  const startEditing = (note: LearnerNote) => {
    setActiveNoteId(note.id);
    setDraft({ title: note.title, body: note.body });
  };

  const save = async () => {
    if (!firebaseUser || !draft.title.trim() || isRichTextEmpty(draft.body)) {
      return;
    }

    setSaving(true);
    try {
      if (activeNote) {
        await updateLearnerNote(firebaseUser.uid, activeNote.id, draft);
        toast.success("Note updated.");
      } else {
        await createLearnerNote(firebaseUser.uid, draft);
        toast.success("Note saved.");
      }
      startNew();
    } catch {
      toast.error("Could not save your note. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (note: LearnerNote) => {
    if (!firebaseUser || !window.confirm(`Delete “${note.title}”?`)) {
      return;
    }

    try {
      await deleteLearnerNote(firebaseUser.uid, note.id);
      if (activeNoteId === note.id) {
        startNew();
      }
      toast.success("Note deleted.");
    } catch {
      toast.error("Could not delete your note. Please try again.");
    }
  };

  return (
    <section className="grid min-w-0 gap-4 rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            <BookOpen size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Private workspace
            </p>
            <h2 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
              My notes
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Keep study reminders, vocabulary ideas, and learning plans in one
              private place.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90"
        >
          <Plus size={16} />
          New note
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <div className="grid min-w-0 content-start gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Saved notes</h3>
            <span className="text-xs text-muted-foreground">
              {notes.length} {notes.length === 1 ? "note" : "notes"}
            </span>
          </div>
          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
              <LoaderCircle size={18} className="mx-auto mb-2 animate-spin" />
              Loading notes…
            </div>
          ) : notes.length ? (
            notes.map((note) => (
              <article
                key={note.id}
                className={`grid min-w-0 gap-2 rounded-2xl border p-3 transition ${
                  activeNoteId === note.id
                    ? "border-primary/40 bg-primary/5"
                    : "border-border/70 bg-background hover:border-primary/30"
                }`}
              >
                <button
                  type="button"
                  onClick={() => startEditing(note)}
                  className="min-w-0 text-left"
                >
                  <span className="block truncate text-sm font-bold">
                    {note.title}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Updated {formatNoteDate(note.updatedAt)}
                  </span>
                </button>
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${note.title}`}
                    onClick={() => startEditing(note)}
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${note.title}`}
                    onClick={() => void remove(note)}
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-border px-5 py-10 text-center">
              <FilePlus2 size={22} className="mx-auto text-muted-foreground" />
              <p className="mt-3 text-sm font-semibold">No notes yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Start with a quick learning reminder.
              </p>
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-border/70 bg-background p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">
              {activeNote ? "Edit note" : "Write a note"}
            </h3>
            {activeNote ? (
              <button
                type="button"
                onClick={startNew}
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <X size={14} />
                Close
              </button>
            ) : null}
          </div>
          <input
            value={draft.title}
            onChange={(event) =>
              setDraft((current) => ({ ...current, title: event.target.value }))
            }
            maxLength={120}
            placeholder="Note title"
            className="mb-3 h-11 w-full rounded-xl border border-border bg-card px-3 text-sm outline-none transition focus:border-primary/60 focus:ring-2 focus:ring-primary/10"
          />
          <RichTextEditor
            value={draft.body}
            onChange={(body) => setDraft((current) => ({ ...current, body }))}
            placeholder="Write your study note…"
            className="min-w-0 max-w-full"
          />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-muted-foreground">
              Only you can read these notes.
            </p>
            <button
              type="button"
              onClick={() => void save()}
              disabled={
                saving || !draft.title.trim() || isRichTextEmpty(draft.body)
              }
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {saving ? "Saving…" : activeNote ? "Save changes" : "Save note"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
