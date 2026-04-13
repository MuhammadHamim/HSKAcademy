import type { ReactNode, Ref } from "react";
import { useImperativeHandle, useMemo } from "react";
import {
  useForm,
  FormProvider,
  type Control,
  type FieldValues,
  type DefaultValues,
  type FormState,
  type Resolver,
  type SubmitHandler,
  type UseFormReturn,
  type Mode,
} from "react-hook-form";
import type { Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";
import {
  resolveFormThemeClasses,
  type FormThemeClassOverrides,
} from "./constants";
import { FormThemeProvider } from "./FormThemeContext";

export type GenericFormRef<TValues extends FieldValues> = {
  getValues: () => TValues;
  reset: (values?: DefaultValues<TValues>) => void;
  setValue: (name: keyof TValues, value: TValues[keyof TValues]) => void;
  formState: FormState<TValues>;
  control: Control<TValues>;
  form: UseFormReturn<TValues>;
  submit: () => void;
};

export type GenericFormProps<TValues extends FieldValues> = {
  schema: ZodType<TValues, FieldValues>;
  initialValues: DefaultValues<TValues>;
  onSubmit: SubmitHandler<TValues>;
  children: ReactNode;
  className?: string;
  id?: string;
  themeClasses?: FormThemeClassOverrides;
  mode?: Mode;
  reValidateMode?: "onChange" | "onBlur" | "onSubmit";
  delayErrorMs?: number;
  ref?: Ref<GenericFormRef<TValues>>;
};

/**
 * Generic form wrapper with react-hook-form + Zod validation.
 * Exposes reset() and submit() via the forwarded ref.
 */
export const GenericForm = function <TValues extends FieldValues>({
  schema,
  initialValues,
  onSubmit,
  children,
  className,
  id,
  themeClasses,
  mode,
  reValidateMode,
  delayErrorMs,
  ref,
}: GenericFormProps<TValues>) {
  const methods = useForm<TValues>({
    resolver: zodResolver(schema) as unknown as Resolver<TValues>,
    defaultValues: initialValues,
    mode,
    reValidateMode,
    delayError: delayErrorMs,
  });

  const submitHandler = onSubmit as SubmitHandler<TValues>;
  const resolvedThemeClasses = useMemo(
    () => resolveFormThemeClasses(themeClasses),
    [themeClasses],
  );

  useImperativeHandle(ref, () => ({
    getValues: methods.getValues,
    reset: (values?: DefaultValues<TValues>) =>
      methods.reset(values ?? initialValues),
    setValue: (name: keyof TValues, value: TValues[keyof TValues]) =>
      methods.setValue(name as Path<TValues>, value),
    formState: methods.formState,
    control: methods.control,
    form: methods,
    submit: () => void methods.handleSubmit(submitHandler)(),
  }));

  return (
    <FormThemeProvider value={resolvedThemeClasses}>
      <FormProvider {...methods}>
        <form
          id={id}
          onSubmit={methods.handleSubmit(submitHandler)}
          className={className}
          noValidate
        >
          {children}
        </form>
      </FormProvider>
    </FormThemeProvider>
  );
};

export default GenericForm;
