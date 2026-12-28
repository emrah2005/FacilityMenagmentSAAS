"use client";

import { Copy, Mail } from "lucide-react";
import { useState } from "react";
import { useTexts } from "@/lib/i18n/client";
import { Button, buttonVariants } from "./button";
import { TextField } from "./form";

// A link that the person sends themselves, for example by Viber or email.
export function ShareLink({
  link,
  title,
  text,
  hint,
}: {
  link: string;
  title: string;
  text: string;
  hint: string;
}) {
  const t = useTexts().share;
  const [isCopied, setIsCopied] = useState<boolean>();
  const message = `${text}\n\n${link}`;

  return (
    <div className="grid gap-3 rounded-control border border-line p-4">
      <span role="status" className="sr-only">
        {isCopied && t.copied}
      </span>
      <TextField
        label={t.link}
        hint={isCopied === false ? t.copyFailed : hint}
        readOnly
        value={link}
        onFocus={(event) => event.target.select()}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={() =>
            // Refused without https or without permission. The field still has the link.
            Promise.resolve()
              .then(() => navigator.clipboard.writeText(message))
              .then(
                () => setIsCopied(true),
                () => setIsCopied(false),
              )
          }
        >
          <Copy aria-hidden />
          {isCopied ? t.copied : t.copy}
        </Button>
        <a
          href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`}
          className={buttonVariants({ variant: "outline" })}
        >
          <Mail aria-hidden />
          {t.email}
        </a>
      </div>
    </div>
  );
}
