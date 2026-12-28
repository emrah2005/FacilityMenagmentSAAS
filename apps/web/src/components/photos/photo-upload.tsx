"use client";

import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";
import { shrinkPhoto } from "@/lib/photos/shrink";

export type PhotoTexts = {
  add: string;
  hint: string;
  added: string;
  sending: (current: number, all: number) => string;
  unreadable: (name: string) => string;
  offline: string;
};

// Sends the chosen photos one after the other. What was sent stays when a later one fails.
export function PhotoUpload({
  texts,
  action,
}: {
  texts: PhotoTexts;
  action: (form: FormData) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string>();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();

  const send = async (files: File[]) => {
    setSent(false);
    setError(undefined);
    let saved = 0;
    let problem: string | undefined;
    for (const [index, file] of files.entries()) {
      setProgress(texts.sending(index + 1, files.length));
      const photo = await shrinkPhoto(file);
      if (!photo) {
        problem = texts.unreadable(file.name);
        continue;
      }
      const form = new FormData();
      form.set("photo", photo, "photo.jpg");
      try {
        const result = await action(form);
        if (result.error) {
          problem = result.error;
          break;
        }
        saved++;
      } catch {
        problem = texts.offline;
        break;
      }
    }
    setProgress(undefined);
    setError(problem);
    setSent(saved > 0 && !problem);
    if (saved > 0) router.refresh();
  };

  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        // Phones turn other kinds of photos into one of these.
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        aria-label={texts.add}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Lets the same photo be chosen again after an error.
          event.target.value = "";
          if (files.length > 0) void send(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={progress !== undefined}
        onClick={() => input.current?.click()}
      >
        <ImagePlus aria-hidden />
        {progress ?? texts.add}
      </Button>
      <p className="text-muted">{texts.hint}</p>
      {sent && <Notice tone="success">{texts.added}</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
