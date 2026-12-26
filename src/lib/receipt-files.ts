import { ask } from "./storage";

/** Getting receipts ready and sending them. Photos are made small before they leave the phone. */
export const RECEIPT_TYPES = "image/jpeg,image/png,image/heic,image/heif,application/pdf,.jpg,.jpeg,.png,.heic,.heif,.pdf";
const MOST_BYTES = 10 * 1024 * 1024;
/** Photos may start out larger, because they are made smaller first. */
const MOST_PHOTO_BYTES = 40 * 1024 * 1024;
const WANTED_BYTES = 300_000;
/** Enough dots to read small print on a full page. Counted by area, so a long narrow receipt keeps its width. */
const MOST_DOTS = 3_400_000;

export class NotUsable extends Error {}

type Kind = "image/jpeg" | "image/png" | "image/heic" | "application/pdf";

/** What a file really is, from its first bytes. Its name can say anything. */
export function kindOf(start: Uint8Array): Kind | null {
  const text = String.fromCharCode(...start.subarray(0, 16));
  if (start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff) return "image/jpeg";
  if (text.startsWith("\u0089PNG\r\n")) return "image/png";
  if (text.startsWith("%PDF-")) return "application/pdf";
  if (text.slice(4, 8) === "ftyp" && /^(hei[cxms]|hev[cxms]|mif1|msf1)/.test(text.slice(8, 12))) return "image/heic";
  return null;
}

/** Sizes and qualities to try, best first, until the photo is small enough. */
export function attempts(width: number, height: number): { width: number; height: number; quality: number }[] {
  const full = Math.min(1, Math.sqrt(MOST_DOTS / (width * height)));
  return [[1, 0.8], [1, 0.7], [1, 0.6], [0.88, 0.6], [0.88, 0.5], [0.76, 0.5], [0.66, 0.45]].map(([size, quality]) => ({
    width: Math.max(1, Math.round(width * full * size)), height: Math.max(1, Math.round(height * full * size)), quality,
  }));
}

export async function openPhoto(file: Blob, kind: Kind): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    if (kind !== "image/heic") throw error;
    // Only Safari reads iPhone photos by itself. Everywhere else this reader is loaded, just for them.
    const { heicTo } = await import("heic-to/csp");
    return createImageBitmap(await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 }));
  }
}

export async function shrink(photo: ImageBitmap): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const paint = canvas.getContext("2d")!;
  let small: Blob | null = null;
  for (const { width, height, quality } of attempts(photo.width, photo.height)) {
    if (canvas.width !== width || canvas.height !== height) {
      [canvas.width, canvas.height] = [width, height];
      // Clear parts of a picture would turn black in a JPG.
      paint.fillStyle = "#fff";
      paint.fillRect(0, 0, width, height);
      paint.imageSmoothingQuality = "high";
      paint.drawImage(photo, 0, 0, width, height);
    }
    small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (small && small.size <= WANTED_BYTES) break;
  }
  photo.close();
  // Phones give each page little memory for pictures. This hands it back at once.
  canvas.width = canvas.height = 0;
  if (!small) throw new NotUsable("This photo could not be read. Try taking it again.");
  return small;
}

export interface ReadyFile {
  blob: Blob;
  type: Kind;
  name: string;
}

/** Checks a file and makes photos small. PDFs stay exactly as they are. */
export async function getReady(file: File): Promise<ReadyFile> {
  const kind = kindOf(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!kind) throw new NotUsable(`${file.name} is not a JPG, PNG, HEIC or PDF file.`);
  if (file.size > (kind === "application/pdf" ? MOST_BYTES : MOST_PHOTO_BYTES)) throw new NotUsable(`${file.name} is too large. The most is 10 MB.`);
  if (kind === "application/pdf" || (kind !== "image/heic" && file.size <= WANTED_BYTES)) return { blob: file.slice(0, file.size, kind), type: kind, name: file.name };
  try {
    return { blob: await shrink(await openPhoto(file, kind)), type: "image/jpeg", name: `${file.name.replace(/\.[^.]*$/, "")}.jpg` };
  } catch {
    // Better to keep the photo as it is than to lose it.
    if (file.size <= MOST_BYTES) return { blob: file.slice(0, file.size, kind), type: kind, name: file.name };
    throw new NotUsable(`${file.name} could not be read. Try taking the photo again.`);
  }
}

/** Sends one file straight to storage, then puts it on its bill. Safe to try again with the same id. */
export async function sendReceipt(id: string, house: string, bill: string, { blob, type, name }: ReadyFile): Promise<void> {
  const receipt = { id, house, bill, type, name };
  const { url } = await ask<{ url: string | null }>("/api/receipts", "POST", receipt);
  if (url) {
    const sent = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": type } });
    // 409: it got there on an earlier try.
    if (!sent.ok && sent.status !== 409 && !/exists|duplicate/i.test(await sent.text())) throw new Error("The file did not arrive.");
  }
  await ask("/api/receipts", "PUT", receipt);
}

export const receiptAddress = (id: string, download = false) => `/api/receipts/${id}${download ? "?download" : ""}`;
