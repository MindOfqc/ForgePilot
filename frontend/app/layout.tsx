import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "ForgePilot AI",
  description: "PR / Issue intelligent collaboration agent for engineering teams",
  icons: {
    icon: [{ url: "/forgepilot-icon.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: "/forgepilot-icon.svg"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
