import { useEffect, useState, type FormEvent } from "react";
import { BookPlus, Pencil, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  deleteMyWord,
  subscribeToMyWords,
  updateMyWord,
  type MyWord,
} from "@/features/my-words/my-words.service";

export default function MyWordsPage() {
  const { firebaseUser } = useAuth();
  const userId = firebaseUser?.uid ?? null;
  const [words, setWords] = useState<MyWord[]>([]);
  const [queryText, setQueryText] = useState("");
  const [editing, setEditing] = useState<MyWord | null>(null);
  const [chinese, setChinese] = useState("");
  const [meaning, setMeaning] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribeToMyWords(
    userId,
    setWords,
    (error) => toast.error(`Could not sync My Words: ${error.message}`),
  ), [userId]);

  const filteredWords = words.filter((word) =>
    `${word.chinese} ${word.pinyin} ${word.meaning}`.toLowerCase().includes(queryText.toLowerCase()),
  );

  const startEditing = (word: MyWord) => {
    setEditing(word);
    setChinese(word.chinese);
    setMeaning(word.meaning);
  };

  const saveWord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateMyWord(userId, editing, { chinese, meaning });
      setEditing(null);
      toast.success("Word updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update word");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <header className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-7" data-motion-item>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Your vocabulary</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-foreground">My Words</h1>
        <p className="mt-2 text-sm text-muted-foreground">Save Chinese words while you read or practice, then review them here.</p>
        <p className="mt-3 text-xs text-muted-foreground">{userId ? "Your words sync with your account and are available offline." : "Saved on this device. Sign in to sync your words across devices."}</p>
      </header>

      {editing ? (
        <form onSubmit={(event) => void saveWord(event)} className="space-y-3 rounded-xl border border-border bg-card p-4" data-motion-item>
          <div className="flex items-center justify-between"><h2 className="font-bold">Edit word</h2><button type="button" onClick={() => setEditing(null)} aria-label="Cancel editing"><X size={18} /></button></div>
          <label className="block text-sm font-medium">Chinese
            <input value={chinese} onChange={(event) => setChinese(event.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-lg" required />
          </label>
          <label className="block text-sm font-medium">Meaning
            <input value={meaning} onChange={(event) => setMeaning(event.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2" placeholder="Add a meaning (optional)" />
          </label>
          <button disabled={saving} className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
        </form>
      ) : null}

      <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3" data-motion-item>
        <Search size={18} className="text-muted-foreground" aria-hidden />
        <input value={queryText} onChange={(event) => setQueryText(event.target.value)} className="min-h-12 flex-1 bg-transparent text-sm outline-none" placeholder="Search Chinese, pinyin, or meaning" aria-label="Search My Words" />
        <span className="text-xs text-muted-foreground">{filteredWords.length}</span>
      </div>

      <div className="grid gap-3">
        {filteredWords.map((word) => (
          <article key={word.id} className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-sm" data-motion-item>
            <div className="min-w-0">
              <div className="learning-zh-contrast hanzi-text text-5xl font-normal leading-none text-foreground">
                {word.chinese}
              </div>
              <p className="mt-1 text-sm text-primary">{word.pinyin}</p>
              <p className="mt-1 text-sm text-muted-foreground">{word.meaning || "Meaning not added yet"}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => startEditing(word)} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Edit ${word.chinese}`} title="Edit"><Pencil size={17} /></button>
              <button type="button" onClick={() => {
                if (window.confirm(`Delete ${word.chinese} from My Words?`)) {
                  void deleteMyWord(userId, word).then(() => toast.success("Word deleted")).catch(() => toast.error("Could not delete word"));
                }
              }} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${word.chinese}`} title="Delete"><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
        {filteredWords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/60 px-5 py-12 text-center" data-motion-item>
            <BookPlus className="mx-auto text-muted-foreground" size={26} aria-hidden />
            <p className="mt-3 font-semibold">{words.length ? "No matching words" : "Your library is empty"}</p>
            <p className="mt-1 text-sm text-muted-foreground">Select Chinese text anywhere on a lesson page and choose Add to My Words.</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
