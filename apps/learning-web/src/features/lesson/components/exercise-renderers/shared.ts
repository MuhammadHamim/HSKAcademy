import type { IExercise } from "@repo/types";

export type GenericRecord = Record<string, unknown>;
export type TrueFalseChoiceId = "TRUE" | "FALSE";

const TRUTHY_VALUES = new Set([
  "true",
  "t",
  "yes",
  "y",
  "1",
  "correct",
  "right",
  "a",
]);

const FALSY_VALUES = new Set([
  "false",
  "f",
  "no",
  "n",
  "0",
  "wrong",
  "incorrect",
  "b",
]);

export function toRecord(value: unknown): GenericRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as GenericRecord;
}

export function toText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function toPositiveOrder(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(1, Math.trunc(value));
  }

  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      return Math.max(1, Math.trunc(parsed));
    }

    if (/^[A-Z]$/.test(normalized)) {
      return normalized.charCodeAt(0) - 64;
    }
  }

  return fallback;
}

export function toChoiceId(value: unknown): string | undefined {
  return toText(value)?.toUpperCase();
}

export function fallbackChoiceId(index: number): string {
  if (index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }

  return `O${index + 1}`;
}

export function toArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function toBooleanValue(value: unknown): boolean | undefined {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    if (value === 1) {
      return true;
    }

    if (value === 0) {
      return false;
    }

    return undefined;
  }

  const text = toText(value);
  if (!text) {
    return undefined;
  }

  const normalized = text.trim().toLowerCase();
  if (TRUTHY_VALUES.has(normalized)) {
    return true;
  }

  if (FALSY_VALUES.has(normalized)) {
    return false;
  }

  return undefined;
}

export function toTrueFalseChoiceId(
  value: unknown,
): TrueFalseChoiceId | undefined {
  const booleanValue = toBooleanValue(value);
  if (booleanValue === true) {
    return "TRUE";
  }

  if (booleanValue === false) {
    return "FALSE";
  }

  return undefined;
}

export function resolveExerciseTitle(
  exercise: IExercise,
  fallback: string,
): string {
  const english = toText(exercise.title.en);
  const hanzi = toText(exercise.title.zh);
  return english ?? hanzi ?? fallback;
}
