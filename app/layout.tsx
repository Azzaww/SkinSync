import type { Metadata, Viewport } from "next";
import { Fraunces, Figtree } from "next/font/google";
import Link from "next/link";
import Nav from "./components/Nav";
import SkinChat from "./components/SkinChat";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "SkinSync — Jadwal Skincare Pagi & Malam",
    template: "%s — SkinSync",
  },
  description:
    "SkinSync menyusun rutinitas skincare pagi dan malam yang selaras dengan jenis kulit dan produk yang kamu miliki.",
  applicationName: "SkinSync",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fdf7f9",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${fraunces.variable} ${figtree.variable}`}>
      <body>
        <header className="site-header">
          <div className="wrap">
            <Link href="/jadwal" className="brand" aria-label="Beranda SkinSync">
              <img src="/icon.svg" alt="" width={34} height={34} className="brand-mark" />
              <span className="brand-text">
                <span className="brand-name">SkinSync</span>
                <span className="brand-tag">Beauty Routine Sync</span>
              </span>
            </Link>
            <Nav />
          </div>
        </header>
        <main className="wrap site-main">{children}</main>
        <footer className="site-footer">
          <div className="wrap footer-inner">
            <span className="footer-brand">
              <span className="footer-dot" aria-hidden="true" />
              SkinSync
            </span>
            <p className="footer-note">
              SkinSync · Jadwal ini merupakan panduan perawatan umum, bukan pengganti saran medis atau dermatologis.
            </p>
          </div>
        </footer>
        <SkinChat />
      </body>
    </html>
  );
}
