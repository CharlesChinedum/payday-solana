import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Payday — Continuous payroll on Solana",
  description:
    "Organisations fund compensation streams in USDC. Employees watch their earnings accrue and withdraw what they have earned whenever they want.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
