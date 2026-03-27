function normalizeTitle(value: string | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[._\-/:|]/g, "");
}

export function shouldShowLocalizedLine(
  primary?: string,
  comparison?: string,
): boolean {
  if (!primary) return false;
  const a = normalizeTitle(primary);
  const b = normalizeTitle(comparison);
  if (!a) return false;
  if (!b) return true;
  return a !== b;
}
