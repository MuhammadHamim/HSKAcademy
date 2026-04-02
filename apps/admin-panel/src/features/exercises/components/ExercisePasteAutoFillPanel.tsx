import type { ExerciseType } from "@repo/types";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import {
  getExerciseAutoFillHint,
  getExerciseAutoFillTemplate,
} from "@/features/exercises/autoFill";

type ExercisePasteAutoFillPanelProps = {
  type: ExerciseType;
  value: string;
  onValueChange: (value: string) => void;
  onApply: () => void;
  isApplying?: boolean;
};

export function ExercisePasteAutoFillPanel({
  type,
  value,
  onValueChange,
  onApply,
  isApplying = false,
}: ExercisePasteAutoFillPanelProps) {
  const template = getExerciseAutoFillTemplate(type);

  return (
    <div className="mt-3 space-y-2 rounded-md border border-dashed border-border/60 bg-muted/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">
            Paste JSON Auto Fill
          </p>
          <p className="text-xs text-muted-foreground">
            {getExerciseAutoFillHint(type)}
          </p>
        </div>

        <PasteFormatModal
          title="Exercise JSON Auto Fill Format"
          description="Use strict JSON for exercise auto-fill parsing."
          formatExample={template}
          triggerLabel="View JSON Format"
          aiPromptPrefix="Return valid JSON only (no markdown, no comments). Follow this exact schema:"
        />

        <button
          type="button"
          className="admin-button admin-button-primary"
          onClick={onApply}
          disabled={isApplying}
        >
          {isApplying ? "Applying..." : "Auto Fill"}
        </button>
      </div>

      <textarea
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        rows={12}
        placeholder={template}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={isApplying}
      />
    </div>
  );
}
