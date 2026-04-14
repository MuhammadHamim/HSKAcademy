import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import type { CreateGrammarValues } from "./schemas";
import {
  analyzeGrammarPasteText,
  buildGrammarItemsFromPaste,
  GRAMMAR_JSON_FORMAT_EXAMPLE,
} from "./grammarAutoFill";

type GrammarAutoFillPanelProps = {
  disabled?: boolean;
  onStatus: (message: string) => void;
};

export function GrammarAutoFillPanel({
  disabled = false,
  onStatus,
}: GrammarAutoFillPanelProps) {
  const { getValues, setValue } = useFormContext<CreateGrammarValues>();
  const [pasteText, setPasteText] = useState("");
  const [appendMode, setAppendMode] = useState(false);

  const preview = useMemo(
    () => analyzeGrammarPasteText(pasteText),
    [pasteText],
  );

  const handleAutoFill = () => {
    try {
      const items = buildGrammarItemsFromPaste(pasteText);
      if (items.length === 0) {
        throw new Error("No grammar items found. Paste valid JSON first.");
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
        `Auto-filled ${items.length} grammar point(s)${appendMode ? " and appended to existing rows" : ""}. Review and adjust before saving.`,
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
            Paste Grammar JSON
          </h4>
          <p className="text-xs text-muted-foreground">
            Paste strict JSON with an items array. Auto Fill maps each item to a
            grammar row with structured examples.
          </p>
        </div>

        <PasteFormatModal
          title="Grammar JSON Format"
          description="Use strict JSON for fast grammar auto-fill."
          formatExample={GRAMMAR_JSON_FORMAT_EXAMPLE}
          triggerLabel="View JSON Format"
          aiPromptPrefix="Return valid JSON only (no markdown, no comments). Follow this exact schema:"
        />
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={14}
        placeholder={GRAMMAR_JSON_FORMAT_EXAMPLE}
        className="h-80 w-full rounded-md border border-border/60 bg-background/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Preview: {preview.items.length} grammar point(s) parsed from JSON.
        </p>
        {preview.errorMessage ? (
          <p className="mt-2 text-destructive">{preview.errorMessage}</p>
        ) : preview.items.length > 0 ? (
          <p className="mt-2 text-emerald-700">JSON looks valid.</p>
        ) : (
          <p className="mt-2">Paste JSON to preview parsed items.</p>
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
        Auto Fill Grammar
      </button>
    </div>
  );
}
