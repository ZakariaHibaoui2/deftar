"use client";
/**
 * Store items.
 * - OwnerItems: the owner adds, edits, publishes / unpublishes and deletes their own items (server checks the owner).
 * - ShopShelf: what customers of the store see: published items first, next to the everyday catalog, same card.
 * Photos are uploaded once and stored as optimized WebP by the server (/api/items/:id/image).
 */
import { AnimatePresence, motion } from "motion/react";
import { Camera, EyeOff, ImagePlus, LoaderCircle, Pencil, Plus, Send, Store, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { parseAmount } from "@/lib/digits";
import { newId, useLive } from "@/lib/live/client";
import { CATALOG, publishedItems, type LiveState, type StoreItem } from "@/lib/live/model";
import { fmtNum } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Field, inputCls, PrimaryButton, Rise, ScreenHead, Sheet, useToast } from "./kit";
import { ProductPhoto } from "./shop-photo";
import { fx } from "./fx2";

const inStock = (i: StoreItem) => i.stock === null || i.stock > 0;

/** One product card, same design as the catalog picker. */
export function ItemCard({ name, price, image, emoji, badge, dim, children, onClick, label }: {
  name: string; price: number; image?: string; emoji?: string; badge?: React.ReactNode; dim?: boolean; children?: React.ReactNode; onClick?: () => void; label?: string;
}) {
  const tr = useT();
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} aria-label={label} className={cn("group relative flex flex-col items-stretch rounded-[20px] border border-white/[0.08] bg-white/[0.04] p-1.5 pb-2 text-center transition-[transform,background-color] duration-150 ease-out", onClick && "hover:bg-white/[0.07] active:scale-[0.96]", dim && "opacity-55")}>
      <ProductPhoto name={name} emoji={emoji} src={image} />
      <span className="mt-1 line-clamp-1 px-1 text-[12px] font-semibold">{tr(name)}</span>
      <span className="tnum text-[11px] text-ink-soft">{fmtNum(price)}</span>
      {badge && <span className="absolute start-2.5 top-2.5">{badge}</span>}
      {children}
    </Tag>
  );
}

const Chip = ({ tone, children }: { tone: "mint" | "saffron" | "ink" | "stamp"; children: React.ReactNode }) => (
  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] backdrop-blur", {
    mint: "bg-[#0a3d33]/85 text-mint", saffron: "bg-[#3a2a08]/85 text-saffron", ink: "bg-black/55 text-white/85", stamp: "bg-[#3d0f0a]/85 text-[#ff9b93]",
  }[tone])}>{children}</span>
);

