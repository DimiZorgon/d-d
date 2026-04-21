/**
 * @file layout.tsx
 * Cadre HTML asynchrone entourant toute l'arborescence de l'application Next.js.
 */
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "D&D Compagnon - Table Virtuelle",
  description: "L'outil ultime pour Joueurs et Maîtres de Donjon. Fiches de personnage 5e interactives, journal de table en temps réel, distribution de loot et outils d'improvisation.",
  openGraph: {
    title: 'D&D Compagnon - Table Virtuelle',
    description: 'Fiches 5e interactives, gestion de combat et d\'inventaire en temps réel.',
    type: 'website',
    locale: 'fr_FR',
  },
  icons: {
    icon: '/favicon.svg',
  }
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