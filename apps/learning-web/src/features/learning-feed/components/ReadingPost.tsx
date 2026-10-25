import { useState } from "react";
import { Volume2 } from "lucide-react";
import type { ICourse, IReading } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";
import { FeedPost } from "./FeedPost";

export function ReadingPost({ course, reading }: { course: ICourse; reading: IReading }) {
  const [showMeaning, setShowMeaning] = useState(false);
  const content = reading.content.slice(0, 4);
  if (content.length === 0) return null;

  return (
    <FeedPost category="Listen and read" level={course.level} title={reading.titleEn || "A short Chinese reading"}>
      <div className="divide-y divide-border rounded-xl border border-border bg-muted/25 px-4">
        {content.map((block, index) => (
          <div key={block._id ?? `${reading._id}-${index}`} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="hanzi-text text-lg font-semibold leading-relaxed text-foreground">{block.textZh}</p>
              {showMeaning ? (
                <div className="mt-1">
                  <p className="text-xs lowercase text-muted-foreground">{block.textPinyin}</p>
                  <p className="mt-0.5 text-sm text-foreground">{block.textEn}</p>
                </div>
              ) : null}
            </div>
            <button type="button" onClick={() => void playAudioOrTts(block.textAudio ?? reading.listeningUrl, block.textZh)} aria-label={`Listen to line ${index + 1}`} className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-muted">
              <Volume2 size={15} aria-hidden />
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setShowMeaning((current) => !current)} aria-expanded={showMeaning} className="min-h-9 w-fit rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90">
        {showMeaning ? "Hide pinyin and translation" : "Reveal pinyin and translation"}
      </button>
    </FeedPost>
  );
}
