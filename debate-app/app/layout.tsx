import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Congressional Debate Speech Generator",
  description: "AI-powered debate speech generator for Congressional Debate",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-zinc-950 text-zinc-100 antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
