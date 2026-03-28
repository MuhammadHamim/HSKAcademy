import type { ExerciseAutoFillResponse, ExerciseType } from "@repo/types";

export type ExerciseAutoFillResult = ExerciseAutoFillResponse;

export type ExerciseAutoFillParseOptions = {
  accessToken?: string;
};

export type ExerciseAutoFillParser = (
  input: string,
  options?: ExerciseAutoFillParseOptions,
) => ExerciseAutoFillResult | Promise<ExerciseAutoFillResult>;
