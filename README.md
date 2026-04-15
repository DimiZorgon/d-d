# 🐉 D&D 5e VTT Companion

![Next.js](https://img.shields.io/badge/Next.js-16+-black?style=for-the-badge&logo=next.js)
![Supabase](https://img.shields.io/badge/Supabase-Database_&_Auth-3ECF8E?style=for-the-badge&logo=supabase)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?style=for-the-badge&logo=vercel)

D&D 5e VTT Companion est une Table Virtuelle (Virtual Tabletop) complète et moderne, conçue spécifiquement pour Donjons & Dragons 5e édition. Elle permet à un Maître du Donjon (MD) et à ses joueurs de gérer leurs fiches de personnages, de combattre sur des cartes interactives avec brouillard de guerre, et de lancer des sorts avec des gabarits de zone (AoE) en temps réel.

🌐 **[d-r9gr0kaf2-dimizorgons-projects.vercel.app](#)**

---

## ✨ Fonctionnalités Principales (Implémentations)

### 🗺️ Plateau Tactique Interactif (Canvas & WebSockets)
- **Brouillard de Guerre Fluide (Canvas Masking) :** Le MD peut masquer ou révéler la carte avec un outil pinceau. Le brouillard utilise des fusions graphiques (destination-out) pour un rendu professionnel et organique, sans blocs rigides.
- **Déplacement & Portée :** Déplacement des jetons en temps réel. Le système calcule la portée de déplacement maximale en fonction de la vitesse (ex: 30 ft) et gère l'action *Se Précipiter (Dash)*.
- **Ciblage de Zone (AoE Templates) :** Lorsqu'un joueur ou un monstre lance un sort de zone (Boule de Feu, Cône de Froid, Souffle de Dragon), un gabarit rouge translucide suit la souris pour cibler mathématiquement toutes les entités dans la zone d'impact.
- **Ping Système :** Maintenez `Shift + Clic` pour créer une impulsion visuelle (Ping) sur la carte, visible instantanément par tous les joueurs.

### 🧙‍♂️ Gestion Complète des Personnages
- **Fiche Interactive :** Suivi des PV, Dés de Vie, Classe d'Armure (calculée automatiquement selon l'équipement), et des Statistiques.
- **Grimoire & Armurerie :** Recherche dans le SRD (Compendium) pour équiper des armes ou préparer des sorts.
- **Incantation Intelligente :** Lancer un sort consomme automatiquement l'emplacement de sort (Spell Slot) correspondant et calcule le jet d'attaque ou le Degré de Difficulté (DD) de sauvegarde.
- **Moteur de Conditions :** Gestion des états (Empoisonné, À terre, Concentration, etc.) qui modifient automatiquement les jets de dés (avantages/désavantages).

### 👹 Outils du Maître du Donjon (MD)
- **Gestionnaire de Combat :** Timeline d'initiative, auto-révélation des monstres cachés lorsque les joueurs s'approchent, et application des dégâts en un clic.
- **Cloud Storage :** Importation de Battlemaps et de Tokens directement hébergés sur des Buckets **Supabase Storage** pour des performances optimales.
- **Coffre Partagé (Stash) :** Le MD peut déposer du butin que les joueurs peuvent récupérer dans leur inventaire.

---

## 🚀 Comment Jouer ?

### Pour le Maître du Donjon
1. **Créer une Campagne :** Connectez-vous et créez une nouvelle campagne depuis le Dashboard. Partagez l'URL ou l'ID de la campagne à vos joueurs.
2. **Préparer la Carte :** Allez dans l'onglet *Cartographie*, importez une Battlemap (qui sera uploadée sur le cloud), et utilisez l'outil pinceau pour dessiner le Brouillard de Guerre.
3. **Lancer le Combat :** Ajoutez des monstres depuis le Bestiaire, placez-les sur la carte (cliquez sur l'œil pour les cacher), et lancez l'Initiative.

### Pour les Joueurs
1. **Rejoindre :** Cliquez sur le lien du MD, créez votre personnage ou sélectionnez-en un existant.
2. **Combattre :** Attendez votre tour dans la *Timeline*. Équipez une arme dans l'onglet *Fiche* et cliquez sur "ATTAQUER", ou allez dans vos *Sorts* et cliquez sur "INCANTER" pour déployer une attaque de zone sur le plateau de jeu.
3. **Fouiller :** Si un monstre meurt à côté de vous (1 case de distance), cliquez sur son cadavre pour récupérer son or et son XP.

---

## 🛠️ Stack Technique

- **Frontend :** [Next.js 14+](https://nextjs.org/) (App Router, React 18)
- **Style :** [Tailwind CSS](https://tailwindcss.com/)
- **Backend & Base de données :** [Supabase](https://supabase.com/) (PostgreSQL)
- **Temps Réel :** Supabase Realtime (WebSockets)
- **Stockage Assets :** Supabase Storage (Buckets `maps` et `token`)
- **Déploiement :** [Vercel](https://vercel.com/)

---

## 💻 Installation en Local

Si vous souhaitez faire tourner le projet sur votre propre machine pour le modifier :

### Prérequis
- [Node.js](https://nodejs.org/) (v18 ou supérieur)
- Un compte [Supabase](https://supabase.com/)

### Étapes

1. **Cloner le dépôt**
   ```bash
   git clone [https://github.com/](https://github.com/)[DimiZorgon]/[d-d].git
   cd [d-d]