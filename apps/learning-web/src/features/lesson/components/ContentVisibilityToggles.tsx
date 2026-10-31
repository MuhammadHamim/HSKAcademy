import { cn } from "@repo/utils";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";

type ContentVisibilityTogglesProps = {
  className?: string;
  compact?: boolean;
  showToneColors?: boolean;
  pinyinLabel?: string;
};

export function ContentVisibilityToggles({
  className,
  compact = false,
  showToneColors = true,
  pinyinLabel = "Pinyin",
}: ContentVisibilityTogglesProps) {
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const setShowPinyin = useLessonPreferencesStore(
    (state) => state.setShowPinyin,
  );
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);
  const setShowEnglish = useLessonPreferencesStore(
    (state) => state.setShowEnglish,
  );
  const toneColors = useLessonPreferencesStore((state) => state.toneColors);
  const setToneColors = useLessonPreferencesStore(
    (state) => state.setToneColors,
  );

  const labelClass = compact
    ? "inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 transition-colors hover:border-red-200 hover:bg-red-50/60 hover:text-red-700 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-amber-500/45 dark:hover:bg-amber-500/14 dark:hover:text-amber-200"
    : "inline-flex cursor-pointer items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-red-200 hover:bg-red-50/60 hover:text-red-700 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-amber-500/45 dark:hover:bg-amber-500/14 dark:hover:text-amber-200";

  return (
    <div
      className={cn("flex flex-wrap items-center justify-end gap-2", className)}
    >
      <label className={labelClass}>
        <input
          className="accent-red-600"
          type="checkbox"
          checked={showPinyin}
          onChange={(event) => setShowPinyin(event.target.checked)}
        />
        {pinyinLabel}
      </label>

      {showToneColors ? (
        <label className={labelClass} title="Color Chinese text by tone">
          <input
            className="accent-red-600"
            type="checkbox"
            checked={toneColors}
            onChange={(event) => setToneColors(event.target.checked)}
          />
          {compact ? "Tone" : "Tone colors"}
        </label>
      ) : null}

      <label className={labelClass}>
        <input
          className="accent-red-600"
          type="checkbox"
          checked={showEnglish}
          onChange={(event) => setShowEnglish(event.target.checked)}
        />
        Show English
      </label>
    </div>
  );
}
