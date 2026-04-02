function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  return value as Record<string, unknown>;
}

function toStatusCode(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value.trim(), 10);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

function toMessage(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getErrorStatusCode(error: unknown): number | undefined {
  const root = asRecord(error);
  const nested = asRecord(root?.error);

  const candidates: unknown[] = [
    root?.statusCode,
    root?.status,
    root?.http_code,
    nested?.statusCode,
    nested?.status,
    nested?.http_code,
  ];

  for (const candidate of candidates) {
    const code = toStatusCode(candidate);
    if (typeof code === "number" && code >= 100 && code < 600) {
      return code;
    }
  }

  return undefined;
}

export function getErrorMessage(
  error: unknown,
  fallback = "Unknown error",
): string {
  if (error instanceof Error) {
    const message = toMessage(error.message);
    if (message) {
      return message;
    }
  }

  const directMessage = toMessage(error);
  if (directMessage) {
    return directMessage;
  }

  const root = asRecord(error);
  const nested = asRecord(root?.error);

  const messageCandidates: unknown[] = [
    root?.message,
    root?.reason,
    root?.detail,
    root?.error_description,
    root?.error,
    nested?.message,
    nested?.reason,
    nested?.detail,
    nested?.error_description,
    nested?.error,
  ];

  for (const candidate of messageCandidates) {
    const candidateMessage = toMessage(candidate);
    if (candidateMessage) {
      return candidateMessage;
    }
  }

  try {
    const serialized = JSON.stringify(error);
    const serializedMessage = toMessage(serialized);
    if (serializedMessage && serializedMessage !== "{}") {
      return serializedMessage;
    }
  } catch {
    // Ignore serialization errors and fall back to default.
  }

  return fallback;
}
