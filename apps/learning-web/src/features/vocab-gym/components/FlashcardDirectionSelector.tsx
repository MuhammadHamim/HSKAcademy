import type { VocabGymFlashDirection } from "@repo/types";
import { cn } from "@repo/utils";

type FlashcardDirectionSelectorProps = {
  value: VocabGymFlashDirection;
  onChange: (nextDirection: VocabGymFlashDirection) => void;
  className?: string;
};

const FLASHCARD_DIRECTION_OPTIONS: ReadonlyArray<{
  value: VocabGymFlashDirection;
  shortLabel: string;
  ariaLabel: string;
}> = [
  {
    value: "zh-en",
    shortLabel: "ZH -> EN",
    ariaLabel: "Chinese to English",
  },
  {
    value: "en-zh",
    shortLabel: "EN -> ZH",
    ariaLabel: "English to Chinese",
  },
  {
    value: "pinyin-zh",
    shortLabel: "Pinyin -> ZH",
    ariaLabel: "Pinyin to Chinese",
  },
];

export function FlashcardDirectionSelector({
  value,
  onChange,
  className,
}: FlashcardDirectionSelectorProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3",
        className,
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Direction
      </p>

      <div className="inline-flex w-full flex-wrap gap-1 rounded-md border border-border bg-muted/40 p-1 sm:w-auto sm:flex-nowrap">
        {FLASHCARD_DIRECTION_OPTIONS.map((option) => {
          const active = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              aria-label={option.ariaLabel}
              aria-pressed={active}
              onClick={() => {
                if (!active) {
                  onChange(option.value);
                }
              }}
              className={cn(
                "inline-flex h-8 min-w-26 flex-1 items-center justify-center rounded-md border px-2 text-[11px] font-semibold transition sm:min-w-30 sm:flex-none",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-transparent bg-transparent text-foreground hover:border-border hover:bg-card",
              )}
            >
              {option.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
