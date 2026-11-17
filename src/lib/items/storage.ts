import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const dir = () => path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "uploads", "items");
export const validItemId = (id: string) => /^[\w-]{3,60}$/.test(id);
const file = (id: string) => path.join(dir(), `${id}.webp`);

/** Product photo, same frame as the catalog cards: 800×640 (5:4), centre-cropped, WebP q78, metadata stripped. */
export async function saveItemImage(id: string, input: Buffer): Promise<{ ok: true; bytes: number } | { ok: false; error: string }> {
  if (!validItemId(id)) return { ok: false, error: "Invalid item" };
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try { meta = await sharp(input).metadata(); } catch { return { ok: false, error: "This file isn't an image" }; }
  if (!meta.format || !["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"].includes(meta.format)) return { ok: false, error: "Use a JPG, PNG or WebP photo" };
  if ((meta.width ?? 0) < 120 || (meta.height ?? 0) < 120) return { ok: false, error: "The photo is too small (at least 120 px)" };
  const out = await sharp(input, { failOn: "error" }).rotate().resize(800, 640, { fit: "cover", position: "attention" }).webp({ quality: 78, effort: 5 }).toBuffer();
  await mkdir(dir(), { recursive: true });
  await writeFile(file(id), out);
  return { ok: true, bytes: out.length };
}

export async function readItemImage(id: string) {
  if (!validItemId(id)) return null;
  try { return await readFile(file(id)); } catch { return null; }
}

export async function deleteItemImage(id: string) {
  if (validItemId(id)) await rm(file(id), { force: true });
}
