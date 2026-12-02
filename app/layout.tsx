import type { Metadata } from "next";
import "./globals.css";
import "./buyer-finder.css";

export const metadata: Metadata = {
  title: "Fernway",
  description: "Accounts payable on autopilot",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
