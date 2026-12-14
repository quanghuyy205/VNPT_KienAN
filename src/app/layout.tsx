import type { Metadata } from "next";
import { AuthProvider } from "@/client/auth-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "VNPT HelpDesk — Hỗ trợ kỹ thuật Kiến An – Hải Phòng",
  description:
    "Hệ thống web hỗ trợ tiếp nhận, xử lý và quản lý yêu cầu hỗ trợ kỹ thuật khách hàng cho VNPT Kiến An – Hải Phòng.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
