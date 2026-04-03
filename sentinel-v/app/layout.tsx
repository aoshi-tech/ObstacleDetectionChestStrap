import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sentinel-V",
  description: "Head-Level Obstacle detection for the visually impaired",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-black text-green-400 antialiased">{children}</body>
    </html>
  );
}
