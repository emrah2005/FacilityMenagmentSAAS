import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const controlClass =
  "h-10 w-full rounded-control border border-line bg-surface px-3 text-base sm:text-sm placeholder:text-muted aria-invalid:border-danger";

type FieldProps = { label: string; hint?: string; error?: string };

export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: ComponentProps<"input"> & FieldProps) {
  return (
    <FieldFrame label={label} hint={hint} error={error}>
      {(field) => (
        <input className={cn(controlClass, className)} {...props} {...field} />
      )}
    </FieldFrame>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  ...props
}: ComponentProps<"textarea"> & FieldProps) {
  return (
    <FieldFrame label={label} hint={hint} error={error}>
      {(field) => (
        <textarea
          rows={3}
          className={cn(controlClass, "h-auto py-2")}
          {...props}
          {...field}
        />
      )}
    </FieldFrame>
  );
}

export function SelectField({
  label,
  hint,
  error,
  options,
  ...props
}: ComponentProps<"select"> &
  FieldProps & { options: Record<string, string> | [string, string][] }) {
  return (
    <FieldFrame label={label} hint={hint} error={error}>
      {(field) => (
        <select className={controlClass} {...props} {...field}>
          {(Array.isArray(options) ? options : Object.entries(options)).map(
            ([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ),
          )}
        </select>
      )}
    </FieldFrame>
  );
}

// Several choices with one name, read by react-hook-form as a list.
export function ChecksField({
  label,
  hint,
  error,
  options,
  ...props
}: ComponentProps<"input"> & FieldProps & { options: [string, string][] }) {
  const id = useId();
  const message = error ?? hint;
  return (
    <fieldset aria-describedby={message ? `${id}-message` : undefined}>
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map(([value, text]) => (
          <label key={value} className="flex min-h-10 items-center gap-3">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              {...props}
              value={value}
            />
            <span className="min-w-0 break-words">{text}</span>
          </label>
        ))}
      </div>
      {message && (
        <p
          id={`${id}-message`}
          className={cn("mt-1.5", error ? "text-danger" : "text-muted")}
        >
          {message}
        </p>
      )}
    </fieldset>
  );
}

function FieldFrame({
  label,
  hint,
  error,
  children,
}: FieldProps & {
  children: (field: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const message = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": message ? `${id}-message` : undefined,
      })}
      {message && (
        <p
          id={`${id}-message`}
          className={cn("mt-1.5", error ? "text-danger" : "text-muted")}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "danger" | "success" | "warning";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-control px-3 py-2.5", {
        "bg-danger-soft text-danger": tone === "danger",
        "bg-success-soft text-success": tone === "success",
        "bg-warning-soft text-warning": tone === "warning",
      })}
    >
      {children}
    </div>
  );
}
