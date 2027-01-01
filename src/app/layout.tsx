import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady — Turn vague client requests into clear briefs",
  description:
    "No quote, no Confirmed. Extract verified client requirements, spot unclear wording, and list high-impact questions before quoting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8f8f6] text-zinc-900 antialiased">
        {children}
      </body>
    </html>
  );
}
