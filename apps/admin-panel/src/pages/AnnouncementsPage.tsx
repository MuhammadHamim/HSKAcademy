import { useEffect, useState } from "react";
import {
  BellRing,
  Eye,
  LoaderCircle,
  Megaphone,
  Pencil,
  RotateCw,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { isRichTextEmpty, RichTextContent, RichTextEditor } from "@repo/ui";
import { toast } from "sonner";
import {
  Announcement,
  AnnouncementKind,
  AnnouncementReader,
  deleteAnnouncement,
  isAnnouncementPermissionError,
  listAnnouncementReaders,
  listAnnouncements,
  publishAnnouncement,
  updateAnnouncement,
} from "@/features/announcements/announcements.service";

const KIND_LABEL: Record<AnnouncementKind, string> = {
  notice: "Notice",
  feature: "New feature",
  guide: "How-to guide",
};
const dateLabel = (value?: { toDate: () => Date }) =>
  value
    ? value.toDate().toLocaleDateString(undefined, { dateStyle: "medium" })
    : "Just now";

export default function AnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<AnnouncementKind>("feature");
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [preview, setPreview] = useState<Announcement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [readers, setReaders] = useState<AnnouncementReader[]>([]);
  const [readerCount, setReaderCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<unknown>(null);
  const [readerError, setReaderError] = useState(false);

  const refresh = async () => {
    setLoadState("loading");
    setLoadError(null);
    try {
      setItems(await listAnnouncements());
      setLoadState("ready");
    } catch (error) {
      setLoadError(error);
      setLoadState("error");
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    let active = true;
    if (!selected) {
      setReaders([]);
      setReaderCount(0);
      setReaderError(false);
      return;
    }
    void listAnnouncementReaders(selected)
      .then((result) => {
        if (!active) return;
        setReaders(result.readers);
        setReaderCount(result.totalCount);
        setReaderError(false);
      })
      .catch(() => {
        if (active) setReaderError(true);
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const resetComposer = () => {
    setTitle("");
    setBody("");
    setKind("feature");
    setEditing(null);
  };

  const startEditing = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setKind(item.kind);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    if (!title.trim() || isRichTextEmpty(body)) return;
    setBusy(true);
    try {
      if (editing) {
        await updateAnnouncement(editing.id, { title: title.trim(), body, kind });
        toast.success("Announcement updated.");
      } else {
        await publishAnnouncement({ title: title.trim(), body, kind });
        toast.success("Published to all learners.");
      }
      resetComposer();
      await refresh();
    } catch {
      toast.error(editing ? "Could not update announcement." : "Could not publish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: Announcement) => {
    if (!window.confirm(`Delete “${item.title}” from learner updates? Readership history will be retained.`)) return;
    try {
      await deleteAnnouncement(item.id);
      if (selected === item.id) setSelected(null);
      if (editing?.id === item.id) resetComposer();
      await refresh();
      toast.success("Post removed from learner updates.");
    } catch {
      toast.error("Could not delete announcement.");
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-7">
      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-sm sm:p-8">
        <div className="absolute -right-8 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"><Megaphone size={22} /></span>
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Learner communications</p><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Updates &amp; guides</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Share product news, learning guides, and important notices. Learners see new posts in their Updates inbox.</p></div>
        </div>
      </header>

      <section className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3"><BellRing size={19} className="text-primary" /><div><h2 className="font-bold">{editing ? "Edit update" : "Compose an update"}</h2><p className="text-xs text-muted-foreground">{editing ? "Changes are reflected in the learner update." : "Publishing makes it visible to every learner."}</p></div></div>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px]"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="A clear, helpful title" className="h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/10" /><select value={kind} onChange={(event) => setKind(event.target.value as AnnouncementKind)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm"><option value="feature">New feature</option><option value="guide">How-to guide</option><option value="notice">Notice</option></select></div>
        <RichTextEditor value={body} onChange={setBody} placeholder="Tell learners what’s new and how to use it…" />
        <div className="mt-4 flex flex-wrap justify-end gap-2">{editing ? <button type="button" onClick={resetComposer} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent">Cancel edit</button> : null}<button type="button" onClick={() => void save()} disabled={busy || !title.trim() || isRichTextEmpty(body)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}{editing ? "Save changes" : "Publish to learners"}</button></div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-bold">Posts <span className="ml-1 text-sm font-medium text-muted-foreground">{loadState === "ready" ? items.length : ""}</span></h2>
        {loadState === "loading" ? <div className="rounded-2xl border border-border/70 bg-card p-6 text-center text-sm text-muted-foreground"><LoaderCircle size={18} className="mx-auto mb-2 animate-spin" />Loading updates…</div> : null}
        {loadState === "error" ? <div role="alert" className="rounded-2xl border border-amber-300/70 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"><p className="font-bold">{isAnnouncementPermissionError(loadError) ? "Firestore denied access to announcements." : "Announcements could not be loaded."}</p><p className="mt-1 leading-relaxed">{isAnnouncementPermissionError(loadError) ? "Deploy the latest firestore.rules to your Firebase project and confirm this account has admin access." : "Check your connection, then try again."}</p><button type="button" onClick={() => void refresh()} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-current/20 px-3 text-xs font-bold"><RotateCw size={14} />Try again</button></div> : null}
        {loadState === "ready" && items.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No updates yet. Publish your first notice, feature release, or guide above.</div> : null}
        {loadState === "ready" ? items.map((item) => (
          <article key={item.id} className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{KIND_LABEL[item.kind]}</span><span className="text-xs text-muted-foreground">{dateLabel(item.publishedAt ?? item.createdAt)}</span>{item.deleted ? <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">Deleted</span> : !item.published ? <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">Archived</span> : null}</div><h3 className="mt-2 truncate font-bold">{item.title}</h3></div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setPreview(item)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-accent"><Eye size={14} />Preview</button>
              <button type="button" onClick={() => startEditing(item)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-accent"><Pencil size={14} />Edit</button>
              <button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-accent"><Users size={14} /><span>{selected === item.id ? "Hide readers" : "Who read this?"}</span></button>
              {!item.deleted ? <button type="button" onClick={() => void remove(item)} title="Delete from learner updates" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 size={15} /></button> : null}
            </div>
            {selected === item.id ? <div className="rounded-xl bg-muted/35 p-3 sm:col-span-2"><p className="mb-2 flex items-center gap-2 text-xs font-bold"><Eye size={14} />{readerError ? "Could not load readership." : `Read by ${readerCount} learner${readerCount === 1 ? "" : "s"}`}</p>{!readerError && readers.length ? <ul className="grid gap-1 sm:grid-cols-2">{readers.map((reader) => <li key={reader.id} className="flex min-w-0 justify-between gap-3 rounded-lg bg-card px-3 py-2 text-xs"><span className="truncate font-semibold">{reader.name || reader.email || reader.id}</span><span className="shrink-0 text-muted-foreground">{dateLabel(reader.readAt)}</span></li>)}</ul> : null}{!readerError && readerCount === 0 ? <p className="text-xs text-muted-foreground">No learners have opened this post yet.</p> : null}{readerCount > readers.length ? <p className="mt-2 text-[11px] text-muted-foreground">Showing the {readers.length} most recent readers.</p> : null}</div> : null}
          </article>
        )) : null}
      </section>

      {preview ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}><section role="dialog" aria-modal="true" aria-labelledby="announcement-preview-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-border bg-card shadow-2xl"><header className="sticky top-0 z-10 flex items-center justify-between border-b border-border/70 bg-card/95 p-4 backdrop-blur sm:px-6"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Learner preview</p><h2 id="announcement-preview-title" className="font-bold">{preview.title}</h2></div><button type="button" onClick={() => setPreview(null)} aria-label="Close preview" className="grid size-9 place-items-center rounded-lg hover:bg-accent"><X size={18} /></button></header><div className="border-b border-border/60 bg-muted/20 p-5 sm:p-7"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{KIND_LABEL[preview.kind]}</span><span className="text-xs text-muted-foreground">{dateLabel(preview.publishedAt ?? preview.createdAt)}</span></div><h3 className="mt-3 text-2xl font-black tracking-tight">{preview.title}</h3></div><div className="p-5 sm:p-7"><RichTextContent value={preview.body} /></div></section></div> : null}
    </div>
  );
}
