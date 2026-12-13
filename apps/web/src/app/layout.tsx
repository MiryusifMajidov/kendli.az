import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import "./globals.css";

const onest = Onest({ variable: "--font-onest", subsets: ["latin", "latin-ext", "cyrillic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_WEB_URL ?? "http://localhost:3001"),
  title: { default: "kəndli.az — torpaq, texnika, bazar və xidmət elanları", template: "%s · kəndli.az" },
  description: "Kənd təsərrüfatı elanları: torpaq sahələri, texnika, məhsul, heyvan və xidmətlər. Satıcıya birbaşa zəng edin.",
  openGraph: { siteName: "kəndli.az", locale: "az_AZ", type: "website" },
};

export const viewport: Viewport = { themeColor: "#146b3a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="az" className={`${onest.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
