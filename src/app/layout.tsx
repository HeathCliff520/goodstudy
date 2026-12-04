import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AiCopilotDrawer } from "@/components/ai/ai-copilot-drawer";
import { TopNav } from "@/components/layout/top-nav";
import { QueryProvider } from "@/components/providers/query-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "GoodStudy | 理工科个人知识库与刷题平台",
  description: "基于纯文本 Markdown 与 Neon PostgreSQL 的课程、笔记与题库冲刺平台",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-dvh overflow-x-clip antialiased" suppressHydrationWarning>
        <QueryProvider>
          <TopNav />
          {children}
          <AiCopilotDrawer />
        </QueryProvider>
      </body>
    </html>
  );
}
