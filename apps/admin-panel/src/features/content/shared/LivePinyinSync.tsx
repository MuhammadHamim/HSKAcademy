import { useEffect, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import type { FieldPath, FieldValues } from "react-hook-form";
import { toPinyin } from "./helpers";

type LivePinyinSyncProps<TValues extends FieldValues> = {
  sourceName: FieldPath<TValues>;
  targetName: FieldPath<TValues>;
};

export function LivePinyinSync<TValues extends FieldValues>({
  sourceName,
  targetName,
}: LivePinyinSyncProps<TValues>) {
  const { control, setValue } = useFormContext<TValues>();
  const sourceValue = useWatch({ control, name: sourceName });
  const lastGenerated = useRef<string>("");

  useEffect(() => {
    const zh = typeof sourceValue === "string" ? sourceValue : "";
    const nextPinyin = toPinyin(zh);

    if (nextPinyin === lastGenerated.current) return;
    lastGenerated.current = nextPinyin;

    setValue(targetName, nextPinyin as TValues[FieldPath<TValues>], {
      shouldDirty: true,
      shouldValidate: false,
      shouldTouch: false,
    });
  }, [sourceValue, setValue, targetName]);

  return null;
}

type LivePinyinAutoFillProps<TValues extends FieldValues> = {
  sourceName: FieldPath<TValues>;
  targetName: FieldPath<TValues>;
};

export function LivePinyinAutoFill<TValues extends FieldValues>({
  sourceName,
  targetName,
}: LivePinyinAutoFillProps<TValues>) {
  const { control, setValue } = useFormContext<TValues>();
  const sourceValue = useWatch({ control, name: sourceName });
  const targetValue = useWatch({ control, name: targetName });
  const lastGenerated = useRef<string>("");

  useEffect(() => {
    const currentTarget =
      typeof targetValue === "string" ? targetValue.trim() : "";
    if (currentTarget) {
      return;
    }

    const zh = typeof sourceValue === "string" ? sourceValue : "";
    const nextPinyin = toPinyin(zh);
    if (!nextPinyin || nextPinyin === lastGenerated.current) {
      return;
    }

    lastGenerated.current = nextPinyin;

    setValue(targetName, nextPinyin as TValues[FieldPath<TValues>], {
      shouldDirty: true,
      shouldValidate: false,
      shouldTouch: false,
    });
  }, [sourceValue, targetValue, setValue, targetName]);

  return null;
}
