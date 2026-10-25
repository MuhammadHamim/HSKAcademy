import { useState } from "react";
import { Volume2 } from "lucide-react";
import type { ICourse, IReading } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";
import { FeedPost } from "./FeedPost";

export function ReadingPost({ course, reading }: { course: ICourse; reading: IReading }) {
  const [showMeaning, setShowMeaning] = useState(false);
  const [helpful, setHelpful] = useState(false);
  const block = reading.content[0];
  if (!block) return null;

  return (
    <FeedPost
      category="Listen and read"
      level={course.level}
      title={reading.titleEn || "A short Chinese listening moment"}
      helpful={helpful}
      onHelpful={() => setHelpful((current) => !current)}
    >
      <div className="rounded-2xl border border-border bg-muted/35 p-4 sm:p-5">
        <p className="hanzi-text text-2xl font-semibold leading-relaxed text-foreground">{block.textZh}</p>
        {showMeaning ? (
          <div className="mt-4 border-t border-border pt-3">
            <p className="text-sm lowercase text-muted-foreground">{block.textPinyin}</p>
            <p className="mt-1 text-sm text-foreground">{block.textEn}</p>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void playAudioOrTts(block.textAudio ?? reading.listeningUrl, block.textZh)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-foreground transition hover:bg-muted">
          <Volume2 size={16} aria-hidden /> Listen
        </button>
        <button type="button" onClick={() => setShowMeaning((current) => !current)} aria-expanded={showMeaning} className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
          {showMeaning ? "Hide meaning" : "Reveal meaning"}
        </button>
      </div>
    </FeedPost>
  );
}
