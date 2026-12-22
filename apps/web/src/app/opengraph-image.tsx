import { ImageResponse } from "next/og";
import { marketing } from "@/i18n/marketing";

export const alt = marketing.az.ogAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Brand card for link previews (WhatsApp, Facebook, Telegram). Static: rendered once at build time. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffc52e", color: "#0f4a35" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 0 64px 80px", width: 740 }}>
          <svg width="512" height="220" viewBox="1 3 228 98">
            <path d="M42.5 55.5C38.5 50.3 32.5 47.75 25.5 47.75C16 47.75 10 51.7 10 58.6C10 66.2 17.5 68 26.5 69.8C36 71.7 43.5 74 43.5 81.6C43.5 88.8 36.5 92.25 26.5 92.25C18.3 92.25 11.5 89.3 7 83.8M100.5 100V27C100.5 16 106.5 11.75 115 11.75H122M140.5 20V78C140.5 88.5 146 92.25 154 92.25H160M220.4 70H176A22.2 22.2 0 1 0 182.8 54" fill="none" stroke="#0f4a35" strokeWidth="15.5" />
            <path d="M62 40H77.5V100H62ZM87 40H160V54H87ZM84 3C84 22 76 32.5 59 33.5C59 14.5 67 4 84 3Z" fill="#0f4a35" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontSize: 50, lineHeight: 1.15, display: "flex" }}>{marketing.az.heroTitle}</div>
            <div style={{ fontSize: 30, lineHeight: 1.25, display: "flex" }}>{marketing.ru.heroTitle}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 14, marginLeft: 40, flex: 1, padding: "0 56px 64px", background: "#0f4a35", color: "#ffffff", borderTopLeftRadius: 330, fontSize: 36 }}>
          {[marketing.az.catLandTitle, marketing.az.catMachineryTitle, marketing.az.catMarketTitle, marketing.az.catServiceTitle].map((label) => (
            <div key={label} style={{ display: "flex" }}>{label}</div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
