export function updateDraftAtIndex<T>(
  drafts: T[],
  targetIndex: number,
  updater: (draft: T) => T,
): T[] {
  return drafts.map((draft, index) =>
    index === targetIndex ? updater(draft) : draft,
  );
}

export function removeDraftAtIndex<T>(
  drafts: T[],
  targetIndex: number,
  minLength = 1,
): T[] {
  if (drafts.length <= minLength) {
    return drafts;
  }

  return drafts.filter((_, index) => index !== targetIndex);
}

export function resetDraftAtIndex<T>(
  drafts: T[],
  targetIndex: number,
  createDefault: () => T,
): T[] {
  return drafts.map((draft, index) =>
    index === targetIndex ? createDefault() : draft,
  );
}
