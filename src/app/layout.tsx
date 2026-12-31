import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toasts } from "@/components/shared/toasts";
import "./globals.css";

const plex = localFont({ variable: "--font-plex", src: [
  { path: "../../public/fonts/IBMPlexSans-Regular.ttf", weight: "400" },
  { path: "../../public/fonts/IBMPlexSans-Medium.ttf", weight: "500" },
  { path: "../../public/fonts/IBMPlexSans-SemiBold.ttf", weight: "600" },
] });
const devanagari = localFont({ variable: "--font-devanagari", preload: false, adjustFontFallback: false, src: [
  { path: "../../public/fonts/IBMPlexSansDevanagari-Regular.woff2", weight: "400" },
  { path: "../../public/fonts/IBMPlexSansDevanagari-Medium.woff2", weight: "500" },
], declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF" }] });
const marcellus = localFont({ variable: "--font-marcellus", src: "../../public/fonts/Marcellus-Regular.ttf", weight: "400" });

export const metadata: Metadata = {
  title: { default: "Chandni Jewellers", template: "%s · Chandni Jewellers" },
  appleWebApp: { capable: true, title: "Chandni", statusBarStyle: "default" },
  description: "Jewellery Business Management System", robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F8F7F3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${plex.variable} ${devanagari.variable} ${marcellus.variable}`}>
      <body>
        {children}
        <Toasts />
      </body>
    </html>
  );
}
