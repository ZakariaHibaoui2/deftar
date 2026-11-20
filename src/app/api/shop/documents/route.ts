import { getSession } from "@/lib/auth/session";
import { fail, json, rateLimit, sameOrigin } from "@/lib/auth/http";
import { DOC_MAX_BYTES } from "@/lib/shop-docs/kinds";
import { listShopDocs, saveShopDoc } from "@/lib/shop-docs/storage";

/** GET (shop owner) → which legal documents this store has submitted (never the files themselves). */
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s?.shop || !s.uid) return fail("Only the store owner can see this", 403);
  return json({ ok: true, docs: await listShopDocs(s.uid) });
}

/** POST multipart {kind: cin|rc|tp, file} (shop owner) → cleaned, encrypted and stored for review. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const limited = rateLimit(req, "shop-docs", 12, 60_000);
  if (limited) return limited;
  const s = await getSession(req);
  if (!s?.shop || !s.uid) return fail("Only the store owner can upload documents", 403);
  if (Number(req.headers.get("content-length") ?? 0) > DOC_MAX_BYTES + 4096) return fail("The file is too large (8 MB max)", 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return fail("Send the document as a file"); }
  const kind = form.get("kind");
  const f = form.get("file");
  if (typeof kind !== "string") return fail("Unknown document");
  if (!(f instanceof Blob) || !f.size) return fail("Choose a file");
  if (f.size > DOC_MAX_BYTES) return fail("The file is too large (8 MB max)", 413);
  const r = await saveShopDoc(s.uid, kind, Buffer.from(await f.arrayBuffer()));
  if (!r.ok) return fail(r.error);
  return json({ ok: true, doc: r.doc });
}
