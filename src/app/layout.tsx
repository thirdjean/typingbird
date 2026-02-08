import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "TypingBird — 即時逐字稿 + AI 提醒",
  description: "奇異鳥幫你記錄的即時逐字稿工具，搭配 AI 智慧提醒",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW">
      <head>
        {/* Preload sprites */}
        <link rel="preload" href="/sprites/idle.svg" as="image" />
        <link rel="preload" href="/sprites/typing-1.svg" as="image" />
        <link rel="preload" href="/sprites/typing-2.svg" as="image" />
        <link rel="preload" href="/sprites/typing-3.svg" as="image" />
        <link rel="preload" href="/sprites/thinking.svg" as="image" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
