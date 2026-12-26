import { getTexts } from "@/lib/i18n/server";
import { Notice } from "./form";

// Confirms an action that ended on another page. The text never comes from the address.
export async function SavedNotice({ saved }: { saved?: string | string[] }) {
  const messages = (await getTexts()).saved;
  const message =
    typeof saved === "string" && Object.hasOwn(messages, saved)
      ? messages[saved]
      : null;
  if (!message) return null;
  return (
    <div className="mb-4">
      <Notice tone="success">{message}</Notice>
    </div>
  );
}
