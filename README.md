# 🐉 D&D 5e VTT Companion

![Next.js](https://img.shields.io/badge/Next.js-16+-black?style=for-the-badge&logo=next.js)
![Supabase](https://img.shields.io/badge/Supabase-Database_&_Auth-3ECF8E?style=for-the-badge&logo=supabase)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare_R2-Storage-F38020?style=for-the-badge&logo=cloudflare)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?style=for-the-badge&logo=vercel)

D&D 5e VTT Companion est une Table Virtuelle (Virtual Tabletop) complète et moderne, conçue spécifiquement pour Donjons & Dragons 5e édition. Elle permet à un Maître du Donjon (MD) et à ses joueurs de gérer leurs fiches de personnages, de combattre sur des cartes interactives avec brouillard de guerre, de lancer des sorts avec des gabarits de zone (AoE) en temps réel et de bénéficier d'une immersion visuelle grâce aux jets de dés 3D.

🌐 **[dnd-vtt.noullez.com](#)**

---

## ✨ Fonctionnalités Principales (Implémentations)

### 🗺️ Plateau Tactique Interactif (Canvas & WebSockets)
- **Brouillard de Guerre Fluide (Canvas Masking) :** Le MD peut masquer ou révéler la carte avec un outil pinceau. Le brouillard utilise des fusions graphiques (destination-out) pour un rendu professionnel et organique, sans blocs rigides. L'auto-révélation dissipe le brouillard au passage des joueurs.
- **Déplacement & Portée :** Déplacement des jetons en temps réel. Le système applique désormais une gestion stricte de la réserve de mouvement par tour (Vitesse de base + Dash), gère le fractionnement du mouvement, et calcule automatiquement le coût pour se relever (½ vitesse).
- **Ciblage de Zone (AoE Templates) :** Lorsqu'un joueur ou un monstre lance un sort de zone (Boule de Feu, Cône de Froid, Souffle de Dragon), un gabarit rouge translucide suit la souris pour cibler mathématiquement toutes les entités dans la zone d'impact.
- **Ping Système :** Maintenez `Shift + Clic` pour créer une impulsion visuelle (Ping) sur la carte, visible instantanément par tous les joueurs.
- **Outil de Mesure Dynamique (Règle) :** Maintenez `Alt + Clic` pour mesurer instantanément les distances sur la carte. Affiche une ligne pointillée et une étiquette de distance fluide (méthode de Chebyshev : 1 case = 1.5m).
- **Système d'Auras Visuelles :** Le MD peut activer des auras colorées et animées (pulse) sur n'importe quel jeton pour représenter des effets de zone permanents (ex: Aura de dévotion, Peur, Lumière).
- **Journal de Quêtes :** Un suivi partagé des objectifs de campagne, mis à jour en temps réel et notifiant les changements dans le chat.


### 🎭 Gestion Avancée des PNJ (Personnages Non Joueurs)
- **Création Complète :** Le MD peut créer des PNJ avec background, notes secrètes (MD) et assignation de tokens depuis Cloudflare R2.
- **Omniprésence ou Localisation :** Les PNJ peuvent être "Globaux" (visibles partout) ou liés à une carte spécifique via l'Explorateur de Cartes.
- **Interaction et Roleplay :** Les joueurs peuvent cliquer sur un PNJ sur la carte pour déclencher un message d'interaction automatique dans le journal. Le MD peut également "Parler à travers" un PNJ directement depuis son panneau de contrôle pour envoyer des messages immersifs dans le chat sous le nom du personnage.

### 🧙‍♂️ Gestion Complète des Personnages
- **Fiche Interactive :** Suivi des PV, Dés de Vie, Classe d'Armure (calculée automatiquement selon l'équipement), et des Statistiques.
- **Grimoire & Armurerie :** Recherche dans le SRD (Compendium) pour équiper des armes ou préparer des sorts.
- **Incantation Intelligente :** Lancer un sort consomme automatiquement l'emplacement de sort (Spell Slot) correspondant et calcule le jet d'attaque ou le Degré de Difficulté (DD) de sauvegarde.
- **Lancer de Dés 3D :** Intégration d'un moteur physique de dés 3D sur tout l'écran pour une immersion maximale lors des combats et tests de compétences.
- **Moteur de Conditions :** Gestion des états (Empoisonné, À terre, Concentration, etc.) qui modifient automatiquement les jets de dés (avantages/désavantages).

### 👹 Outils du Maître du Donjon (MD)
- **Gestionnaire de Combat :** Timeline d'initiative, auto-révélation des monstres cachés lorsque les joueurs s'approchent, et application des dégâts en un clic.
- **Stockage Cloudflare R2 :** Intégration de l'API Cloudflare R2 pour un stockage massif et une récupération ultra-rapide des Battlemaps et des Tokens de monstres/PNJ via un Explorateur de fichiers complet et arborescent.
- **Coffre Partagé (Stash) :** Le MD peut déposer du butin que les joueurs peuvent récupérer dans leur inventaire.
- **Interface Adaptive "Auto-Hide" :** Les panneaux latéraux (Menu & Journal) s'ouvrent automatiquement au survol des bords de l'écran et se referment intelligemment avec un délai de grâce, maximisant l'espace dédié à la carte sur PC tout en restant accessibles sur mobile via des boutons dédiés.


---

## 🚀 Comment Jouer ?

### Pour le Maître du Donjon
1. **Créer une Campagne :** Connectez-vous et créez une nouvelle campagne depuis le Dashboard. Partagez l'URL ou l'ID de la campagne à vos joueurs.
2. **Préparer la Carte :** Allez dans l'onglet *Cartographie*, sélectionnez une Battlemap depuis l'Explorateur de Cartes (Cloudflare R2), et utilisez l'outil pinceau pour dessiner le Brouillard de Guerre.
3. **Préparer les PNJ :** Créez vos PNJ, liez-les à des cartes, ajoutez des messages d'accueil et des notes privées.
4. **Lancer le Combat :** Ajoutez des monstres depuis le Bestiaire, placez-les sur la carte (cliquez sur l'œil pour les cacher), et lancez l'Initiative.

### Pour les Joueurs
1. **Rejoindre :** Cliquez sur le lien du MD, créez votre personnage ou sélectionnez-en un existant.
2. **Interagir :** Cliquez sur les PNJ pour découvrir ce qu'ils ont à vous dire !
3. **Combattre :** Attendez votre tour dans la *Timeline*. Équipez une arme dans l'onglet *Fiche* et cliquez sur "ATTAQUER", ou allez dans vos *Sorts* et cliquez sur "INCANTER" pour déployer une attaque de zone sur le plateau de jeu. Laissez les dés 3D rouler !
4. **Fouiller :** Si un monstre meurt à côté de vous (1 case de distance), cliquez sur son cadavre pour récupérer son or et son XP.

---

## 🛠️ Stack Technique

- **Frontend :** [Next.js 16+](https://nextjs.org/) (App Router, React 18)
- **Style :** [Tailwind CSS](https://tailwindcss.com/)
- **Backend & Base de données :** [Supabase](https://supabase.com/) (PostgreSQL)
- **Temps Réel :** Supabase Realtime (WebSockets)
- **Stockage Assets :** Cloudflare R2 (Buckets de cartes et tokens) + Supabase Storage (Legacy)
- **Déploiement :** [noullez.com](http://dnd-vtt.noullez.com)[Vercel](https://vercel.com/)
