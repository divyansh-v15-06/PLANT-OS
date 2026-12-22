import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PLANT//OS — Dairy SCADA & 3D Digital Twin",
  description: "Software-only SCADA platform and 3D digital twin for a dairy processing plant",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#06090f] text-slate-100 antialiased selection:bg-sky-500/30">
        {children}
      </body>
    </html>
  );
}
