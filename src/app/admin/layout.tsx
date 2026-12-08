import type { Metadata } from "next";
import "./admin.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Beheer",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AdministrationLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
