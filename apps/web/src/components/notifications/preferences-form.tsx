"use client";

import { ActionForm } from "@/components/ui/action-form";
import { useTexts } from "@/lib/i18n/client";
import { savePreferences } from "@/lib/notifications/actions";
import { preferencesSchema, topics } from "@/lib/notifications/schemas";

// Only channels that work are offered.
export function PreferencesForm({
  channels,
  inApp,
  email,
  push,
}: {
  channels: string[];
  inApp: string[];
  email: string[];
  push: string[];
}) {
  const t = useTexts().notifications;
  const options = topics.map((topic): [string, string] => [
    topic,
    t.topics[topic],
  ]);
  const checks = { type: "checks", options, wide: true } as const;
  return (
    <ActionForm
      schema={preferencesSchema}
      action={savePreferences}
      submitLabel={t.save}
      columns
      fields={[
        { name: "inApp", label: t.inApp, value: inApp, ...checks },
        ...(channels.includes("email")
          ? [
              {
                name: "email",
                label: t.email,
                value: email,
                ...checks,
              } as const,
            ]
          : []),
        ...(channels.includes("push")
          ? [{ name: "push", label: t.push, value: push, ...checks } as const]
          : []),
      ]}
    />
  );
}
