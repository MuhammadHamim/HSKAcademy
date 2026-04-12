import { useEffect, useMemo, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";

type CourseDraftFormSyncProps<TValues extends Record<string, unknown>, TItem> = {
  enabled: boolean;
  fieldName: string;
  onItemsChange: (items: TItem[]) => void;
};

export function CourseDraftFormSync<
  TValues extends Record<string, unknown>,
  TItem,
>({ enabled, fieldName, onItemsChange }: CourseDraftFormSyncProps<TValues, TItem>) {
  const { control } = useFormContext<TValues>();
  const previousSnapshotRef = useRef<string | null>(null);
  const watchedItems =
    (useWatch({ control, name: fieldName as never }) as TItem[] | undefined) ??
    [];
  const snapshot = useMemo(() => JSON.stringify(watchedItems), [watchedItems]);

  useEffect(() => {
    if (!enabled) {
      previousSnapshotRef.current = null;
      return;
    }

    if (previousSnapshotRef.current === snapshot) {
      return;
    }

    previousSnapshotRef.current = snapshot;
    onItemsChange(watchedItems);
  }, [enabled, onItemsChange, snapshot, watchedItems]);

  return null;
}
