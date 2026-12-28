// The largest file that the storage accepts.
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

// Returns the photo without its hidden details, such as where it was taken, or null
// when the bytes are not a JPEG photo.
export function cleanJpeg(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept = [bytes.subarray(0, 2)];
  let at = 2;
  // A JPEG is a list of parts: FF, the kind, two bytes for the length, the content.
  while (at + 4 <= bytes.length) {
    const kind = bytes[at + 1];
    const end = at + 2 + (bytes[at + 2] << 8) + bytes[at + 3];
    if (bytes[at] !== 0xff || end < at + 4 || end > bytes.length) return null;
    if (kind === 0xda) {
      // The picture itself follows this part, up to the end mark. Phones may add more
      // after it, such as a second picture with its own details.
      const last = endOfPicture(bytes, end);
      if (last === null) return null;
      kept.push(bytes.subarray(at, last));
      return new Uint8Array(Buffer.concat(kept));
    }
    // Application parts and comments hold the details. Kept are the basic header (E0),
    // and the colour part (EE), without which some photos show wrong colours.
    const isDetail =
      (kind >= 0xe1 && kind <= 0xef && kind !== 0xee) || kind === 0xfe;
    if (!isDetail) kept.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

function endOfPicture(bytes: Uint8Array, start: number) {
  for (let at = start; at + 1 < bytes.length; at++) {
    if (bytes[at] === 0xff && bytes[at + 1] === 0xd9) return at + 2;
  }
  return null;
}
