import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldPath, FieldValues } from "react-hook-form";
import { useFormContext, useWatch } from "react-hook-form";
import { toErrorMessage, toPinyin } from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import type { CreateReadingsValues } from "./schemas";
import {
  buildReadingItemsFromPaste,
  countMissingDraftFields,
  parseReadingPasteText,
} from "./readingAutoFill";

type ReadingAutoFillPanelProps = {
  disabled?: boolean;
  onStatus: (message: string) => void;
};

export function ReadingAutoFillPanel({
  disabled = false,
  onStatus,
}: ReadingAutoFillPanelProps) {
  const { getValues, setValue } = useFormContext<CreateReadingsValues>();
  const [pasteText, setPasteText] = useState("");
  const [appendMode, setAppendMode] = useState(false);

  const preview = useMemo(() => {
    const sections = parseReadingPasteText(pasteText);
    const lineCount = sections.reduce(
      (sum, section) => sum + section.lines.length,
      0,
    );
    const bilingualLineCount = sections.reduce(
      (sum, section) =>
        sum +
        section.lines.filter((line) => Boolean(line.textEn.trim())).length,
      0,
    );

    return {
      sectionCount: sections.length,
      lineCount,
      bilingualLineCount,
    };
  }, [pasteText]);

  const handleAutoFill = () => {
    try {
      const items = buildReadingItemsFromPaste(pasteText);
      if (items.length === 0) {
        throw new Error(
          "No reading sections found. Use headings like 课文 1 中文标题, then an English title line, and dialogue lines.",
        );
      }

      const existing = getValues("items") ?? [];
      const merged = appendMode
        ? [...existing, ...items].map((item, index) => ({
            ...item,
            order: index + 1,
          }))
        : items;

      setValue("items", merged, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });

      onStatus(
        `Auto-filled ${items.length} reading(s)${appendMode ? " and appended to existing rows" : ""}. You can adjust fields before saving.`,
      );
    } catch (error) {
      onStatus(toErrorMessage(error));
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-muted/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Paste Dialog Content
          </h4>
          <p className="text-xs text-muted-foreground">
            Paste plain text with headings like 课文 1 中文标题, then an English
            title line, and dialogue lines using : or ：. English dialogue lines
            under each Chinese line map into EN fields automatically.
          </p>
        </div>

        <PasteFormatModal
          title="Reading Paste Format"
          description="Use this structure for fast reading auto-fill."
          formatExample={`课文 1 中文标题
English title
说话人A：中文句子...
Speaker A: English translation...
说话人B：中文句子...
Speaker B: English translation...

课文 2 中文标题
English title
说话人A：中文句子...
Speaker A: English translation...
说话人B：中文句子...
Speaker B: English translation...`}
        />
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={12}
        placeholder={
          "课文 1 谈周末的打算\nTalking about the plan for the weekend\n小丽：周末你有什么打算?\nXiaoli: What are your plans for the weekend?\n小刚：我早就想好了,请你吃饭、看电影、喝咖啡。\nXiaogang: I've already thought it through - I'll treat you to dinner, a movie, and coffee.\n\n课文 2 在家\nAt home\n妈妈：你一直玩儿电脑游戏,作业写完了吗?\nMom: You've been playing computer games all this time, have you finished your homework?"
        }
        className="h-72 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Preview: {preview.sectionCount} reading section(s),{" "}
          {preview.lineCount} dialogue line(s), {preview.bilingualLineCount}{" "}
          line(s) with EN mapping.
        </p>
      </div>

      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={appendMode}
          onChange={(event) => setAppendMode(event.target.checked)}
          disabled={disabled}
        />
        Append to existing rows instead of replacing current rows
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="admin-button"
          onClick={handleAutoFill}
          disabled={disabled}
        >
          Auto Fill
        </button>
      </div>
    </div>
  );
}

type ReadingDraftMissingNoticeProps = {
  className?: string;
};

export function ReadingDraftMissingNotice({
  className = "",
}: ReadingDraftMissingNoticeProps) {
  const { control } = useFormContext<CreateReadingsValues>();
  const items = useWatch({ control, name: "items" }) ?? [];

  const missing = countMissingDraftFields({ items });

  if (missing.totalMissing === 0) {
    return (
      <p
        className={`admin-status-banner admin-status-banner-success ${className}`}
      >
        No missing translation/pinyin fields. Ready for final publish workflow.
      </p>
    );
  }

  return (
    <p className={`admin-status-banner admin-status-banner-error ${className}`}>
      Draft warning: {missing.missingTitleEn} title EN missing,{" "}
      {missing.missingTitlePinyin} title pinyin missing, {missing.missingTextEn}{" "}
      line EN missing, {missing.missingTextPinyin} line pinyin missing. You can
      still save and complete later.
    </p>
  );
}

type LiveReadingBlockPinyinSyncProps<TValues extends FieldValues> = {
  sourceName: FieldPath<TValues>;
  targetName: FieldPath<TValues>;
};

export function LiveReadingBlockPinyinSync<TValues extends FieldValues>({
  sourceName,
  targetName,
}: LiveReadingBlockPinyinSyncProps<TValues>) {
  const { control, setValue } = useFormContext<TValues>();
  const sourceValue = useWatch({ control, name: sourceName });
  const lastGenerated = useRef<string>("");

  useEffect(() => {
    const zh = typeof sourceValue === "string" ? sourceValue : "";
    const nextPinyin = toPinyin(zh);

    if (nextPinyin === lastGenerated.current) return;
    lastGenerated.current = nextPinyin;

    setValue(targetName, nextPinyin as TValues[FieldPath<TValues>], {
      shouldDirty: true,
      shouldValidate: false,
      shouldTouch: false,
    });
  }, [sourceValue, setValue, targetName]);

  return null;
}
