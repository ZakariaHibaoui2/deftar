import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(145deg, #5b4ff0 0%, #3a2fc2 100%)" }}>
        <svg width="108" height="108" viewBox="0 0 32 32"><rect x="5" y="3.5" width="22" height="25" rx="5" fill="none" stroke="#f6f1e6" stroke-width="1.8"/><path d="M10 3.5v25M14 11h8M14 15.5h8" stroke="#f6f1e6" stroke-width="1.8" stroke-linecap="round"/><path d="M14 21l2.4 2.4L22 18" stroke="#f0b44a" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
    ),
    size,
  );
}
