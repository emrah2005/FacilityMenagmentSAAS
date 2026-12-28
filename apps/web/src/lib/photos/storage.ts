import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { cleanJpeg, MAX_PHOTO_BYTES } from "./jpeg";

const bucket = "work-order-photos";
const fileName = (id: string) => `${id}.jpg`;

export const isPhotoId = (id: string) => z.uuid().safeParse(id).success;

// The browser already made the photo small, but anyone can send anything.
export async function readPhoto(form: FormData) {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size > MAX_PHOTO_BYTES) return null;
  return cleanJpeg(new Uint8Array(await file.arrayBuffer()));
}

// The storage accepts the file only if the database has just given out this id.
export function savePhoto(
  supabase: SupabaseClient,
  id: string,
  photo: Uint8Array<ArrayBuffer>,
) {
  return supabase.storage
    .from(bucket)
    .upload(fileName(id), photo, { contentType: "image/jpeg" });
}

export function deletePhoto(supabase: SupabaseClient, id: string) {
  return supabase.storage.from(bucket).remove([fileName(id)]);
}

// Sends the file through the app, so that each view is checked again and no link to the
// storage exists that could be passed on.
export async function photoResponse(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.storage.from(bucket).download(fileName(id));
  if (!data) return photoNotFound();
  return new Response(data, {
    headers: {
      // Never the type that the file claims to have.
      "Content-Type": "image/jpeg",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}

export const photoNotFound = () => new Response("Not found", { status: 404 });
