import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import type { CreateVocabularyValues } from "./schemas";
import {
  analyzeVocabularyPasteText,
  buildVocabularyItemsFromPaste,
} from "./vocabularyAutoFill";

type VocabularyAutoFillPanelProps = {
  disabled?: boolean;
  defaultReading?: string;
  onStatus: (message: string) => void;
};

export function VocabularyAutoFillPanel({
  disabled = false,
  defaultReading,
  onStatus,
}: VocabularyAutoFillPanelProps) {
  const { getValues, setValue } = useFormContext<CreateVocabularyValues>();
  const [pasteText, setPasteText] = useState("");
  const [appendMode, setAppendMode] = useState(false);

  const preview = useMemo(
    () => analyzeVocabularyPasteText(pasteText),
    [pasteText],
  );

  const previewItems = buildVocabularyItemsFromPaste(pasteText, {
    defaultReading,
  });

  const handleAutoFill = () => {
    try {
      const items = previewItems;

      if (items.length === 0) {
        throw new Error(
          "No vocabulary rows found. Use lines like 中文 - English - part of speech.",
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
        `Auto-filled ${items.length} vocabulary item(s)${appendMode ? " and appended to existing rows" : ""}. Review and adjust before saving.`,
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
            Paste Vocabulary Lines
          </h4>
          <p className="text-xs text-muted-foreground">
            One entry per line using: Chinese word - English meaning - part of
            speech.
          </p>
        </div>

        <PasteFormatModal
          title="Vocabulary Paste Format"
          description="Use this structure for fast vocabulary auto-fill."
          formatExample={`中文词 - English meaning - part of speech
中文词 - English meaning - verb phrase`}
        />
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={14}
        placeholder={
          "锻炼 - exercise, to work out - verb\n去公园 - go to the park - verb phrase\n眼镜 - glasses, eyeglasses - noun"
        }
        className="h-80 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Preview: {preview.items.length} valid row(s) from{" "}
          {preview.totalNonEmptyLines} non-empty line(s).
        </p>
        {preview.invalidLines.length > 0 ? (
          <div className="mt-2">
            <p className="font-semibold text-destructive">
              {preview.invalidLines.length} malformed line(s) will be skipped:
            </p>
            <div className="custom-scrollbar mt-2 max-h-24 space-y-1 overflow-y-auto rounded-md border border-border/60 bg-background/80 p-2">
              {preview.invalidLines.map((issue) => (
                <p
                  key={`${issue.lineNumber}-${issue.line}`}
                  className="wrap-break-word"
                >
                  Line {issue.lineNumber}: {issue.reason}
                </p>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-emerald-700">All parsed lines look valid.</p>
        )}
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

      <button
        type="button"
        className="admin-button"
        onClick={handleAutoFill}
        disabled={disabled}
      >
        Auto Fill Vocabulary
      </button>
    </div>
  );
}
