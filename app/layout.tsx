import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Compagnon D&D 5e",
  description: "Fiche de personnage interactive",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="bg-slate-900 text-slate-200 antialiased">
        {children}
      </body>
    </html>
  );
}