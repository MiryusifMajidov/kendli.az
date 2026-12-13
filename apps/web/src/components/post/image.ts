/** Longest side sent to the server; it makes its own 1600/960/400 WebP sizes from this. */
const MAX_SIDE = 2000;
/** Each photo goes in its own Server Action call, whose body limit is 1 MB including multipart overhead. */
const MAX_BYTES = 900_000;

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  } catch {
    // Some browsers (Safari with HEIC) decode in <img> but not in createImageBitmap.
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", quality));
}

/**
 * Re-encodes any photo the browser can open (HEIC on iPhone included) to a JPEG no larger than
 * 2000px and ~900 KB, because the server cannot decode HEIC and large uploads fail on weak networks.
 */
export async function prepareForUpload(file: File, index: number): Promise<File> {
  const img = await decode(file);
  try {
    if (!img.width || !img.height) throw new Error("empty");
    let side = MAX_SIDE;
    let quality = 0.85;
    const canvas = document.createElement("canvas");
    for (let attempt = 0; attempt < 8; attempt++) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, quality);
      if (blob.size <= MAX_BYTES) return new File([blob], `photo-${index + 1}.jpg`, { type: "image/jpeg" });
      if (quality > 0.66) quality -= 0.1;
      else side = Math.round(side * 0.8);
    }
    throw new Error("too_large");
  } finally {
    img.close();
  }
}
