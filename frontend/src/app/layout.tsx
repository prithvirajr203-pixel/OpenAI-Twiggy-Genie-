import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Your Intelligent Food Ordering Agent",
  description:
    "AI-powered food ordering across 6 Indian cities with dietary, allergen, and confirmation guardrails powered by MCP.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased bg-cream-100 text-indigoGenie-900">{children}</body>
    </html>
  );
}
