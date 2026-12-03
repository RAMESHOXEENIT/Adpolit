import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";

import { NavigationProgress } from "@/components/navigation-progress";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "AdPilot AI — AI Ad Optimization Assistant",
    template: "%s | AdPilot AI",
  },
  description:
    "AI-powered advertising assistant for Google Ads and Meta Ads. Analyzes performance, explains changes, and recommends actions — you stay in control.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${jakarta.variable} font-sans`}>
        <NavigationProgress />
        {children}
      </body>
    </html>
  );
}
