"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState, useTransition } from "react";
import { isRedirect, type ActionResult } from "@/lib/action-result";
import { useTexts } from "@/lib/i18n/client";
import { Button } from "./button";
import { Notice, TextAreaField } from "./form";

// Asks before it runs the action, and shows why when the action is refused.
// With `note`, it also asks for a text that the action receives.
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel = label,
  danger = true,
  variant = "outline",
  note,
  action,
}: {
  label: string;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  variant?: "outline" | "primary";
  note?: { label: string; required: boolean };
  action: (note: string) => Promise<ActionResult>;
}) {
  const t = useTexts();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    if (note?.required && !text.trim()) {
      setError(t.errors.noteFirst);
      return;
    }
    startTransition(async () => {
      try {
        const result = (await action(text)) ?? {};
        setError(result.error);
        if (!result.error) setOpen(false);
      } catch (error) {
        if (isRedirect(error)) setOpen(false);
        else setError(t.offline);
      }
    });
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setError(undefined);
        setText("");
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant={variant}>{label}</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/40" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-card bg-surface p-6">
          <Dialog.Title className="text-base font-semibold">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-muted">
            {description}
          </Dialog.Description>
          {note && (
            <div className="mt-4">
              <TextAreaField
                label={note.required ? note.label : t.optional(note.label)}
                maxLength={2000}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </div>
          )}
          {error && (
            <div className="mt-4">
              <Notice tone="danger">{error}</Notice>
            </div>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <Dialog.Close asChild>
              <Button variant="outline">{t.cancel}</Button>
            </Dialog.Close>
            <Button
              variant={danger ? "danger" : "primary"}
              disabled={pending}
              onClick={confirm}
            >
              {pending ? t.wait : confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
