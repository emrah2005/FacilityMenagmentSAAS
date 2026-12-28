import { cleanJpeg, MAX_PHOTO_BYTES } from "@/lib/photos/jpeg";
import { MAX_DOCUMENT_BYTES } from "./schemas";

export type StoredFile = {
  type: "application/pdf" | "image/jpeg";
  bytes: Uint8Array<ArrayBuffer>;
};

// Decides by the content what a file is. Its name and type can claim anything.
export function readDocument(
  bytes: Uint8Array<ArrayBuffer>,
): StoredFile | null {
  if (bytes.length > MAX_DOCUMENT_BYTES) return null;
  if (new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-") {
    return { type: "application/pdf", bytes };
  }
  const photo = bytes.length <= MAX_PHOTO_BYTES && cleanJpeg(bytes);
  return photo ? { type: "image/jpeg", bytes: photo } : null;
}
