import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Eye,
  FilePlus2,
  FileUp,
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
import { markdownToHtml } from "@/features/profile/utils/markdown-to-html";

type NoteDraft = {
  title: string;
  body: string;
};

type NotesView = "editor" | "saved";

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState<LearnerNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [draft, setDraft] = useState<NoteDraft>(EMPTY_DRAFT);
  const [view, setView] = useState<NotesView>("editor");
  const [isReading, setIsReading] = useState(false);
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
    setIsReading(false);
    setView("editor");
  };

  const openNote = (note: LearnerNote) => {
    setActiveNoteId(note.id);
    setDraft({ title: note.title, body: note.body });
    setIsReading(true);
    setView("saved");
  };

  const editNote = (note: LearnerNote) => {
    setActiveNoteId(note.id);
    setDraft({ title: note.title, body: note.body });
    setIsReading(false);
    setView("editor");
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
    if (!firebaseUser || !window.confirm(`Delete “${note.title}”?`)) return;

    try {
      await deleteLearnerNote(firebaseUser.uid, note.id);
      if (activeNoteId === note.id) startNew();
      toast.success("Note deleted.");
    } catch {
      toast.error("Could not delete your note. Please try again.");
    }
  };

  const importMarkdown = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".md")) {
      toast.error("Please choose a Markdown (.md) file.");
      return;
    }

    try {
      const markdown = await file.text();
      const firstHeading = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
      const fallbackTitle = file.name
        .replace(/\.md$/i, "")
        .replaceAll(/[-_]+/g, " ");
      setDraft({
        title: firstHeading || fallbackTitle || "Imported note",
        body: markdownToHtml(markdown),
      });
      setActiveNoteId(null);
      setIsReading(false);
      setView("editor");
      toast.success("Markdown imported. Review it before saving.");
    } catch {
      toast.error("Could not read that Markdown file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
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
              Write, import, and review your private learning notes.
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

      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border/70 bg-background p-2">
        <button
          type="button"
          onClick={() => {
            setView("editor");
            setIsReading(false);
          }}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
            view === "editor"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <Pencil size={16} />
          Editor
        </button>
        <button
          type="button"
          onClick={() => {
            setView("saved");
            setIsReading(false);
          }}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
            view === "saved"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <FilePlus2 size={16} />
          Saved notes ({notes.length})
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

      {view === "editor" ? (
        <div className="min-w-0 rounded-2xl border border-border/70 bg-background p-3 sm:p-5">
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
            className="min-w-0 w-full max-w-full"
            contentClassName="min-h-[520px] max-h-[75vh] text-base sm:min-h-[640px] sm:max-h-[760px] sm:text-lg lg:min-h-[720px]"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,text/markdown"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importMarkdown(file);
            }}
          />
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
              >
                <FileUp size={15} />
                Import .md
              </button>
              <p className="text-[11px] text-muted-foreground">
                Markdown is converted into editable formatted content.
              </p>
            </div>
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
      ) : isReading && activeNote ? (
        <article className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-background">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 bg-muted/20 p-4 sm:p-6">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  setIsReading(false);
                  setActiveNoteId(null);
                }}
                className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft size={14} />
                All saved notes
              </button>
              <h3 className="break-words text-xl font-black tracking-tight sm:text-2xl">
                {activeNote.title}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Updated {formatNoteDate(activeNote.updatedAt)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => editNote(activeNote)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
              >
                <Pencil size={14} />
                Edit
              </button>
              <button
                type="button"
                onClick={() => void remove(activeNote)}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-destructive/20 px-3 text-xs font-semibold text-destructive hover:bg-destructive/10"
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>
          </div>
          <div className="min-w-0 overflow-x-auto p-4 sm:p-7">
            <RichTextContent
              value={activeNote.body}
              className="max-w-none text-base sm:text-lg"
            />
          </div>
        </article>
      ) : (
        <div className="grid min-w-0 content-start gap-2">
          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
              <LoaderCircle size={18} className="mx-auto mb-2 animate-spin" />
              Loading notes…
            </div>
          ) : notes.length ? (
            notes.map((note) => (
              <article
                key={note.id}
                className="grid min-w-0 gap-3 rounded-2xl border border-border/70 bg-background p-4 transition hover:border-primary/30 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <button
                  type="button"
                  onClick={() => openNote(note)}
                  className="min-w-0 text-left"
                >
                  <span className="block truncate text-sm font-bold sm:text-base">
                    {note.title}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Updated {formatNoteDate(note.updatedAt)}
                  </span>
                </button>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openNote(note)}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
                  >
                    <Eye size={14} />
                    View
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${note.title}`}
                    onClick={() => void remove(note)}
                    className="grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-border px-5 py-12 text-center">
              <FilePlus2 size={22} className="mx-auto text-muted-foreground" />
              <p className="mt-3 text-sm font-semibold">No notes yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create a note from the Editor tab.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
