import { useMemo, useState } from "react";
import type { ExerciseType } from "@repo/types";
import { useFormContext, useWatch } from "react-hook-form";
import {
  toErrorMessage,
  parseJsonObject,
  stringifyPrettyJson,
} from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import {
  getLessonExerciseAutoFillHint,
  getLessonExerciseAutoFillTemplate,
  parseLessonExerciseAutoFillText,
} from "@/features/exercises/autoFill";
import {
  defaultExerciseType,
  type CreateExercisesValues,
} from "@/features/exercises/schemas";

type ExerciseLessonAutoFillPanelProps = {
  disabled?: boolean;
  onStatus: (message: string) => void;
};

export function ExerciseLessonAutoFillPanel({
  disabled = false,
  onStatus,
}: ExerciseLessonAutoFillPanelProps) {
  const { getValues, setValue } = useFormContext<CreateExercisesValues>();
  const rows =
    (useWatch({ name: "items" as const }) as CreateExercisesValues["items"]) ??
    [];

  const [pasteText, setPasteText] = useState("");
  const [isApplying, setIsApplying] = useState(false);

  const rowTypes = useMemo(
    () => rows.map((row) => (row?.type ?? defaultExerciseType) as ExerciseType),
    [rows],
  );

  const uniqueTypes = useMemo(() => Array.from(new Set(rowTypes)), [rowTypes]);

  const formatExample = useMemo(
    () => getLessonExerciseAutoFillTemplate(rowTypes),
    [rowTypes],
  );

  const hint = useMemo(
    () => getLessonExerciseAutoFillHint(rowTypes),
    [rowTypes],
  );

  const handleApply = async () => {
    try {
      setIsApplying(true);

      if (!pasteText.trim()) {
        throw new Error("Paste lesson exercise JSON first.");
      }

      const parsedItems = await parseLessonExerciseAutoFillText(pasteText);
      if (parsedItems.length === 0) {
        throw new Error("No exercise items found in pasted JSON.");
      }

      const currentRows = getValues("items") ?? [];
      if (currentRows.length === 0) {
        throw new Error("Add exercise rows first.");
      }

      const queueByType = new Map<ExerciseType, typeof parsedItems>();
      for (const parsedItem of parsedItems) {
        const queue = queueByType.get(parsedItem.type);
        if (queue) {
          queue.push(parsedItem);
          continue;
        }

        queueByType.set(parsedItem.type, [parsedItem]);
      }

      let appliedRows = 0;
      const missingRows: number[] = [];

      for (const [index, row] of currentRows.entries()) {
        const rowType = (row?.type ?? defaultExerciseType) as ExerciseType;
        const queue = queueByType.get(rowType);
        const nextAutoFill = queue?.shift();

        if (!nextAutoFill) {
          missingRows.push(index + 1);
          continue;
        }

        const existingPayload = parseJsonObject(
          String(row.payloadJson ?? "{}"),
        );
        const nextPayload: Record<string, unknown> = {
          ...existingPayload,
          ...nextAutoFill.payloadPatch,
        };

        const audioFromField = String(row.audioUrl ?? "").trim();
        if (audioFromField) {
          nextPayload.audio = audioFromField;
        } else if (
          typeof existingPayload.audio === "string" &&
          existingPayload.audio.trim()
        ) {
          nextPayload.audio = existingPayload.audio;
        } else if (
          typeof existingPayload.audioUrl === "string" &&
          existingPayload.audioUrl.trim()
        ) {
          nextPayload.audio = existingPayload.audioUrl;
        }

        if (typeof nextPayload.audio === "string" && nextPayload.audio.trim()) {
          delete nextPayload.audioUrl;
        }

        setValue(
          `items.${index}.titleZh` as never,
          nextAutoFill.titleZh as never,
          {
            shouldDirty: true,
          },
        );
        setValue(
          `items.${index}.titleEn` as never,
          nextAutoFill.titleEn as never,
          {
            shouldDirty: true,
          },
        );
        setValue(
          `items.${index}.payloadJson` as never,
          stringifyPrettyJson(nextPayload) as never,
          {
            shouldDirty: true,
          },
        );

        appliedRows += 1;
      }

      const unusedItems = Array.from(queueByType.values()).reduce(
        (sum, queue) => sum + queue.length,
        0,
      );

      if (appliedRows === 0) {
        throw new Error(
          "No rows were matched. Ensure JSON item.type values match your current row exercise types.",
        );
      }

      const statusParts = [
        `Lesson auto-fill applied to ${appliedRows}/${currentRows.length} row(s).`,
      ];

      if (missingRows.length > 0) {
        statusParts.push(
          `No JSON entry for row(s): ${missingRows.join(", ")}.`,
        );
      }

      if (unusedItems > 0) {
        statusParts.push(`${unusedItems} pasted item(s) were not used.`);
      }

      onStatus(statusParts.join(" "));
    } catch (error) {
      onStatus(toErrorMessage(error));
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-muted/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Lesson JSON Auto Fill (All Rows)
          </h4>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>

        <PasteFormatModal
          title="Exercise Lesson JSON Auto Fill Format"
          description="Use strict JSON with items[] and include type for each entry."
          formatExample={formatExample}
          triggerLabel="View JSON Format"
          aiPromptPrefix="Return valid JSON only (no markdown, no comments). Follow this exact schema:"
        />
      </div>

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Current rows: {rows.length}. Active types:{" "}
          {uniqueTypes.join(", ") || "-"}.
        </p>
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={14}
        placeholder={formatExample}
        className="h-80 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled || isApplying}
      />

      <button
        type="button"
        className="admin-button admin-button-primary"
        onClick={handleApply}
        disabled={disabled || isApplying}
      >
        {isApplying ? "Applying..." : "Auto Fill All Exercise Rows"}
      </button>
    </div>
  );
}
