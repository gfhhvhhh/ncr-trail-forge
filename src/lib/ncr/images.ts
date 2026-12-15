// Image processing in the browser: downscale uploads so PDFs stay sharp but small.
import { uid, type Photo } from "./types";

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }
}

function draw(img: HTMLImageElement, maxSide: number, background: string | null) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Could not process the image.");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return { c, w, h };
}

/** Turns an uploaded picture into a high-quality JPEG no larger than 1800px. */
export async function fileToPhoto(file: File): Promise<Photo> {
  const img = await loadImage(file);
  const { c, w, h } = draw(img, 1800, "#ffffff");
  return {
    id: uid(),
    dataUrl: c.toDataURL("image/jpeg", 0.88),
    width: w,
    height: h,
    caption: "",
    mode: "fit",
  };
}

/** Signature images keep transparency (PNG) and are kept small. */
export async function fileToSignature(file: File): Promise<string> {
  const img = await loadImage(file);
  return draw(img, 700, null).c.toDataURL("image/png");
}

export function dataUrlBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
