import type { Metadata } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import { premiere } from "@/lib/premiere";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: "500",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: {
    default: `${premiere.title} — Documentairepremière`,
    template: `%s | ${premiere.title}`,
  },
  description: premiere.description,
  openGraph: {
    title: `${premiere.title} — Documentairepremière`,
    description: premiere.description,
    locale: "nl_NL",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className={`${geistSans.variable} ${cormorant.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
