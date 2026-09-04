import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { EffectShell } from "@/components/EffectShell";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bun 1.4 · Next.js 演示",
  description:
    "Bun.Image、Bun.WebView、Bun.markdown、Bun.cron、Bun.Terminal、OCR 演示场",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex h-dvh flex-col overflow-hidden font-sans">
        <EffectShell>{children}</EffectShell>
      </body>
    </html>
  );
}