/* ------------------------------------------------------------------ */
/* Owner                                                               */
/* ------------------------------------------------------------------ */
export function OwnerItems({ s }: { s: LiveState }) {
  const tr = useT();
  const [editing, setEditing] = useState<StoreItem | "new" | null>(null);
  const items = s.items ?? [];
  const live = items.filter((i) => i.status === "published").length;
  return (
    <div className="mx-auto max-w-4xl">
      <ScreenHead title={tr("My items")} kicker={tr("{n} published · {d} drafts. Published items appear right away for every customer of {shop}.", { n: live, d: items.length - live, shop: s.merchant.name })} />
      <Rise i={0}>
        <PrimaryButton className="mt-5 sm:w-auto sm:px-6" onClick={() => setEditing("new")}><Plus className="size-4" />{tr("Add item")}</PrimaryButton>
      </Rise>
      <Rise i={1}>
        {items.length === 0 ? (
          <div className="glass mt-5 flex flex-col items-center gap-2 rounded-[24px] p-8 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-saffron-soft text-saffron"><Store className="size-7" /></span>
            <p className="text-[15px] font-semibold">{tr("No items yet")}</p>
            <p className="max-w-sm text-[13px] text-ink-soft">{tr("Add what you sell with a photo and a price. Your customers will see it next to the everyday items.")}</p>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((i) => (
              <li key={i.id}>
                <ItemCard name={i.name} price={i.price} image={i.image} onClick={() => setEditing(i)} label={tr("Edit {v0}", { v0: i.name })}
                  dim={i.status === "draft"}
                  badge={i.status === "draft" ? <Chip tone="ink">{tr("Draft")}</Chip> : !inStock(i) ? <Chip tone="stamp">{tr("Out of stock")}</Chip> : <Chip tone="mint">{tr("Published")}</Chip>}>
                  <span className="mt-0.5 text-[10.5px] text-ink-soft">{i.stock === null ? tr("Always available") : tr("{n} in stock", { n: i.stock })}</span>
                  <Pencil className="absolute end-2.5 top-2.5 size-3.5 text-white/70" aria-hidden />
                </ItemCard>
              </li>
            ))}
          </ul>
        )}
      </Rise>
      <ItemSheet item={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ItemSheet({ item, onClose }: { item: StoreItem | "new" | null; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const isNew = item === "new";
  const [id, setId] = useState("");
  const [f, setF] = useState({ name: "", price: "", description: "", stock: "", tracked: false });
  const [image, setImage] = useState<string | undefined>();
  const [preview, setPreview] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!item) return;
    const it = item === "new" ? null : item;
    // form state is reset from the item being edited each time the sheet opens
    /* eslint-disable react-hooks/set-state-in-effect */
    setId(it?.id ?? newId("i"));
    setF({ name: it?.name ?? "", price: it ? String(it.price) : "", description: it?.description ?? "", stock: it?.stock != null ? String(it.stock) : "", tracked: it ? it.stock !== null : false });
    setImage(it?.image); setPreview(undefined); setConfirmDelete(false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [item]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    try {
      const r = await fetch(`/api/items/${id}/image`, { method: "POST", body, credentials: "same-origin" });
      const j = await r.json();
      if (!r.ok || !j.ok) { toast(tr(j.error ?? "Upload failed"), "err"); setPreview(undefined); }
      else setImage(j.url);
    } catch { toast(tr("Can't reach the server"), "err"); setPreview(undefined); }
    setUploading(false);
  };

  const save = async (status: StoreItem["status"]) => {
    setBusy(true);
    const r = await live.send({ type: "saveItem", id, name: f.name, price: parseAmount(f.price), description: f.description, image, stock: f.tracked ? Math.max(0, Math.round(parseAmount(f.stock || "0"))) : null, status });
    setBusy(false);
    if (!r.ok) { toast(tr(r.error ?? "Error"), "err"); fx.react("sad"); return; }
    toast(status === "published" ? tr("{v0} is live for your customers", { v0: f.name }) : tr("{v0} saved as a draft", { v0: f.name }), "ok");
    if (status === "published") { fx.burst("success"); fx.react("happy"); }
    onClose();
  };
  const remove = async () => {
    setBusy(true);
    const r = await live.send({ type: "deleteItem", id });
    setBusy(false);
    if (!r.ok) { toast(tr(r.error ?? "Error"), "err"); return; }
    toast(tr("Item deleted"), "info");
    onClose();
  };

  const existing = item && item !== "new" ? item : null;
  const valid = f.name.trim().length >= 2 && parseAmount(f.price) > 0 && !uploading;
  return (
    <Sheet open={!!item} onClose={onClose} title={isNew ? tr("Add item") : tr("Edit item")}>
      <div className="space-y-3">
        <div className="grid grid-cols-[120px_1fr] items-start gap-3 sm:grid-cols-[160px_1fr]">
          <button type="button" onClick={() => fileRef.current?.click()} className="press relative overflow-hidden rounded-[18px] border border-dashed border-white/20 bg-white/[0.03] p-1" aria-label={tr("Choose a photo")}>
            <ProductPhoto name={f.name || "item"} src={preview ?? image} />
            <span className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-b-xl bg-black/55 py-1 text-[11px] font-semibold text-white">
              {uploading ? <LoaderCircle className="size-3.5 animate-spin" /> : image ? <Camera className="size-3.5" /> : <ImagePlus className="size-3.5" />}{uploading ? tr("Uploading…") : image ? tr("Change photo") : tr("Add photo")}
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <div className="space-y-3">
            <Field label={tr("Name")}><input className={inputCls} value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={tr("e.g. Argan oil 250ml")} /></Field>
            <Field label={tr("Price (DH)")}><input className={inputCls} inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="0.00" /></Field>
          </div>
        </div>
        <Field label={tr("Description")} hint={tr("{n}/200", { n: f.description.length })}>
          <textarea className={cn(inputCls, "min-h-[84px] resize-y")} maxLength={200} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder={tr("What makes it worth buying (optional)")} />
        </Field>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <label className="flex items-center justify-between gap-3 text-[14px] font-medium">
            <span>{tr("Track stock")}</span>
            <input type="checkbox" checked={f.tracked} onChange={(e) => setF({ ...f, tracked: e.target.checked })} className="size-5 accent-[#5cf0c8]" />
          </label>
          <AnimatePresence initial={false}>
            {f.tracked ? (
              <motion.div key="n" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <input className={cn(inputCls, "mt-2")} inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value.replace(/[^\d٠-٩]/g, "") })} placeholder={tr("Units in stock")} aria-label={tr("Units in stock")} />
              </motion.div>
            ) : <p className="mt-1 text-[12px] text-ink-soft">{tr("Always available")}</p>}
          </AnimatePresence>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button onClick={() => save("draft")} disabled={!valid || busy} className="press flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] py-3.5 text-[14px] font-semibold disabled:opacity-40">
            {existing?.status === "published" ? <EyeOff className="size-4" /> : <Upload className="size-4" />}{existing?.status === "published" ? tr("Unpublish") : tr("Save draft")}
          </button>
          <PrimaryButton onClick={() => save("published")} disabled={!valid || busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4 rtl:-scale-x-100" />}{existing?.status === "published" ? tr("Save") : tr("Publish")}</PrimaryButton>
        </div>
        {existing && (!confirmDelete ? (
          <button onClick={() => setConfirmDelete(true)} className="press flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[13px] font-semibold text-stamp-deep"><Trash2 className="size-4" />{tr("Delete item")}</button>
        ) : (
          <div role="alertdialog" aria-label={tr("Delete item")} className="rounded-2xl border border-stamp/40 bg-stamp-soft p-3 text-[13px]">
            <p className="font-semibold text-stamp-deep">{tr("Delete {v0} for good?", { v0: existing.name })}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={remove} disabled={busy} className="rounded-xl bg-stamp px-3 py-2 font-semibold text-white">{tr("Delete")}</button>
              <button onClick={() => setConfirmDelete(false)} className="rounded-xl border border-white/15 px-3 py-2 font-semibold">{tr("Cancel")}</button>
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Customers                                                           */
/* ------------------------------------------------------------------ */
export function ShopShelf({ s }: { s: LiveState }) {
  const tr = useT();
  const [all, setAll] = useState(false);
  const mine = publishedItems(s);
  const shelf = useMemo(() => [
    ...mine.map((i) => ({ key: i.id, name: i.name, price: i.price, image: i.image, emoji: undefined as string | undefined, isNew: true, out: !inStock(i), description: i.description })),
    ...CATALOG.map((c) => ({ key: c.name, name: c.name, price: c.price, image: undefined, emoji: c.emoji, isNew: false, out: false, description: "" })),
  ], [mine]);
  const shown = all ? shelf : shelf.slice(0, Math.max(6, mine.length));
  return (
    <section className="mt-6" aria-labelledby="shelf-h">
      <div className="flex items-end justify-between gap-3">
        <h2 id="shelf-h" className="text-[18px] font-semibold tracking-[-0.02em]">{tr("At {shop}", { shop: s.merchant.name || tr("the shop") })}</h2>
        {shelf.length > shown.length || all ? <button onClick={() => setAll((v) => !v)} className="text-[13px] font-semibold text-majorelle-bright">{all ? tr("Show less") : tr("See all {n}", { n: shelf.length })}</button> : null}
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {shown.map((x) => (
          <li key={x.key}>
            <ItemCard name={x.name} price={x.price} image={x.image} emoji={x.emoji} dim={x.out}
              badge={x.out ? <Chip tone="stamp">{tr("Out of stock")}</Chip> : x.isNew ? <Chip tone="saffron">{tr("New")}</Chip> : undefined}>
              {x.description && <span className="mt-0.5 line-clamp-2 px-1 text-[10.5px] leading-tight text-ink-soft">{x.description}</span>}
            </ItemCard>
          </li>
        ))}
      </ul>
    </section>
  );
}
