import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { secret } from "@/lib/auth/session";
import { DOC_KINDS, DOC_MAX_BYTES, type DocKind } from "./kinds";

/**
 * Legal documents a shop owner may upload to get their store recognised (CIN, RC, taxe professionnelle).
 * They are identity papers, so: images are decoded and re-encoded (metadata stripped), PDFs are checked for
 * active content, and every file is encrypted at rest with AES-256-GCM under a key derived from the server secret.
 * Stored per owner account; erased with the account.
 */
const root = () => path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "uploads", "shop-docs");
const validUid = (uid: string) => /^[\w-]{3,80}$/.test(uid);
const dirOf = (uid: string) => path.join(root(), uid);
const indexOf = (uid: string) => path.join(dirOf(uid), "index.json");

export type DocMeta = { kind: DocKind; type: "image/jpeg" | "application/pdf"; size: number; at: number; status: "submitted" };
type Index = Partial<Record<DocKind, DocMeta>>;

async function key(): Promise<Buffer> {
  return createHmac("sha256", await secret()).update("deftar/shop-docs/v1").digest();
}

async function encrypt(plain: Buffer): Promise<Buffer> {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", await key(), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export async function decrypt(blob: Buffer): Promise<Buffer> {
  const d = createDecipheriv("aes-256-gcm", await key(), blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

/** A PDF must look like one and carry no scripts, launch actions or embedded files. */
function checkPdf(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") return "This file isn't a PDF";
  if (!buf.subarray(-1024).toString("latin1").includes("%%EOF")) return "This PDF looks damaged";
  const text = buf.toString("latin1");
  if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA)\b/.test(text)) return "This PDF contains active content. Export it again or send a photo";
  return null;
}

async function cleanImage(buf: Buffer): Promise<{ ok: true; out: Buffer } | { ok: false; error: string }> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try { meta = await sharp(buf).metadata(); } catch { return { ok: false, error: "Use a photo (JPG, PNG, WebP, HEIC) or a PDF" }; }
  if (!meta.format || !["jpeg", "png", "webp", "heif", "avif", "tiff"].includes(meta.format)) return { ok: false, error: "Use a photo (JPG, PNG, WebP, HEIC) or a PDF" };
  if ((meta.width ?? 0) < 300 || (meta.height ?? 0) < 300) return { ok: false, error: "The photo is too small to read (at least 300 px)" };
  // re-encoded from pixels: no EXIF/GPS, nothing of the original file survives
  const out = await sharp(buf, { failOn: "error" }).rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return { ok: true, out };
}

async function readIndex(uid: string): Promise<Index> {
  try { return JSON.parse(await readFile(indexOf(uid), "utf8")) as Index; } catch { return {}; }
}

export async function listShopDocs(uid: string): Promise<DocMeta[]> {
  if (!validUid(uid)) return [];
  const idx = await readIndex(uid);
  return DOC_KINDS.map((k) => idx[k]).filter((m): m is DocMeta => !!m);
}

export async function saveShopDoc(uid: string, kind: string, input: Buffer): Promise<{ ok: true; doc: DocMeta } | { ok: false; error: string }> {
  if (!validUid(uid)) return { ok: false, error: "Invalid account" };
  if (!(DOC_KINDS as readonly string[]).includes(kind)) return { ok: false, error: "Unknown document" };
  if (!input.length) return { ok: false, error: "Choose a file" };
  if (input.length > DOC_MAX_BYTES) return { ok: false, error: "The file is too large (8 MB max)" };

  let out: Buffer; let type: DocMeta["type"];
  if (input.subarray(0, 5).toString("latin1") === "%PDF-") {
    const bad = checkPdf(input);
    if (bad) return { ok: false, error: bad };
    out = input; type = "application/pdf";
  } else {
    const r = await cleanImage(input);
    if (!r.ok) return r;
    out = r.out; type = "image/jpeg";
  }

  await mkdir(dirOf(uid), { recursive: true, mode: 0o700 });
  await writeFile(path.join(dirOf(uid), `${kind}.bin`), await encrypt(out), { mode: 0o600 });
  const doc: DocMeta = { kind: kind as DocKind, type, size: out.length, at: Date.now(), status: "submitted" };
  const idx = await readIndex(uid);
  idx[kind as DocKind] = doc;
  await writeFile(indexOf(uid), JSON.stringify(idx), { mode: 0o600 });
  return { ok: true, doc };
}

/** Erases every document of this account (account deletion). */
export async function deleteShopDocs(uid: string) {
  if (validUid(uid)) await rm(dirOf(uid), { recursive: true, force: true });
}
