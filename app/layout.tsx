import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pilot ERP",
  description: "소규모 사업자를 위한 현장형 ERP"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
