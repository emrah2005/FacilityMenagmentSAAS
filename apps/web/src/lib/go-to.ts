import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

// Ends a server action that changed something. The browser keeps pages it loaded before,
// so without the first line a list could still show a record that was just deleted.
export function goTo(path: string): never {
  revalidatePath("/", "layout");
  redirect(path);
}
