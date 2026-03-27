import { useEffect, useRef } from "react";
import { SelectField, TextareaField, TextField } from "@repo/forms";
import type { ExerciseType } from "@repo/types";
import { Trash2 } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import {
  EXERCISE_TYPES,
  getExercisePayloadTemplate,
  parseJsonObject,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import {
  formatPayloadValidationErrors,
  validateExercisePayload,
} from "@/features/exercises/payloadValidation";
import {
  defaultExerciseType,
  EXERCISE_REQUIRED_PAYLOAD_KEYS,
  EXERCISE_TYPE_HELP_TEXT,
  requiresExerciseAudio,
  type CreateExercisesValues,
} from "@/features/exercises/schemas";
import { ExerciseOptionsBuilder } from "./ExerciseOptionsBuilder";

type ExerciseRowCardProps = {
  index: number;
  editorMode: "guided" | "json";
  canRemove: boolean;
  accessToken: string;
  onRemove: () => void;
  onStatus: (message: string) => void;
};

export function ExerciseRowCard({
  index,
  editorMode,
  canRemove,
  accessToken,
  onRemove,
  onStatus,
}: ExerciseRowCardProps) {
  const { getValues, setValue } = useFormContext<CreateExercisesValues>();

  const typePath = `items.${index}.type` as const;
  const payloadPath = `items.${index}.payloadJson` as const;
  const audioPath = `items.${index}.audioUrl` as const;

  const selectedType = useWatch({ name: typePath }) as ExerciseType | undefined;
  const payloadText = String(useWatch({ name: payloadPath }) ?? "");
  const selectedAudioUrl = useWatch({ name: audioPath }) as string | undefined;

  const currentType = selectedType ?? defaultExerciseType;
  const isJsonEditor = editorMode === "json";
  const previousTypeRef = useRef<ExerciseType>(currentType);

  useEffect(() => {
    const previousType = previousTypeRef.current;
    if (previousType === currentType) return;

    const currentPayload = String(getValues(payloadPath) ?? "").trim();
    const previousTemplate = getExercisePayloadTemplate(previousType).trim();

    if (!currentPayload || currentPayload === previousTemplate) {
      setValue(payloadPath, getExercisePayloadTemplate(currentType), {
        shouldDirty: true,
      });
    }

    previousTypeRef.current = currentType;
  }, [currentType, getValues, payloadPath, setValue]);

  const requiredKeys = EXERCISE_REQUIRED_PAYLOAD_KEYS[currentType];

  const normalizePayload = () => {
    try {
      const parsed = parseJsonObject(String(getValues(payloadPath) ?? "{}"));

      const validation = validateExercisePayload(currentType, parsed);
      if (validation.errors.length > 0) {
        onStatus(
          `Exercise #${index + 1}: ${formatPayloadValidationErrors(validation.errors)}`,
        );
        return;
      }

      setValue(payloadPath, stringifyPrettyJson(parsed), { shouldDirty: true });
      onStatus(`Exercise #${index + 1}: payload normalized and validated.`);
    } catch (error) {
      onStatus(toErrorMessage(error));
    }
  };

  const injectAudioIntoPayload = () => {
    try {
      const audioUrl = String(selectedAudioUrl ?? "").trim();
      if (!audioUrl) {
        onStatus(`Exercise #${index + 1}: upload audio first.`);
        return;
      }

      const parsed = parseJsonObject(String(getValues(payloadPath) ?? "{}"));
      parsed.audio = audioUrl;
      setValue(payloadPath, stringifyPrettyJson(parsed), { shouldDirty: true });
      onStatus(`Exercise #${index + 1}: audio injected into payload.`);
    } catch (error) {
      onStatus(toErrorMessage(error));
    }
  };

  return (
    <div className="rounded-md border border-border/50 bg-card/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">
          Exercise #{index + 1}
        </h4>
        <button
          type="button"
          className="admin-button h-8 px-2"
          onClick={onRemove}
          disabled={!canRemove}
        >
          <Trash2 size={14} />
        </button>
      </div>

      <div className="admin-form-grid">
        <SelectField<CreateExercisesValues>
          name={typePath as never}
          label="Exercise Type"
          options={EXERCISE_TYPES.map((type) => ({
            value: type,
            label: type,
          }))}
          className="xl:col-span-4"
        />
        <TextField<CreateExercisesValues>
          name={`items.${index}.section` as never}
          label="Section"
          className="xl:col-span-2"
        />
        <TextField<CreateExercisesValues>
          name={`items.${index}.order` as never}
          type="number"
          label="Order"
          className="xl:col-span-2"
        />
        <TextField<CreateExercisesValues>
          name={`items.${index}.titleZh` as never}
          label="Title ZH"
          className="xl:col-span-2"
        />
        <TextField<CreateExercisesValues>
          name={`items.${index}.titleEn` as never}
          label="Title EN"
          className="xl:col-span-2"
        />

        {requiresExerciseAudio(currentType) ? (
          <AudioUrlField<CreateExercisesValues>
            name={audioPath as never}
            label="Exercise Audio"
            accessToken={accessToken}
            className="xl:col-span-4"
          />
        ) : null}

        {isJsonEditor ? (
          <TextareaField<CreateExercisesValues>
            name={payloadPath as never}
            label="Type-specific Payload JSON"
            rows={12}
            className="xl:col-span-12"
          />
        ) : null}
      </div>

      {!isJsonEditor ? (
        <ExerciseOptionsBuilder
          type={currentType}
          rowNumber={index + 1}
          payloadText={payloadText}
          accessToken={accessToken}
          onPayloadChange={(nextPayload: string) => {
            setValue(payloadPath, nextPayload, { shouldDirty: true });
          }}
          onStatus={onStatus}
        />
      ) : null}

      <div className="mt-3 rounded-md border border-border/60 bg-muted/20 p-3 text-sm text-muted-foreground">
        <p>{EXERCISE_TYPE_HELP_TEXT[currentType]}</p>
        <p className="mt-1">Required payload keys: {requiredKeys.join(", ")}</p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="admin-button"
          onClick={() => {
            setValue(payloadPath, getExercisePayloadTemplate(currentType), {
              shouldDirty: true,
            });
            onStatus(`Exercise #${index + 1}: type template loaded.`);
          }}
        >
          Load Type Template
        </button>
        {isJsonEditor ? (
          <button
            type="button"
            className="admin-button"
            onClick={normalizePayload}
          >
            Normalize Payload JSON
          </button>
        ) : null}
        {isJsonEditor && requiresExerciseAudio(currentType) ? (
          <button
            type="button"
            className="admin-button"
            onClick={injectAudioIntoPayload}
          >
            Inject Audio into Payload
          </button>
        ) : null}
      </div>
    </div>
  );
}
