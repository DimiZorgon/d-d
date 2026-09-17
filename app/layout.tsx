/**
 * @file layout.tsx
 * Cadre HTML asynchrone entourant toute l'arborescence de l'application Next.js.
 */
import type { Metadata } from "next";
import "./globals.css";
import CookieConsent from "./components/CookieConsent";
import Providers from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL('https://dnd-vtt.noullez.com'),
  title: {
    default: 'D&D Compagnon — Table Virtuelle pour Donjons & Dragons 5e',
    template: '%s — D&D Compagnon',
  },
  description: 'Table virtuelle gratuite pour D&D 5e. Fiches de personnage interactives, cartes tactiques avec brouillard de guerre, gestion de combat et d\'inventaire en temps réel.',
  openGraph: {
    title: 'D&D Compagnon — Table Virtuelle',
    description: 'Fiches 5e interactives, cartes tactiques et gestion de combat dans votre navigateur.',
    type: 'website',
    locale: 'fr_FR',
    siteName: 'D&D Compagnon',
    images: [{
      url: '/og-image.png',
      width: 1200,
      height: 630,
      alt: 'D&D Compagnon — Table Virtuelle',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'D&D Compagnon — Table Virtuelle',
    description: 'Fiches 5e interactives, cartes tactiques et gestion de combat.',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: '32x32' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="bg-stone-950 text-stone-300 antialiased">
        <Providers>
          {children}
          <CookieConsent />
        </Providers>
      </body>
    </html>
  );
}