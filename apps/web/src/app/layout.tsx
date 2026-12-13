import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import "./globals.css";

const onest = Onest({ variable: "--font-onest", subsets: ["latin", "latin-ext", "cyrillic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_WEB_URL ?? "http://localhost:3001"),
  title: { default: "kəndli.az — torpaq, texnika, bazar və xidmət elanları", template: "%s · kəndli.az" },
  description: "Kənd təsərrüfatı elanları: torpaq sahələri, texnika, məhsul, heyvan və xidmətlər. Satıcıya birbaşa zəng edin.",
  openGraph: { siteName: "kəndli.az", locale: "az_AZ", alternateLocale: ["ru_RU"], type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#146b3a" };

/**
 * The server HTML stays static (lang="az", 100% font) so pages can still be prerendered; reading cookies
 * here would make every page dynamic. Before first paint this script applies the visitor's language
 * (kd_lang) and font size (kd_fs: 1, 1.15 or 1.3) from the cookies.
 */
const PREFS_SCRIPT = `(function(){try{var c=document.cookie,d=document.documentElement;var l=/(?:^|;\\s*)kd_lang=([^;]*)/.exec(c);if(l&&l[1]==="ru")d.lang="ru";var f=/(?:^|;\\s*)kd_fs=([^;]*)/.exec(c);var v=f?parseFloat(decodeURIComponent(f[1])):1;var p=v>=1.3?"130%":v>=1.15?"115%":"";if(p)d.style.fontSize=p;}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="az" className={`${onest.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
