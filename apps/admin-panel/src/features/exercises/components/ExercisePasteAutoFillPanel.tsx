import type { ExerciseType } from "@repo/types";
import {
  getExerciseAutoFillHint,
  getExerciseAutoFillTemplate,
} from "@/features/exercises/autoFill";

type ExercisePasteAutoFillPanelProps = {
  type: ExerciseType;
  value: string;
  onValueChange: (value: string) => void;
  onApply: () => void;
};

export function ExercisePasteAutoFillPanel({
  type,
  value,
  onValueChange,
  onApply,
}: ExercisePasteAutoFillPanelProps) {
  const template = getExerciseAutoFillTemplate(type);

  return (
    <div className="mt-3 space-y-2 rounded-md border border-dashed border-border/60 bg-muted/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">
            Paste Text Auto Fill
          </p>
          <p className="text-xs text-muted-foreground">
            {getExerciseAutoFillHint(type)}
          </p>
        </div>
        <button
          type="button"
          className="admin-button admin-button-primary"
          onClick={onApply}
        >
          Auto Fill
        </button>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Expected Paste Format
        </p>
        <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border/50 bg-background px-3 py-2 text-[11px] leading-5 text-muted-foreground">
          {template}
        </pre>
      </div>

      <textarea
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        rows={12}
        placeholder={template}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
      />
    </div>
  );
}
