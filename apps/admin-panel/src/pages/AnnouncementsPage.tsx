import { useEffect, useRef, useState } from "react";
import {
  BellRing,
  Eye,
  LoaderCircle,
  Megaphone,
  Pencil,
  EyeOff,
  Pin,
  PinOff,
  RotateCw,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { isRichTextEmpty, RichTextContent, RichTextEditor } from "@repo/ui";
import { toast } from "sonner";
import {
  deleteAdminAnnouncementMediaData,
  uploadAdminMediaData,
} from "@/features/content/services/admin-media-data.service";
import { useAdminAuthStore } from "@/stores/auth-store";
import {
  clearPendingAnnouncementImages,
  getAnnouncementMediaIds,
  prepareAnnouncementBody,
} from "@/features/announcements/announcement-media";
import {
  Announcement,
  AnnouncementKind,
  AnnouncementReader,
  deleteAnnouncement,
  isAnnouncementPermissionError,
  listAnnouncementReaders,
  listAnnouncements,
  createAnnouncement,
  setAnnouncementPublished,
  setAnnouncementPinned,
  setAnnouncementShowOnEntry,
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
const readDateTimeLabel = (value?: { toDate: () => Date }) =>
  value?.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) ?? "Time unavailable";

export default function AnnouncementsPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<AnnouncementKind>("feature");
  const [publishOnSave, setPublishOnSave] = useState(false);
  const [showOnEntry, setShowOnEntry] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [preview, setPreview] = useState<Announcement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [readers, setReaders] = useState<AnnouncementReader[]>([]);
  const [readerCount, setReaderCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<unknown>(null);
  const [readerError, setReaderError] = useState(false);
  const pendingImageFiles = useRef(new Map<string, File>());

  useEffect(() => () => clearPendingAnnouncementImages(pendingImageFiles.current), []);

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
    clearPendingAnnouncementImages(pendingImageFiles.current);
    setTitle("");
    setBody("");
    setKind("feature");
    setPublishOnSave(false);
    setShowOnEntry(false);
    setEditing(null);
  };

  const startEditing = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setKind(item.kind);
    setShowOnEntry(Boolean(item.showOnEntry));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    if (imageUploading || !title.trim() || isRichTextEmpty(body)) return;
    setBusy(true);
    let uploadedPublicIds: string[] = [];
    let removedMediaCleanupFailed = false;
    try {
      const prepared = await prepareAnnouncementBody(
        body,
        pendingImageFiles.current,
        async (file) => {
          const uploaded = await uploadAnnouncementImage(file);
          uploadedPublicIds.push(uploaded.publicId);
          return uploaded;
        },
      );
      if (editing) {
        const retainedMediaIds = new Set(getAnnouncementMediaIds(prepared.body));
        const removedMediaIds = getAnnouncementMediaIds(editing.body).filter((id) => !retainedMediaIds.has(id));
        await updateAnnouncement(editing.id, { title: title.trim(), body: prepared.body, kind }, kind === "notice" && showOnEntry);
        if (removedMediaIds.length) {
          try {
            await deleteAdminAnnouncementMediaData(removedMediaIds, accessToken);
          } catch {
            removedMediaCleanupFailed = true;
          }
        }
        if (removedMediaCleanupFailed) {
          toast.warning("Update saved, but one or more removed images could not be deleted from media storage.");
        } else {
          toast.success("Announcement updated.");
        }
      } else {
        await createAnnouncement({ title: title.trim(), body: prepared.body, kind }, publishOnSave, kind === "notice" && showOnEntry);
        toast.success(publishOnSave ? "Published to all learners." : "Saved as a draft. Only admins can see it.");
      }
      resetComposer();
      await refresh();
    } catch {
      if (uploadedPublicIds.length) {
        await deleteAdminAnnouncementMediaData(uploadedPublicIds, accessToken).catch(() => undefined);
      }
      toast.error(editing ? "Could not update announcement." : "Could not publish. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: Announcement) => {
    if (!window.confirm(`Delete “${item.title}” from learner updates? Readership history will be retained.`)) return;
    try {
      await deleteAnnouncement(item.id);
      const mediaIds = getAnnouncementMediaIds(item.body);
      let mediaCleanupFailed = false;
      if (mediaIds.length) {
        try {
          await deleteAdminAnnouncementMediaData(mediaIds, accessToken);
        } catch {
          mediaCleanupFailed = true;
        }
      }
      if (selected === item.id) setSelected(null);
      if (editing?.id === item.id) resetComposer();
      await refresh();
      if (mediaCleanupFailed) {
        toast.warning("Post deleted, but one or more images could not be deleted from media storage.");
      } else {
        toast.success("Post and its images deleted.");
      }
    } catch {
      toast.error("Could not delete announcement.");
    }
  };

  const togglePinned = async (item: Announcement) => {
    const pinned = !item.pinned;
    try {
      await setAnnouncementPinned(item.id, pinned);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, pinned } : entry));
      toast.success(pinned ? "Notice pinned for all learners." : "Notice unpinned.");
    } catch {
      toast.error("Could not change the pinned status.");
    }
  };

  const togglePublished = async (item: Announcement) => {
    const published = !item.published;
    try {
      await setAnnouncementPublished(item.id, published);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, published } : entry));
      toast.success(published ? "Published to all learners." : "Unpublished. Learners can no longer see this post.");
    } catch {
      toast.error(published ? "Could not publish this post." : "Could not unpublish this post.");
    }
  };

  const toggleShowOnEntry = async (item: Announcement) => {
    const enabled = !item.showOnEntry;
    try {
      await setAnnouncementShowOnEntry(item.id, enabled);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, showOnEntry: enabled } : entry));
      toast.success(enabled ? "Shown to learners on app entry." : "App entry popup turned off.");
    } catch {
      toast.error("Could not change the app entry popup setting.");
    }
  };

  const stagePastedImage = async (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    pendingImageFiles.current.set(objectUrl, file);
    return objectUrl;
  };

  const updateBody = (nextBody: string) => {
    const document = new DOMParser().parseFromString(nextBody, "text/html");
    const currentObjectUrls = new Set(
      Array.from(document.querySelectorAll("img[src^='blob:']"), (image) => image.getAttribute("src") ?? ""),
    );
    for (const objectUrl of pendingImageFiles.current.keys()) {
      if (!currentObjectUrls.has(objectUrl)) {
        URL.revokeObjectURL(objectUrl);
        pendingImageFiles.current.delete(objectUrl);
      }
    }
    setBody(nextBody);
  };

  const uploadAnnouncementImage = async (file: File) => {
    const uploaded = await uploadAdminMediaData(file, accessToken, {
      mediaType: "image",
      source: "admin-panel",
      purpose: "announcement-body",
    });
    return { url: uploaded.url, publicId: uploaded.publicId };
  };

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-5 sm:gap-7">
      <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-sm sm:p-8">
        <div className="absolute -right-8 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex min-w-0 items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"><Megaphone size={22} /></span>
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Learner communications</p><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Updates &amp; guides</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Share product news, learning guides, and important notices. Learners see new posts in their Updates inbox.</p></div>
        </div>
      </header>

      <section className="min-w-0 rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3"><BellRing size={19} className="text-primary" /><div><h2 className="font-bold">{editing ? "Edit update" : "Compose an update"}</h2><p className="text-xs text-muted-foreground">{editing ? "Changes are reflected in the learner update." : "Save as a draft to keep this hidden, or publish it for every learner."}</p></div></div>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px]"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="A clear, helpful title" className="h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/10" /><select value={kind} onChange={(event) => setKind(event.target.value as AnnouncementKind)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm"><option value="feature">New feature</option><option value="guide">How-to guide</option><option value="notice">Notice</option></select></div>
        <div className="min-w-0 max-w-full rounded-xl">
          <RichTextEditor value={body} onChange={updateBody} onPasteImage={stagePastedImage} onImagePasteStateChange={setImageUploading} onImagePasteError={(error) => toast.error(error instanceof Error ? error.message : "Could not prepare pasted image.")} placeholder="Tell learners what’s new and how to use it…" className="min-w-0 max-w-full" />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Paste an image from your clipboard. It stays local until you publish or save the update.</p>
        {kind === "notice" ? <label className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={showOnEntry} onChange={(event) => setShowOnEntry(event.target.checked)} className="size-4 accent-primary" />Show as popup on app entry</label> : null}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">{!editing ? <label className="mr-auto inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={publishOnSave} onChange={(event) => setPublishOnSave(event.target.checked)} className="size-4 accent-primary" />Publish immediately</label> : null}{editing ? <button type="button" onClick={resetComposer} disabled={busy || imageUploading} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent">Cancel edit</button> : null}<button type="button" onClick={() => void save()} disabled={busy || imageUploading || !title.trim() || isRichTextEmpty(body)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50">{busy || imageUploading ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}{imageUploading ? "Adding image…" : busy ? editing ? "Saving…" : publishOnSave ? "Publishing…" : "Saving draft…" : editing ? "Save changes" : publishOnSave ? "Publish to learners" : "Save draft"}</button></div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-bold">Posts <span className="ml-1 text-sm font-medium text-muted-foreground">{loadState === "ready" ? items.length : ""}</span></h2>
        {loadState === "loading" ? <div className="rounded-2xl border border-border/70 bg-card p-6 text-center text-sm text-muted-foreground"><LoaderCircle size={18} className="mx-auto mb-2 animate-spin" />Loading updates…</div> : null}
        {loadState === "error" ? <div role="alert" className="rounded-2xl border border-amber-300/70 bg-amber-50 p-5 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"><p className="font-bold">{isAnnouncementPermissionError(loadError) ? "Firestore denied access to announcements." : "Announcements could not be loaded."}</p><p className="mt-1 leading-relaxed">{isAnnouncementPermissionError(loadError) ? "Deploy the latest firestore.rules to your Firebase project and confirm this account has admin access." : "Check your connection, then try again."}</p><button type="button" onClick={() => void refresh()} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg border border-current/20 px-3 text-xs font-bold"><RotateCw size={14} />Try again</button></div> : null}
        {loadState === "ready" && items.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No updates yet. Publish your first notice, feature release, or guide above.</div> : null}
        {loadState === "ready" ? items.map((item) => (
          <article key={item.id} className="grid min-w-0 gap-3 rounded-2xl border border-border/70 bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{KIND_LABEL[item.kind]}</span>{item.pinned ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300"><Pin size={11} />Pinned</span> : null}<span className="text-xs text-muted-foreground">{dateLabel(item.publishedAt ?? item.createdAt)}</span>{item.deleted ? <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">Deleted</span> : !item.published ? <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">Draft · hidden from learners</span> : <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Published</span>}</div><h3 className="mt-2 break-words font-bold">{item.title}</h3></div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
              {!item.deleted && item.kind === "notice" ? <button type="button" onClick={() => void toggleShowOnEntry(item)} aria-pressed={Boolean(item.showOnEntry)} className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold sm:px-3 ${item.showOnEntry ? "border-primary/30 bg-primary/10 text-primary" : "border-border hover:bg-accent"}`}><BellRing size={14} />{item.showOnEntry ? "Entry popup on" : "Entry popup off"}</button> : null}
              {!item.deleted && item.published ? <button type="button" onClick={() => void togglePinned(item)} aria-pressed={Boolean(item.pinned)} className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold sm:px-3 ${item.pinned ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border hover:bg-accent"}`}><>{item.pinned ? <PinOff size={14} className="shrink-0" /> : <Pin size={14} className="shrink-0" />}{item.pinned ? "Unpin" : "Pin notice"}</></button> : null}
              <button type="button" onClick={() => setPreview(item)} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-accent sm:px-3"><Eye size={14} className="shrink-0" />Preview</button>
              <button type="button" onClick={() => startEditing(item)} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-accent sm:px-3"><Pencil size={14} className="shrink-0" />Edit</button>
              {!item.deleted ? <button type="button" onClick={() => void togglePublished(item)} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-accent sm:px-3">{item.published ? <><EyeOff size={14} className="shrink-0" />Unpublish</> : <><Send size={14} className="shrink-0" />Publish</>}</button> : null}
              <button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-accent sm:px-3"><Users size={14} className="shrink-0" /><span className="truncate">{selected === item.id ? "Hide readers" : "Who read this?"}</span></button>
              {!item.deleted ? <button type="button" onClick={() => void remove(item)} title="Delete from learner updates" aria-label="Delete from learner updates" className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-destructive/20 px-2 text-xs font-semibold text-destructive hover:bg-destructive/10 sm:size-9 sm:border-0 sm:px-0"><Trash2 size={15} /><span className="sm:hidden">Delete</span></button> : null}
            </div>
            {selected === item.id ? <div className="rounded-xl bg-muted/35 p-3 sm:col-span-2"><p className="mb-2 flex items-center gap-2 text-xs font-bold"><Eye size={14} />{readerError ? "Could not load readership." : `Read by ${readerCount} learner${readerCount === 1 ? "" : "s"}`}</p>{!readerError && readers.length ? <ul className="grid gap-1 sm:grid-cols-2">{readers.map((reader) => <li key={reader.id} className="flex min-w-0 flex-wrap justify-between gap-1 rounded-lg bg-card px-3 py-2 text-xs"><span className="min-w-0 truncate font-semibold">{reader.name || reader.email || reader.id}</span><time className="shrink-0 text-muted-foreground">{readDateTimeLabel(reader.readAt)}</time></li>)}</ul> : null}{!readerError && readerCount === 0 ? <p className="text-xs text-muted-foreground">No learners have opened this post yet.</p> : null}{readerCount > readers.length ? <p className="mt-2 text-[11px] text-muted-foreground">Showing the {readers.length} most recent readers.</p> : null}</div> : null}
          </article>
        )) : null}
      </section>

      {preview ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}><section role="dialog" aria-modal="true" aria-labelledby="announcement-preview-title" className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-border bg-card shadow-2xl"><header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border/70 bg-card/95 p-4 backdrop-blur sm:px-6"><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wider text-primary">Learner preview</p><h2 id="announcement-preview-title" className="truncate font-bold">{preview.title}</h2></div><button type="button" onClick={() => setPreview(null)} aria-label="Close preview" className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-accent"><X size={18} /></button></header><div className="border-b border-border/60 bg-muted/20 p-4 sm:p-7"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{KIND_LABEL[preview.kind]}</span><span className="text-xs text-muted-foreground">{dateLabel(preview.publishedAt ?? preview.createdAt)}</span></div><h3 className="mt-3 break-words text-xl font-black tracking-tight sm:text-2xl">{preview.title}</h3></div><div className="overflow-x-auto p-4 sm:p-7"><RichTextContent value={preview.body} /></div></section></div> : null}
    </div>
  );
}
