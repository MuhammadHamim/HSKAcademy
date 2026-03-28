import { parseRearrangeWordsAutoFill as requestRearrangeWordsAutoFill } from "@repo/queries";
import type {
  ExerciseAutoFillParseOptions,
  ExerciseAutoFillResult,
} from "./types";

export async function parseRearrangeWordsAutoFill(
  input: string,
  options?: ExerciseAutoFillParseOptions,
): Promise<ExerciseAutoFillResult> {
  const pastedText = input.trim();
  if (!pastedText) {
    throw new Error("Paste text is empty.");
  }

  const accessToken = options?.accessToken?.trim();
  if (!accessToken) {
    throw new Error(
      "Admin access token is missing. Please sign in again and retry auto-fill.",
    );
  }

  return requestRearrangeWordsAutoFill(pastedText, accessToken);
}
