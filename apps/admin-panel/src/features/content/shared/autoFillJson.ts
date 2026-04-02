import { z } from "zod";
import { parseJsonObject } from "@/features/content/shared/helpers";

function formatIssuePath(path: Array<string | number | symbol>) {
  if (path.length === 0) {
    return "root";
  }

  return path
    .map((segment) =>
      typeof segment === "number"
        ? `[${segment}]`
        : typeof segment === "symbol"
          ? segment.description || "symbol"
          : String(segment),
    )
    .join(".")
    .replace(/\.\[/g, "[");
}

function formatZodIssues(error: z.ZodError, contextLabel: string) {
  const issues = error.issues.slice(0, 5).map((issue) => {
    const path = formatIssuePath(issue.path);
    return `${path}: ${issue.message}`;
  });

  const suffix = error.issues.length > 5 ? " ..." : "";
  return `${contextLabel} JSON is invalid. ${issues.join(" | ")}${suffix}`;
}

export function parseAutoFillJsonInput<T>(
  input: string,
  schema: z.ZodType<T>,
  contextLabel: string,
): T {
  const parsedObject = parseJsonObject(input);
  const parsedResult = schema.safeParse(parsedObject);

  if (!parsedResult.success) {
    throw new Error(formatZodIssues(parsedResult.error, contextLabel));
  }

  return parsedResult.data;
}

export function safeParseAutoFillJsonInput<T>(
  input: string,
  schema: z.ZodType<T>,
  contextLabel: string,
):
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: string;
    } {
  try {
    return {
      ok: true,
      data: parseAutoFillJsonInput(input, schema, contextLabel),
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : `${contextLabel} JSON is invalid.`,
    };
  }
}
