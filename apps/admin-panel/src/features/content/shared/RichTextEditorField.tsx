import { lazy, Suspense } from "react";
import { useController, useFormContext } from "react-hook-form";
import type { FieldValues, Path } from "react-hook-form";
import {
  FORM_DESCRIPTION_STYLES,
  FORM_LABEL_STYLES,
  FORM_MESSAGE_STYLES,
} from "@repo/forms";
import { cn } from "@repo/utils";

const RichTextEditor = lazy(async () => {
  const module = await import("@/components/shared/RichTextEditor");
  return { default: module.RichTextEditor };
});

type RichTextEditorFieldProps<TValues extends FieldValues> = {
  name: Path<TValues>;
  label: string;
  description?: string;
  placeholder?: string;
  className?: string;
};

export function RichTextEditorField<TValues extends FieldValues>({
  name,
  label,
  description,
  placeholder,
  className,
}: RichTextEditorFieldProps<TValues>) {
  const { control } = useFormContext<TValues>();

  const {
    field,
    fieldState: { error },
  } = useController({
    name,
    control,
  });

  return (
    <div className={cn("space-y-2", className)}>
      <label className={FORM_LABEL_STYLES}>{label}</label>
      <Suspense
        fallback={
          <div className="min-h-80 animate-pulse rounded-md border border-border/50 bg-muted/30" />
        }
      >
        <RichTextEditor
          value={typeof field.value === "string" ? field.value : ""}
          onChange={(html) => {
            field.onChange(html);
          }}
          placeholder={placeholder}
        />
      </Suspense>
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error?.message ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message}</p>
      ) : null}
    </div>
  );
}
