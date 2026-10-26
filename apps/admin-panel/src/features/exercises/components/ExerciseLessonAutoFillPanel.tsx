import { useMemo, useState } from "react";
import type { ExerciseType } from "@repo/types";
import { useFormContext, useWatch } from "react-hook-form";
import {
  toErrorMessage,
  parseJsonObject,
  stringifyPrettyJson,
} from "@/features/content/shared/helpers";
import { getExercisePayloadTemplate } from "@/features/content/shared/helpers";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import {
  getLessonExerciseAutoFillHint,
  getLessonExerciseAutoFillTemplate,
  parseLessonExerciseAutoFillText,
} from "@/features/exercises/autoFill";
import {
  getDefaultExerciseSection,
  defaultExerciseType,
  emptyExerciseItem,
  type CreateExercisesValues,
} from "@/features/exercises/schemas";

type ExerciseLessonAutoFillPanelProps = {
  disabled?: boolean;
  autoExpandRows?: boolean;
  onStatus: (message: string) => void;
};

export function ExerciseLessonAutoFillPanel({
  disabled = false,
  autoExpandRows = false,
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

  const safeParsePayload = (value: unknown) => {
    try {
      return parseJsonObject(String(value ?? "{}"));
    } catch {
      return {} as Record<string, unknown>;
    }
  };

  const handleApply = async () => {
    try {
      setIsApplying(true);

      if (!pasteText.trim()) {
        throw new Error("Paste lesson exercise JSON first.");
      }

      const parsedItems = await parseLessonExerciseAutoFillText(pasteText, {
        rowTypes,
      });
      if (parsedItems.length === 0) {
        throw new Error("No exercise items found in pasted JSON.");
      }

      const sortedItems = [...parsedItems].sort(
        (left, right) => left.order - right.order,
      );

      const currentRows = getValues("items") ?? [];
      if (currentRows.length === 0 && !autoExpandRows) {
        throw new Error("Add exercise rows first.");
      }

      const rowsToApply = autoExpandRows
        ? sortedItems.length
        : Math.min(currentRows.length, sortedItems.length);
      let appliedRows = 0;

      const rowsForAutoFill = autoExpandRows
        ? sortedItems.map(
            (item, index) =>
              currentRows[index] ?? {
                ...emptyExerciseItem,
                type: item.type,
                section: getDefaultExerciseSection(item.type),
                order: item.order || index + 1,
                payloadJson: getExercisePayloadTemplate(item.type),
              },
          )
        : currentRows;

      const nextRows = rowsForAutoFill.map((row, index) => {
        if (index >= rowsToApply) {
          return row;
        }

        const nextAutoFill = sortedItems[index];
        if (!row || !nextAutoFill) {
          return row;
        }

        const resolvedSection =
          row.section || getDefaultExerciseSection(nextAutoFill.type);

        const existingPayload = safeParsePayload(row.payloadJson);
        const nextPayload: Record<string, unknown> = {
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

        appliedRows += 1;

        return {
          ...row,
          type: nextAutoFill.type,
          section: resolvedSection,
          order: nextAutoFill.order,
          titleZh: nextAutoFill.titleZh,
          titleEn: nextAutoFill.titleEn,
          payloadJson: stringifyPrettyJson(nextPayload),
        };
      });

      setValue("items" as never, nextRows as never, {
        shouldDirty: true,
      });

      const missingRows =
        rowsForAutoFill.length > rowsToApply
          ? Array.from(
              { length: rowsForAutoFill.length - rowsToApply },
              (_, offset) => rowsToApply + offset + 1,
            )
          : [];
      const unusedItems = Math.max(0, parsedItems.length - rowsToApply);

      if (appliedRows === 0) {
        throw new Error("No rows were updated. Add rows and try again.");
      }

      const statusParts = [
        `Lesson auto-fill applied to ${appliedRows}/${rowsForAutoFill.length} row(s).`,
      ];

      if (missingRows.length > 0) {
        statusParts.push(
          `No JSON entry for row(s): ${missingRows.join(", ")}. Add more items to fill them.`,
        );
      }

      if (unusedItems > 0) {
        statusParts.push(
          `${unusedItems} pasted item(s) were not used because there are fewer rows than items.`,
        );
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
        className="h-80 w-full rounded-md border border-border/60 bg-background/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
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
