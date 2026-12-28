"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Notice, SelectField, TextField } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";
import { addDocument } from "@/lib/documents/actions";
import {
  documentSchema,
  kindsFor,
  MAX_DOCUMENT_BYTES,
  type DocumentOwner,
} from "@/lib/documents/schemas";
import { useTexts } from "@/lib/i18n/client";
import { shrinkPhoto } from "@/lib/photos/shrink";

type Errors = Partial<Record<"file" | "title" | "expiresOn", string>>;

export function DocumentUpload({ owner }: { owner: DocumentOwner }) {
  const t = useTexts();
  const d = t.documents;
  const [errors, setErrors] = useState<Errors>({});
  const [result, setResult] = useState<ActionResult>({});
  const [isSending, setIsSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    const values = documentSchema(t).safeParse(Object.fromEntries(data));
    const found: Errors = {};
    for (const { path, message } of values.error?.issues ?? []) {
      found[path[0] as keyof Errors] ??= message;
    }
    const isChosen = file instanceof File && file.size > 0;
    if (!isChosen) found.file = d.errors.chooseFile;
    setErrors(found);
    setResult({});
    if (!isChosen || Object.keys(found).length > 0) return;
    setIsSending(true);
    try {
      const small = file.type.startsWith("image/")
        ? await shrinkPhoto(file)
        : file;
      if (!small || small.size > MAX_DOCUMENT_BYTES) {
        setErrors({ file: d.errors.file });
        return;
      }
      data.set("file", small, "file");
      const next = (await addDocument(owner, data)) ?? {};
      setResult(next);
      if (next.success) form.current?.reset();
    } catch {
      setResult({ error: t.offline });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form
      ref={form}
      method="post"
      onSubmit={submit}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      {(result.error || result.success) && (
        <div className="col-span-full">
          {result.error && <Notice tone="danger">{result.error}</Notice>}
          {result.success && <Notice tone="success">{result.success}</Notice>}
        </div>
      )}
      <div className="col-span-full">
        <TextField
          type="file"
          name="file"
          label={d.file}
          hint={d.fileHint}
          error={errors.file}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="h-auto py-2"
        />
      </div>
      <div className="col-span-full">
        <TextField name="title" label={d.name} error={errors.title} />
      </div>
      <SelectField
        name="kind"
        label={d.kind}
        options={kindsFor(owner.type).map((kind): [string, string] => [
          kind,
          d.kinds[kind],
        ])}
      />
      <TextField
        type="date"
        name="expiresOn"
        label={t.optional(d.expires)}
        error={errors.expiresOn}
      />
      <div className="col-span-full">
        <Button type="submit" variant="outline" disabled={isSending}>
          {isSending ? t.wait : d.add}
        </Button>
      </div>
    </form>
  );
}
