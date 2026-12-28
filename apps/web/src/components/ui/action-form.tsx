"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, type Path, type Resolver } from "react-hook-form";
import type { z } from "zod";
import { isRedirect, type ActionResult } from "@/lib/action-result";
import { useTexts } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import {
  ChecksField,
  Notice,
  SelectField,
  TextAreaField,
  TextField,
} from "./form";

type Field<Name extends string> = {
  name: Name;
  label: string;
  hint?: string;
  value?: string | string[];
  wide?: boolean;
} & (
  | {
      type?: "text" | "email" | "password" | "number" | "date" | "tel";
      autoComplete?: string;
      placeholder?: string;
    }
  | { type: "textarea" }
  | { type: "select"; options: Record<string, string> | [string, string][] }
  // Any number of choices. The value is a list.
  | { type: "checks"; options: [string, string][] }
);

// Checks its input in the browser, then sends the typed text to a server action,
// which checks it again with the same schema.
export function ActionForm<Values extends Record<string, string | string[]>>({
  schema,
  fields,
  submitLabel,
  action,
  columns = false,
  waitLabel,
  offlineLabel,
}: {
  schema: z.ZodType<unknown, Values>;
  fields: Field<Path<Values>>[];
  submitLabel: string;
  action: (values: unknown) => Promise<ActionResult>;
  columns?: boolean;
  waitLabel?: string;
  offlineLabel?: string;
}) {
  const t = useTexts();
  const [result, setResult] = useState<ActionResult>({});
  const initial = JSON.stringify(
    Object.fromEntries(
      fields.map((field) => [
        field.name,
        field.value ?? (field.type === "checks" ? [] : ""),
      ]),
    ),
  );
  const { register, handleSubmit, formState, reset } = useForm<Values>({
    resolver: zodResolver(schema as z.ZodType<Values, Values>, undefined, {
      raw: true,
    }) as Resolver<Values>,
    defaultValues: JSON.parse(initial),
  });

  // Next.js keeps a page alive, hidden, after the visitor leaves it. Effects run
  // again when it returns, so the form starts with the stored values, not old text.
  useEffect(() => reset(JSON.parse(initial)), [reset, initial]);
  useEffect(() => () => setResult({}), []);

  const submit = handleSubmit(async (values) => {
    setResult({});
    try {
      const next = (await action(values)) ?? {};
      setResult(next);
      if (next.success) reset(next.keepValues ? values : undefined);
    } catch (error) {
      if (!isRedirect(error)) setResult({ error: offlineLabel ?? t.offline });
    }
  });

  // method="post" keeps passwords out of the address if the page is not ready yet.
  return (
    <form
      method="post"
      onSubmit={submit}
      noValidate
      className={cn("grid gap-4", columns && "sm:grid-cols-2")}
    >
      {(result.error || result.success) && (
        <div className="col-span-full">
          {result.error && <Notice tone="danger">{result.error}</Notice>}
          {result.success && <Notice tone="success">{result.success}</Notice>}
        </div>
      )}
      {fields.map((field) => {
        const shared = {
          label: field.label,
          hint: field.hint,
          error: formState.errors[field.name]?.message as string | undefined,
          ...register(field.name),
        };
        return (
          <div
            key={field.name}
            className={field.wide ? "col-span-full" : undefined}
          >
            {field.type === "select" ? (
              <SelectField options={field.options} {...shared} />
            ) : field.type === "checks" ? (
              <ChecksField options={field.options} {...shared} />
            ) : field.type === "textarea" ? (
              <TextAreaField {...shared} />
            ) : (
              <TextField
                type={field.type}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                {...shared}
              />
            )}
          </div>
        );
      })}
      <div className="col-span-full">
        <Button
          type="submit"
          className={columns ? undefined : "w-full"}
          disabled={formState.isSubmitting}
        >
          {formState.isSubmitting ? (waitLabel ?? t.wait) : submitLabel}
        </Button>
      </div>
    </form>
  );
}
