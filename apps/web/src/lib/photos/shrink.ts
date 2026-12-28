import { MAX_PHOTO_BYTES } from "./jpeg";

const steps = [
  { side: 1600, quality: 0.8 },
  { side: 1600, quality: 0.6 },
  { side: 1000, quality: 0.6 },
];

// Makes a photo small enough for a slow connection. Drawing it again also leaves out
// hidden details, such as the place where it was taken. Returns null for files that
// the browser cannot open as a picture.
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  try {
    for (const { side, quality } of steps) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      // JPEG has no transparency, which would otherwise turn black.
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const photo = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (photo && photo.size <= MAX_PHOTO_BYTES) return photo;
    }
    return null;
  } finally {
    picture.close();
  }
}
