"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, type DefaultValues, type Path } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Notice, TextField } from "@/components/ui/form";
import type { ActionResult } from "@/lib/auth/actions";

type Field<Name extends string> = {
  name: Name;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  hint?: string;
};

// A short form that checks its input in the browser and saves through a server action.
export function ActionForm<Values extends Record<string, string>>({
  schema,
  fields,
  submitLabel,
  action,
}: {
  schema: z.ZodType<Values, Values>;
  fields: Field<Path<Values>>[];
  submitLabel: string;
  action: (values: Values) => Promise<ActionResult>;
}) {
  const [result, setResult] = useState<ActionResult>({});
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map((field) => [field.name, ""]),
    ) as DefaultValues<Values>,
  });

  const submit = handleSubmit(async (values) => {
    setResult({});
    try {
      setResult((await action(values)) ?? {});
    } catch {
      setResult({ error: "No connection. Check your internet and try again." });
    }
  });

  // method="post" keeps passwords out of the address if the page is not ready yet.
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {result.error && <Notice tone="danger">{result.error}</Notice>}
      {result.success && <Notice tone="success">{result.success}</Notice>}
      {fields.map(({ name, ...field }) => (
        <TextField
          key={name}
          {...field}
          {...register(name)}
          error={formState.errors[name]?.message as string | undefined}
        />
      ))}
      <Button
        type="submit"
        className="w-full"
        disabled={formState.isSubmitting}
      >
        {formState.isSubmitting ? "Please wait…" : submitLabel}
      </Button>
    </form>
  );
}
