import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import "./globals.css";

const plex = localFont({ variable: "--font-plex", src: [
  { path: "../../public/fonts/IBMPlexSans-Regular.ttf", weight: "400" },
  { path: "../../public/fonts/IBMPlexSans-Medium.ttf", weight: "500" },
  { path: "../../public/fonts/IBMPlexSans-SemiBold.ttf", weight: "600" },
] });
const marcellus = localFont({ variable: "--font-marcellus", src: "../../public/fonts/Marcellus-Regular.ttf", weight: "400" });

export const metadata: Metadata = {
  title: { default: "Chandni Jewellers", template: "%s · Chandni Jewellers" },
  description: "Jewellery Business Management System", robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F8F7F3" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${plex.variable} ${marcellus.variable}`}>
      <body>
        {children}
        <Toaster position="bottom-right" mobileOffset={{ bottom: 76 }} toastOptions={{ classNames: { toast: "!rounded-lg !border-line !font-sans !text-ink !shadow-lg", description: "!text-muted" } }} />
      </body>
    </html>
  );
}
