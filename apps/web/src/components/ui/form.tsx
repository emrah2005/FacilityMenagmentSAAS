import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const controlClass =
  "h-10 w-full rounded-control border border-line bg-surface px-3 text-base sm:text-sm placeholder:text-muted aria-invalid:border-danger";

export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: ComponentProps<"input"> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  const message = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      <input
        id={id}
        className={cn(controlClass, className)}
        aria-invalid={Boolean(error)}
        aria-describedby={message ? `${id}-message` : undefined}
        {...props}
      />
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
