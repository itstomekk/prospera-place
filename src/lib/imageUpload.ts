/**
 * imageUpload.ts — Upload clipboard images.
 *
 * Handles pasting images from the clipboard, downscaling them in the browser
 * (the server caps uploads at 1.5 MB), uploading to /api/upload and returning
 * the public URL.
 */

import { api } from "@/lib/api";

const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_SIDE = 1600;

/** Extract image file from a paste event's clipboard data */
export function getImageFromClipboard(e: ClipboardEvent | React.ClipboardEvent): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (let i = 0; i < items.length; i++) {
    if (items[i].type.startsWith("image/")) {
      return items[i].getAsFile();
    }
  }
  return null;
}

/** Downscale to at most MAX_SIDE px and re-encode until the file fits under MAX_BYTES. */
async function shrink(file: File): Promise<Blob> {
  // Small GIFs keep their animation; everything else is re-encoded.
  if (file.type === "image/gif" && file.size <= MAX_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const quality = 0.85 - attempt * 0.1;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
    scale *= 0.75;
  }
  throw new Error("Image is too large even after downscaling");
}

/** Upload an image file, returns its public URL (or null on failure). */
export async function uploadImage(file: File, _userId: string): Promise<string | null> {
  try {
    const blob = await shrink(file);
    const ext = blob.type.split("/")[1] || "webp";
    const form = new FormData();
    form.append("file", new File([blob], `paste.${ext}`, { type: blob.type || "image/webp" }));
    const { url } = await api.post<{ url: string }>("/api/upload", form);
    return url;
  } catch (e) {
    console.error("Image upload failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
