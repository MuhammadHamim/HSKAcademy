import { Type } from "lucide-react";
import { useChineseFont } from "@/app/font/ChineseFontProvider";

export function ChineseFontSelect() {
  const { chineseFont, preserveScrollPosition, setChineseFont } =
    useChineseFont();

  return (
    <label className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card/90 px-2 text-foreground shadow-sm transition-colors duration-200 hover:border-primary/60 hover:bg-accent/20 dark:bg-card/80 dark:hover:bg-muted/80">
      <Type size={14} aria-hidden className="text-muted-foreground" />
      <span className="sr-only">Chinese font</span>
      <select
        value={chineseFont}
        onPointerDown={preserveScrollPosition}
        onKeyDown={preserveScrollPosition}
        onChange={(event) => {
          setChineseFont(event.target.value === "simsun" ? "simsun" : "default");
        }}
        aria-label="Chinese font"
        className="chinese-font-select h-full max-w-28 cursor-pointer appearance-none bg-transparent pr-1 text-xs font-semibold text-foreground outline-none"
      >
        <option className="chinese-font-select-option" value="default">
          Default
        </option>
        <option className="chinese-font-select-option" value="simsun">
          SimSun
        </option>
      </select>
    </label>
  );
}
