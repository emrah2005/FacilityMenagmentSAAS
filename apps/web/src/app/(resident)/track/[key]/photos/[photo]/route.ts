import { photoNotFound, photoResponse } from "@/lib/photos/storage";
import { findRequest } from "@/lib/requests/queries";
import { createVisitorClient } from "@/lib/supabase/server";

// Only photos that belong to the report with this key.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/track/[key]/photos/[photo]">,
) {
  const { key, photo } = await params;
  const request = await findRequest(key);
  const supabase = await createVisitorClient();
  if (!supabase || !request?.photos.some(({ id }) => id === photo)) {
    return photoNotFound();
  }
  return photoResponse(supabase, photo);
}
