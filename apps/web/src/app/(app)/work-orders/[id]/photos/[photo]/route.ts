import { requireWorkspace } from "@/lib/auth/session";
import { isPhotoId, photoNotFound, photoResponse } from "@/lib/photos/storage";

// The storage rules decide whether this person may see the photo.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/work-orders/[id]/photos/[photo]">,
) {
  const { photo } = await params;
  const { supabase } = await requireWorkspace();
  return isPhotoId(photo) ? photoResponse(supabase, photo) : photoNotFound();
}
