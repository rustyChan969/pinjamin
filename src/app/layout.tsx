import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import { CartProvider } from "@/components/layout/CartProvider";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { NavBadgeProvider } from "@/components/layout/NavBadgeProvider";
import { SwRegister } from "@/components/pwa/SwRegister";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "pinjam.in",
    template: "%s | pinjam.in",
  },
  description: "Peminjaman dan donasi barang self-service kampus UMS",
  appleWebApp: {
    capable: true,
    title: "pinjam.in",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${bricolage.variable} ${jakarta.variable}`}>
      <body className="min-h-dvh bg-bg-canvas font-sans text-ink-primary antialiased">
        <MotionProvider>
          <CartProvider>
            <NavBadgeProvider>
              <AppShell>{children}</AppShell>
              <Toaster position="top-center" />
            </NavBadgeProvider>
          </CartProvider>
        </MotionProvider>
        <SwRegister />
      </body>
    </html>
  );
}
