"use client";

import { useRef } from "react";
import { PhotoUpload } from "@/components/photos/photo-upload";
import { ActionForm } from "@/components/ui/action-form";
import { residentTexts, type Language } from "@/lib/i18n/resident";
import {
  addRequestPhoto,
  replyToRequest,
  submitRequest,
} from "@/lib/requests/actions";
import { replySchema, requestSchema } from "@/lib/requests/schemas";

const newKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export function RequestForm({
  token,
  language,
}: {
  token: string;
  language: Language;
}) {
  const t = residentTexts(language);
  // The same report keeps its key, so sending it again after a lost connection does
  // not create a second one. A different report gets a new key.
  const last = useRef({ content: "", key: "" });

  return (
    <ActionForm
      schema={requestSchema(t)}
      action={(values) => {
        const content = JSON.stringify(values);
        if (last.current.content !== content) {
          last.current = { content, key: newKey() };
        }
        return submitRequest(token, language, last.current.key, values);
      }}
      submitLabel={t.send}
      waitLabel={t.wait}
      offlineLabel={t.offline}
      fields={[
        {
          name: "description",
          label: t.problem,
          hint: t.problemHint,
          type: "textarea",
        },
        {
          name: "category",
          label: t.category,
          type: "select",
          options: t.categories,
          value: "other",
        },
        { name: "name", label: t.name, autoComplete: "name" },
        { name: "phone", label: t.phone, type: "tel", autoComplete: "tel" },
        {
          name: "email",
          label: t.email,
          type: "email",
          autoComplete: "email",
          hint: t.privacy,
        },
      ]}
    />
  );
}

export function ReplyForm({
  requestKey,
  language,
}: {
  requestKey: string;
  language: Language;
}) {
  const t = residentTexts(language);
  return (
    <ActionForm
      schema={replySchema(t)}
      action={replyToRequest.bind(null, requestKey, language)}
      submitLabel={t.send}
      waitLabel={t.wait}
      offlineLabel={t.offline}
      fields={[{ name: "body", label: t.reply, type: "textarea" }]}
    />
  );
}

export function AddPhotos({
  requestKey,
  language,
}: {
  requestKey: string;
  language: Language;
}) {
  const t = residentTexts(language);
  return (
    <PhotoUpload
      texts={{ ...t.photos, offline: t.offline }}
      action={addRequestPhoto.bind(null, requestKey, language)}
    />
  );
}
