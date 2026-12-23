import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Budget Tracker",
  description: "Your recurring income and payments in one picture. Everything stays on your device.",
  manifest: `${base}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: "Budget" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#161b19" },
  ],
};

// Runs before the first paint, so a dark page never flashes white.
const themeScript = `try{var t=localStorage.getItem("budget-tracker:theme");document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
