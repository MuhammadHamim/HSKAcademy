import type { ReactNode } from "react";
import type {
  ArrayPath,
  FieldValues,
  UseFieldArrayReturn,
} from "react-hook-form";
import { useFieldArray, useFormContext } from "react-hook-form";

type FieldArrayProps<T extends FieldValues> = {
  children: (field: UseFieldArrayReturn<T, ArrayPath<T>>) => ReactNode;
  name: ArrayPath<T>;
};

export const FieldArray = <T extends FieldValues>({
  children,
  name,
}: FieldArrayProps<T>) => {
  const { control } = useFormContext<T>();
  const fieldArray = useFieldArray({ control, name });
  return children(fieldArray);
};

FieldArray.displayName = "FieldArray";
