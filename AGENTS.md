# Contexte Projet : D&D Compagnon

Ce fichier sert de guide de référence pour l'IA. À lire avant toute modification majeure.

## Stack Technique
- Next.js 16 (App Router)
- React 19
- Tailwind CSS v4
- Supabase (Auth, Base de données)
- Cloudflare R2 (Stockage S3)
- TypeScript (Strict)
- Zustand (State management)

## Règles de Design (Anti-Vibecoding)
- **Couleurs** : Palette dark (`stone-950`, `stone-900`). Accents `amber` et `red`. Zéro blanc pur (`#FFFFFF`). Zéro gradient violet/noir.
- **Typographie** : `Source Sans 3` (sans), `Playfair Display` (serif). Interdit : Inter, Geist, Space Grotesk.
- **Fonds & Effets** : Interdit : orbes floues (blur-3xl glow), glassmorphism (backdrop-blur), grilles de points.
- **Ombres & Bordures** : Ombres modérées (`shadow-sm`, `shadow-md`, `shadow-lg`). Arrondis classiques (`rounded-lg`, `rounded-xl`). Interdit : `shadow-2xl` excessif, `rounded-[2.5rem]`.
- **UI & Texte** : Aucun émoji (✨, 🎲, 🐉). Texte clair. Un seul Call-to-Action (CTA) principal par page.
- **Animations** : Restreindre aux interactions (hover). `animate-pulse` réservé aux skeleton loaders (chargement).

## Architecture & Code
- `app/` : Next.js App Router.
- `app/api/` : Routes API côté serveur. Protéger par auth.
- `app/components/` : Composants UI réutilisables (séparés par domaine : dm, play, dashboard).
- `lib/` : Stores Zustand (`characterStore.ts`), logique (`dndMath.ts`), Supabase client.
- **Langue** : Interface et JSDoc en français. Noms de variables/fonctions en anglais (ou français si domaine métier strict).

## Sécurité & Performance
- **Secrets** : Ne jamais hardcoder les clés. Utiliser `.env.local` et vérifier les permissions côté API (`await supabase.auth.getUser()`).
- **Formulaires** : Ajouter validation stricte et honeypot anti-spam.
- **SEO/Prod** : Domaine prod : `https://dnd-vtt.noullez.com`. Maintenir balises Meta, OG, robots.txt, sitemap.xml.
- **Médias** : Lazy loading (`loading="lazy"`) ou `<Image>` Next.js obligatoires. Textes alternatifs (`alt`) stricts.

## Instructions Générales de l'Agent
- Supprimer mots de remplissage.
- Réponses directes, phrases courtes (3-6 mots).
- Lancer outils -> Afficher résultat -> Stop.
