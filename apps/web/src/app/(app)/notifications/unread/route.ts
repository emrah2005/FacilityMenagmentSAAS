import { countUnread } from "@/lib/notifications/queries";

// The bell asks for this number while the app is open.
export async function GET() {
  return Response.json(
    { count: await countUnread() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
