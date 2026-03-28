import type { ExerciseType } from "@repo/types";

export type ExerciseAutoFillResult = {
  type: ExerciseType;
  titleZh: string;
  titleEn: string;
  payloadPatch: Record<string, unknown>;
  summary: string;
};

export type ExerciseAutoFillParser = (input: string) => ExerciseAutoFillResult;
