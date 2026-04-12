export function toLowercasePinyin(value?: string | null): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toLowerCase() : "";
}
