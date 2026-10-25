import { useRef, useState } from "react";
import { BookOpenCheck, Volume2 } from "lucide-react";
import type { ICourse, ILesson, IReading } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";
import { toast } from "sonner";
import { playSupportNotificationAlert } from "@/features/support/utils/notification-feedback";
import { Link } from "react-router";
import { FeedPost } from "./FeedPost";

export function ReadingPost({ course, lesson, reading }: { course: ICourse; lesson: ILesson; reading: IReading }) {
  const [revealedLines, setRevealedLines] = useState<number[]>([]);
  const completed = useRef(false);
  const content = reading.content.slice(0, 2);
  if (content.length === 0) return null;

  const revealLine = (index: number) => {
    setRevealedLines((current) => {
      if (current.includes(index)) return current;
      const next = [...current, index];
      if (next.length === content.length && !completed.current) {
        completed.current = true;
        playSupportNotificationAlert();
        toast.success("Reading complete! 好极了", { description: "Two more lines of Chinese understood." });
      }
      return next;
    });
  };

  return (
    <FeedPost category={`Read a little · ${lesson.titleEn}`} level={course.level} title={reading.titleEn || "A short Chinese reading"}>
      <div className="divide-y divide-border rounded-md border border-border bg-muted/25 px-3">
        {content.map((block, index) => (
          <div key={block._id ?? `${reading._id}-${index}`} className="flex items-start gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="hanzi-text text-lg font-semibold leading-relaxed text-foreground">{index + 1}. {block.textZh}</p>
              {revealedLines.includes(index) ? (
                <div className="mt-1">
                  <p className="text-xs lowercase text-muted-foreground">{block.textPinyin}</p>
                  <p className="mt-0.5 text-sm text-foreground">{block.textEn}</p>
                </div>
              ) : <button type="button" onClick={() => revealLine(index)} className="mt-1 text-xs font-semibold text-primary hover:underline">Reveal meaning</button>}
            </div>
            <button type="button" onClick={() => void playAudioOrTts(block.textAudio ?? reading.listeningUrl, block.textZh)} aria-label={`Listen to line ${index + 1}`} className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-card text-foreground transition hover:bg-muted">
              <Volume2 size={15} aria-hidden />
            </button>
          </div>
        ))}
      </div>
      <Link to={`/course/${course.slug}/lesson/${lesson.order}/reading`} className="inline-flex min-h-8 w-fit items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><BookOpenCheck size={14} aria-hidden /> Continue this reading</Link>
    </FeedPost>
  );
}
