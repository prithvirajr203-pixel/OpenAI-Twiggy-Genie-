import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Discover Delicious Food, Delivered Smarter",
  description:
    "Food Go-inspired AI food delivery platform across 6 Indian cities with MCP tools and dietary safety guardrails.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-cream-100 text-charcoal-900">{children}</body>
    </html>
  );
}
