import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Digest",
  description: "Self-hosted research paper study tool",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}