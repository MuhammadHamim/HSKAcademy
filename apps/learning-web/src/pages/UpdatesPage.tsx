import { useEffect, useState } from "react";
import { ArrowLeft, BellRing, Check, ChevronRight, Pin, RotateCw, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { AnnouncementKind, getLearnerAnnouncementLoadMessage, LearnerAnnouncement, markAnnouncementRead, watchLearnerAnnouncements } from "@/features/announcements/announcements.service";
import { RichTextContent } from "@repo/ui";

const labels: Record<AnnouncementKind, string> = { notice: "Notice", feature: "New feature", guide: "How-to guide" };
const readableDate = (item: LearnerAnnouncement) => item.publishedAt?.toDate().toLocaleDateString(undefined, { dateStyle: "long" }) ?? "New update";
const readableReadAt = (item: LearnerAnnouncement) => item.readAt?.toDate().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function UpdatesPage() {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<LearnerAnnouncement[]>([]);
  const [active, setActive] = useState<LearnerAnnouncement | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retryToken, setRetryToken] = useState(0);
  useEffect(() => {
    setLoading(true);
    setError("");
    if (!firebaseUser) {
      setLoading(false);
      setError("Your learner session is not ready. Refresh the page or sign in again.");
      return;
    }
    return watchLearnerAnnouncements(
      firebaseUser.uid,
      (nextItems) => { setItems(nextItems); setError(""); setLoading(false); },
      (cause) => { setError(getLearnerAnnouncementLoadMessage(cause)); setLoading(false); },
    );
  }, [firebaseUser, retryToken]);
  const unread = items.filter((item) => !item.isRead).length;
  const open = async (item: LearnerAnnouncement) => {
    setActive(item);
    if (!item.isRead && firebaseUser) {
      try {
        const readAt = await markAnnouncementRead(item, firebaseUser.uid, firebaseUser.displayName ?? "Learner", firebaseUser.email ?? "");
        setActive({ ...item, isRead: true, readAt });
        setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, isRead: true, readAt } : entry));
      } catch { setError("We couldn’t save your read status. Please try again."); }
    }
  };
  return <div className="mx-auto w-full min-w-0 max-w-4xl space-y-4 sm:space-y-6">
    <Link to="/" className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={15}/>Back to learning</Link>
    <header className="relative min-w-0 overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-sm sm:p-8">
      <div className="absolute -right-6 -top-16 size-52 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20 sm:size-12"><BellRing size={21} /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary sm:text-xs sm:tracking-[0.2em]">From HSK Academy</p>
            <h1 className="mt-1 break-words text-xl font-black leading-tight tracking-tight sm:text-3xl">Updates &amp; guides</h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">Product news, helpful walkthroughs, and important notices.</p>
          </div>
        </div>
        {unread > 0 ? <span className="ml-14 inline-flex max-w-[calc(100%-3.5rem)] w-fit items-center gap-1.5 rounded-full border border-primary/15 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary sm:ml-auto sm:max-w-none"><span className="size-1.5 shrink-0 rounded-full bg-primary" />{unread} new updates</span> : null}
      </div>
    </header>
    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><p>{error}</p><button type="button" onClick={() => setRetryToken((token) => token + 1)} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-current/20 px-3 text-xs font-bold hover:bg-destructive/5"><RotateCw size={14}/>Retry</button></div> : null}
    {loading && !error ? <div className="rounded-2xl border border-border/70 bg-card p-8 text-center text-sm text-muted-foreground">Loading updates…</div> : null}
    {active ? <article className="min-w-0 overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm"><div className="min-w-0 border-b border-border/60 bg-muted/20 p-4 sm:p-7"><button type="button" onClick={() => setActive(null)} className="mb-5 inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={14}/>All updates</button><div className="flex min-w-0 flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{labels[active.kind]}</span>{active.pinned ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300"><Pin size={11}/>Pinned for everyone</span> : null}<span className="text-xs text-muted-foreground">{readableDate(active)}</span>{active.isRead ? <span className="inline-flex flex-wrap items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 sm:ml-auto"><Check size={12}/>Read{readableReadAt(active) ? <time dateTime={active.readAt?.toDate().toISOString()} className="text-muted-foreground">· {readableReadAt(active)}</time> : null}</span> : null}</div><h2 className="mt-3 [overflow-wrap:anywhere] text-xl font-black leading-tight tracking-tight sm:text-2xl">{active.title}</h2></div><div className="min-w-0 overflow-x-auto px-4 py-4 sm:px-7 sm:py-6"><RichTextContent value={active.body}/></div></article> : error || loading ? null : items.length ? <div className="grid min-w-0 gap-3">{items.map((item) => <button key={item.id} type="button" onClick={() => void open(item)} className="group flex min-w-0 w-full items-center gap-3 rounded-2xl border border-border/70 bg-card p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md sm:gap-4 sm:p-5"><span className={`grid size-10 shrink-0 place-items-center rounded-xl ${item.isRead ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{item.kind === "feature" ? <Sparkles size={18}/> : <BellRing size={18}/>}</span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[10px] font-bold uppercase tracking-wider text-primary">{labels[item.kind]}</span><span className="text-[11px] text-muted-foreground">{readableDate(item)}</span>{item.pinned ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300"><Pin size={10}/>Pinned</span> : null}{!item.isRead ? <span className="size-1.5 rounded-full bg-primary" aria-label="Unread"/> : null}</span><span className="mt-1 line-clamp-2 [overflow-wrap:anywhere] text-sm font-bold leading-snug group-hover:text-primary sm:text-base">{item.title}</span></span><ChevronRight size={17} className="shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary"/></button>)}</div> : <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"><BellRing size={21}/></span><h2 className="mt-4 font-bold">You’re all caught up</h2><p className="mt-1 text-sm text-muted-foreground">New updates and guides will show up here.</p></div>}
  </div>;
}
