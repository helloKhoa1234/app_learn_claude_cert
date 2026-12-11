import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Claude Study — Học cùng team, sẵn sàng đi thi",
  description: "Luyện thi 5 chứng chỉ Claude: câu hỏi tiếng Anh, hỗ trợ tiếng Việt và ôn tập theo điểm yếu.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Claude Study", statusBarStyle: "default" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
