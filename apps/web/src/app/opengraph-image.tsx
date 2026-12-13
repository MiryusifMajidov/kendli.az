import { ImageResponse } from "next/og";
import { marketing } from "@/i18n/marketing";

export const alt = marketing.az.ogAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Brand card for link previews (WhatsApp, Facebook, Telegram). Static: rendered once at build time. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(135deg, #146b3a 0%, #0f5a30 100%)",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ width: 112, height: 112, borderRadius: 30, background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="#146b3a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4M5 21h14" />
            </svg>
          </div>
          <div style={{ fontSize: 92, letterSpacing: -2, display: "flex" }}>kəndli.az</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 60, lineHeight: 1.12, maxWidth: 980, display: "flex" }}>{marketing.az.heroTitle}</div>
          <div style={{ fontSize: 36, opacity: 0.85, display: "flex" }}>{marketing.ru.heroTitle}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 30 }}>
          {[marketing.az.catLandTitle, marketing.az.catMachineryTitle, marketing.az.catMarketTitle, marketing.az.catServiceTitle].map((label) => (
            <div key={label} style={{ display: "flex", padding: "10px 24px", borderRadius: 999, background: "rgba(255,255,255,0.16)", border: "2px solid rgba(255,255,255,0.35)" }}>
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
