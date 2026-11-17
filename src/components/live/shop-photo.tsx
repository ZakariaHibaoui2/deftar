"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { cn } from "@/lib/utils";

const productPhotos: Record<string, string> = {
  "Bread": "bread", "Milk 1L": "milk", "Eggs ×6": "eggs", "Sugar 2kg": "sugar",
  "Olive oil 1L": "olive-oil", "Tea 200g": "tea", "Flour 5kg": "flour", "Rice 1kg": "rice",
  "Tomatoes 1kg": "tomatoes", "Butane gas": "gas", "Soap": "soap", "Water 1.5L": "water",
  "Coffee 250g": "coffee",
  "Yogurt ×4": "yogurt",
  "Butter 250g": "butter",
  "Cheese portions": "cheese",
  "Sardines can": "sardines",
  "Tomato paste": "tomato-paste",
  "Pasta 500g": "pasta",
  "Couscous 1kg": "couscous",
  "Lentils 1kg": "lentils",
  "Chickpeas 1kg": "chickpeas",
  "Fresh mint": "mint",
  "Olives 500g": "olives",
  "Dates 500g": "dates",
  "Biscuits": "biscuits",
  "Soda 1L": "soda",
  "Detergent 1kg": "detergent",
  "Bleach 1L": "bleach",
  "Toilet paper ×4": "toilet-paper",
  "Candles": "candles",
  "Phone top-up 20": "topup",
};

/** Product card photo. `src` = the owner's uploaded photo; otherwise the catalog photo, then the placeholder. */
export function ProductPhoto({ name, emoji, src }: { name: string; emoji?: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = src ?? (productPhotos[name] ? `/img/p-${productPhotos[name]}.webp` : PLACEHOLDER);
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
