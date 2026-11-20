/** The 3 papers that prove a shop operates legally in Morocco. Shared by the sign-in screen and the server. */
export const DOC_KINDS = ["cin", "rc", "tp"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

export const DOC_MAX_BYTES = 8 * 1024 * 1024;
export const DOC_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf";

export const DOC_INFO: Record<DocKind, { title: string; sub: string }> = {
  cin: { title: "National ID card (CIN)", sub: "The owner's CIN, front side" },
  rc: { title: "Trade Register certificate (RC)", sub: "Registre de Commerce extract, or auto-entrepreneur card" },
  tp: { title: "Professional tax certificate", sub: "Taxe professionnelle (ex-patente), with your IF / ICE" },
};
