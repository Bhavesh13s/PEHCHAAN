import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Latin, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});
const anekLatin = Anek_Latin({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-anek-latin",
  display: "swap",
});
const anekDeva = Anek_Devanagari({
  subsets: ["devanagari"],
  axes: ["wdth"],
  variable: "--font-anek-deva",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pehchaan — Scam Evidence Analyzer",
  description:
    "Paste an SMS, WhatsApp text, or email. Pehchaan extracts normalized identifiers, scores fraud patterns with exact evidence, compares against sample reports, and orders next steps.",
  formatDetection: { telephone: false, email: false, address: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF9F5",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${anekLatin.variable} ${anekDeva.variable} ${plexMono.variable}`}
    >
      <body className="bg-paper text-ink antialiased selection:bg-cobalt/15 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
