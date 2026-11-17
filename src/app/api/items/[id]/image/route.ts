import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fail, json, rateLimit, sameOrigin } from "@/lib/auth/http";
import { deleteItemImage, readItemImage, saveItemImage, validItemId } from "@/lib/items/storage";

const MAX = 8 * 1024 * 1024;

/** GET → the item's photo (public: customers of the store see it). Versioned URLs (?v=) are cached for a year. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const buf = await readItemImage(id);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}

/** POST multipart {file} (store owner only) → optimized WebP stored for this item; returns its URL. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const limited = rateLimit(req, "item-image", 20, 60_000);
  if (limited) return limited;
  const s = await getSession(req);
  if (!s?.shop) return fail("Only the store owner can manage items", 403);
  const { id } = await params;
  if (!validItemId(id)) return fail("Invalid item");
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 4096) return fail("The photo is too large (8 MB max)", 413);
  let f: FormDataEntryValue | null = null;
  try { f = (await req.formData()).get("file"); } catch { return fail("Send the photo as a file"); }
  if (!(f instanceof Blob) || !f.size) return fail("Choose a photo");
  if (f.size > MAX) return fail("The photo is too large (8 MB max)", 413);
  const r = await saveItemImage(id, Buffer.from(await f.arrayBuffer()));
  if (!r.ok) return fail(r.error);
  return json({ ok: true, url: `/api/items/${id}/image?v=${Date.now()}`, bytes: r.bytes });
}

/** DELETE (store owner only) → removes the photo. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const s = await getSession(req);
  if (!s?.shop) return fail("Only the store owner can manage items", 403);
  const { id } = await params;
  await deleteItemImage(id);
  return json({ ok: true });
}
