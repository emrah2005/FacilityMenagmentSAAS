import { unstable_rethrow } from "next/navigation";

// A server action that ends with redirect() rejects in the browser, although it worked.
export function isRedirect(error: unknown) {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}

export type ActionResult = {
  error?: string;
  success?: string;
  // Leaves the form filled in after saving, for editing an existing record.
  keepValues?: boolean;
  // Shown once, to be sent to somebody.
  link?: string;
};
