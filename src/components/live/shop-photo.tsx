"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { cn } from "@/lib/utils";
import { PRODUCT_PHOTOS } from "@/lib/items/photos";



/** Product card photo. `src` = the owner's uploaded photo; otherwise the catalog photo, then the placeholder. */
export function ProductPhoto({ name, emoji, src }: { name: string; emoji?: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = src ?? (PRODUCT_PHOTOS[name] ? `/img/p-${PRODUCT_PHOTOS[name]}.webp` : PLACEHOLDER);
  return <span aria-hidden className="relative mb-1 block aspect-[1.25] w-full overflow-hidden rounded-xl bg-[#0b0d13]">
    {!failed ? <img src={photo} width={256} height={205} loading="lazy" alt="" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" /> : <span className="grid h-full place-items-center text-[32px]">{emoji ?? "🛍️"}</span>}
  </span>;
}

/** Default photo for an item without one (generated, same studio style as the catalog). */
export const PLACEHOLDER = "/img/p-placeholder.webp";

export function ShopPhoto({ name = "hero-hanout", className }: { name?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img src={`/img/${name}.webp`} width={1344} height={768} alt="" aria-hidden onError={() => setFailed(true)} className={cn("pointer-events-none absolute inset-0 h-full w-full object-cover", className)} />;
}
