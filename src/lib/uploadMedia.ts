// Client helper: upload a file straight to Supabase Storage via a signed URL.
export type UploadResult = { url: string } | { error: string };

const HEIC_NAME = /\.(heic|heif)$/i;

/** iPhone photos. Chrome reports an empty type for these, so check the name too. */
export function isHeic(file: File): boolean {
  return /^image\/hei[cf]/i.test(file.type) || HEIC_NAME.test(file.name);
}

/**
 * Converts a HEIC photo to JPEG in the browser, using the browser's own decoder.
 * Safari can read HEIC; Chrome and Firefox can't, so there this returns null.
 * (iPhones already send JPEG when uploading from the phone's own browser.)
 */
async function heicToJpeg(file: File): Promise<File | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.9));
  return blob ? new File([blob], file.name.replace(HEIC_NAME, ".jpg"), { type: "image/jpeg" }) : null;
}

export async function uploadMedia(
  input: File,
  folder: "items" | "lookbook" | "site" = "items",
): Promise<UploadResult> {
  let file = input;
  if (isHeic(file)) {
    const jpeg = await heicToJpeg(file);
    if (!jpeg) {
      return {
        error:
          "This browser can't read iPhone (HEIC) photos. Upload it from Safari or from your phone, or save it as a JPEG first (on a Mac: open it in Preview, then File → Export → JPEG).",
      };
    }
    file = jpeg;
  }

  const r = await fetch("/api/admin/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType: file.type, size: file.size, folder }),
  }).catch(() => null);
  const d = await r?.json().catch(() => ({}));
  if (!r?.ok) return { error: d?.error || "Upload failed" };

  if (d.local) {
    // Local dev without Supabase: the API saves the file itself.
    const form = new FormData();
    form.append("file", file);
    const l = await fetch("/api/admin/upload", { method: "POST", body: form }).catch(() => null);
    const ld = await l?.json().catch(() => ({}));
    return l?.ok && ld.url ? { url: ld.url } : { error: ld?.error || "Upload failed" };
  }

  const put = await fetch(d.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type, "x-upsert": "false" },
    body: file,
  }).catch(() => null);
  if (!put?.ok) {
    const msg = await put?.text().catch(() => "");
    return { error: `Upload failed${msg ? `: ${msg.slice(0, 120)}` : ""}` };
  }
  return { url: d.url };
}
