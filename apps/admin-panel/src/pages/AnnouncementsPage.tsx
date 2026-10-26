import { useEffect, useState } from "react";
import { BellRing, Eye, LoaderCircle, Megaphone, Send, Archive, Users } from "lucide-react";
import { isRichTextEmpty, RichTextEditor } from "@repo/ui";
import { toast } from "sonner";
import { Announcement, AnnouncementKind, AnnouncementReader, archiveAnnouncement, listAnnouncementReaders, listAnnouncements, publishAnnouncement } from "@/features/announcements/announcements.service";

const KIND_LABEL: Record<AnnouncementKind, string> = { notice: "Notice", feature: "New feature", guide: "How-to guide" };
const dateLabel = (value?: { toDate: () => Date }) => value ? value.toDate().toLocaleDateString(undefined, { dateStyle: "medium" }) : "Just now";

export default function AnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<AnnouncementKind>("feature");
  const [selected, setSelected] = useState<string | null>(null);
  const [readers, setReaders] = useState<AnnouncementReader[]>([]);
  const [readerCount, setReaderCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = async () => setItems(await listAnnouncements());
  useEffect(() => { void refresh().catch(() => toast.error("Could not load announcements.")); }, []);
  useEffect(() => { if (selected) void listAnnouncementReaders(selected).then((result) => { setReaders(result.readers); setReaderCount(result.totalCount); }).catch(() => toast.error("Could not load readership.")); else { setReaders([]); setReaderCount(0); } }, [selected]);

  const publish = async () => {
    if (!title.trim() || isRichTextEmpty(body)) return;
    setBusy(true);
    try { await publishAnnouncement({ title: title.trim(), body, kind }); setTitle(""); setBody(""); await refresh(); toast.success("Published to all learners."); }
    catch { toast.error("Could not publish. Please try again."); }
    finally { setBusy(false); }
  };
  const archive = async (item: Announcement) => {
    if (!window.confirm(`Archive “${item.title}”? Learners will no longer see it.`)) return;
    try { await archiveAnnouncement(item.id); if (selected === item.id) setSelected(null); await refresh(); toast.success("Announcement archived."); }
    catch { toast.error("Could not archive announcement."); }
  };

  return <div className="mx-auto grid max-w-6xl gap-7">
    <header className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-sm sm:p-8"><div className="absolute -right-8 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" /><div className="relative flex items-start gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"><Megaphone size={22} /></span><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Learner communications</p><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Updates & guides</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Share product news, learning guides, and important notices. Learners see new posts in their Updates inbox.</p></div></div></header>
    <section className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-6"><div className="mb-5 flex items-center gap-3"><BellRing size={19} className="text-primary"/><div><h2 className="font-bold">Compose an update</h2><p className="text-xs text-muted-foreground">Publishing makes it visible to every learner.</p></div></div><div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px]"><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="A clear, helpful title" className="h-11 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/10"/><select value={kind} onChange={(e) => setKind(e.target.value as AnnouncementKind)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm"><option value="feature">New feature</option><option value="guide">How-to guide</option><option value="notice">Notice</option></select></div><RichTextEditor value={body} onChange={setBody} placeholder="Tell learners what’s new and how to use it…"/><div className="mt-4 flex justify-end"><button type="button" onClick={() => void publish()} disabled={busy || !title.trim() || isRichTextEmpty(body)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <Send size={16}/>}Publish to learners</button></div></section>
    <section className="grid gap-3"><h2 className="text-lg font-bold">Published posts <span className="ml-1 text-sm font-medium text-muted-foreground">{items.length}</span></h2>{items.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Your published updates will appear here.</div> : items.map((item) => <article key={item.id} className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{KIND_LABEL[item.kind]}</span><span className="text-xs text-muted-foreground">{dateLabel(item.publishedAt ?? item.createdAt)}</span></div><h3 className="mt-2 truncate font-bold">{item.title}</h3></div><div className="flex items-center gap-2"><button type="button" onClick={() => setSelected(selected === item.id ? null : item.id)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-accent"><Users size={14}/><span>{selected === item.id ? "Hide readers" : "Who read this?"}</span></button>{item.published && <button type="button" onClick={() => void archive(item)} title="Archive post" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Archive size={15}/></button>}</div>{selected === item.id && <div className="sm:col-span-2 rounded-xl bg-muted/35 p-3"><p className="mb-2 flex items-center gap-2 text-xs font-bold"><Eye size={14}/>Read by {readerCount} learner{readerCount === 1 ? "" : "s"}</p>{readers.length ? <ul className="grid gap-1 sm:grid-cols-2">{readers.map((reader) => <li key={reader.id} className="flex min-w-0 justify-between gap-3 rounded-lg bg-card px-3 py-2 text-xs"><span className="truncate font-semibold">{reader.name || reader.email || reader.id}</span><span className="shrink-0 text-muted-foreground">{dateLabel(reader.readAt)}</span></li>)}</ul> : <p className="text-xs text-muted-foreground">No learners have opened this post yet.</p>}{readerCount > readers.length ? <p className="mt-2 text-[11px] text-muted-foreground">Showing the {readers.length} most recent readers.</p> : null}</div>}</article>)}</section>
  </div>;
}
