"use client";

// Mount Notebook3D in a sized hero; AuroraBg inside a relative isolated container;
// CoinBurst with a changing non-zero play value; ScreenTransition around tab content.
import dynamic from "next/dynamic";
export const Notebook3D = dynamic(() => import("./notebook-3d"), { ssr: false });
export const AuroraBg = dynamic(() => import("./aurora-bg"), { ssr: false });
export const CoinBurst = dynamic(() => import("./coin-burst"), { ssr: false });
export { ScreenTransition } from "./page-transition";
