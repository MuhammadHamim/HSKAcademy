import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import type { CreateGrammarValues } from "./schemas";
import {
  buildGrammarItemsFromPaste,
  parseGrammarPasteText,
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

  const preview = useMemo(() => {
    const drafts = parseGrammarPasteText(pasteText);
    const exampleCount = drafts.reduce(
      (sum, item) => sum + item.examples.length,
      0,
    );
    const bilingualExampleCount = drafts.reduce(
      (sum, item) =>
        sum +
        item.examples.filter((example) => Boolean(example.textEn.trim()))
          .length,
      0,
    );
    const missingStructureCount = drafts.filter(
      (item) => !item.structure.trim(),
    ).length;

    return {
      grammarCount: drafts.length,
      exampleCount,
      bilingualExampleCount,
      missingStructureCount,
    };
  }, [pasteText]);

  const handleAutoFill = () => {
    try {
      const items = buildGrammarItemsFromPaste(pasteText);
      if (items.length === 0) {
        throw new Error(
          "No grammar points found. Use a title line followed by Explanation/Structure/Examples.",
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
        `Auto-filled ${items.length} grammar point(s)${appendMode ? " and appended to existing rows" : ""}. Review and complete any missing fields.`,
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
            Paste Grammar Points
          </h4>
          <p className="text-xs text-muted-foreground">
            Use title + labels: Explanation, Structure, Examples. Numbering is
            optional.
          </p>
        </div>

        <PasteFormatModal
          title="Grammar Paste Format"
          description="Use this structure for fast grammar auto-fill."
          formatExample={`Grammar Title
Explanation: ...
Structure: ...
Examples
句子1。
Sentence 1 in English
句子2。
Sentence 2 in English

or

1. Grammar Title
Explanation: ...
Structure: ...
Examples
句子1。`}
        />
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={14}
        placeholder={
          "Adjective Structure '又...又...'\nExplanation: Indicates that the subject possesses two qualities or characteristics simultaneously.\nStructure: Subject + 又 + Adj1 + 又 + Adj2\nExamples\n他又年轻又帅。\nHe is both young and handsome.\n西瓜又大又甜。\nThe watermelon is both big and sweet.\n\nSimultaneous Actions (V1 + 着 + V2)\nExplanation: Following a verb, 着 indicates that the action or state is continuing.\nStructure: Subject + V1 + 着 + V2\nExamples\n她总是笑着跟客人说话。\nShe always talks to guests with a smile."
        }
        className="h-80 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Preview: {preview.grammarCount} grammar point(s),{" "}
          {preview.exampleCount} example line(s),{" "}
          {preview.bilingualExampleCount} bilingual example(s).
        </p>
        {preview.missingStructureCount > 0 ? (
          <p className="mt-1 text-destructive">
            {preview.missingStructureCount} point(s) are missing Structure
            lines.
          </p>
        ) : null}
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
