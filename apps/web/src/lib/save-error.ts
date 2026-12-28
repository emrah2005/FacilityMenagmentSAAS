import "server-only";
import type { ActionResult } from "./action-result";
import type { StaffTexts } from "./i18n/staff";

// Turns the database's refusal into a text for the person. Anything unexpected goes to the log.
export function explain(
  t: StaffTexts,
  error: { code: string },
  messages: Record<string, string>,
): ActionResult {
  if (Object.hasOwn(messages, error.code)) {
    return { error: messages[error.code] };
  }
  console.error("Saving failed", error.code);
  return { error: t.errors.failed };
}
