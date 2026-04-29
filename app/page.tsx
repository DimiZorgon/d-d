/**
 * @file page.tsx (Landing Page)
 * Page vitrine du projet D&D Compagnon avec la nouvelle grille de démonstration.
 */
import Link from 'next/link';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 font-serif selection:bg-red-900/50 overflow-x-hidden">
      
      {/* EFFETS DE FOND GLOBAUX */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none z-0"></div>
      <div className="fixed top-[-20%] left-[-10%] w-[800px] h-[800px] bg-red-900/10 blur-[120px] rounded-full pointer-events-none z-0"></div>
      <div className="fixed bottom-[-20%] right-[-10%] w-[600px] h-[600px] bg-amber-700/10 blur-[120px] rounded-full pointer-events-none z-0"></div>

      {/*  SECTION 1 : ACCROCHE (HERO)  */}
      <section className="relative z-10 flex flex-col items-center text-center max-w-6xl mx-auto px-6 pt-20 pb-20 md:pt-32 md:pb-24">
        
        <div className="mb-6 px-5 py-1.5 rounded-full border border-amber-700/50 bg-amber-900/30 text-amber-400 text-xs font-bold uppercase tracking-[0.2em] shadow-[0_0_15px_rgba(217,119,6,0.2)]">
          🎲 100% Gratuit pour tous
        </div>

        <div className="relative mb-8">
          <div className="absolute inset-0 blur-3xl bg-red-700/20 rounded-full scale-150 animate-pulse pointer-events-none"></div>
          {/*Logo (brcover) */}
          <img
            src="/dnd-logo.png"
            alt="D&D 5e Logo"
            className="relative w-112 md:w-160 object-contain drop-shadow-[0_10px_30px_rgba(185,28,28,0.5)]"
          />
        </div>

        <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-amber-100 to-amber-600 tracking-tight mb-6 drop-shadow-lg">
          D&D <span className="text-red-700 drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">Compagnon</span>
        </h1>
        
        <p className="text-xl md:text-2xl text-stone-400 mb-12 max-w-3xl leading-relaxed">
          Le Virtual Tabletop (VTT) <span className="text-amber-200 font-bold italic">conçu pour les joueurs</span> qui redonne vie à vos soirées de jeu de rôle.
        </p>

        <Link 
          href="/login"
          className="group relative inline-flex items-center justify-center px-10 py-5 font-black text-amber-50 transition-all duration-300 bg-red-900 border-2 border-red-950 rounded-lg hover:bg-red-800 hover:border-amber-600 hover:scale-105 active:scale-95 shadow-[0_0_40px_rgba(153,27,27,0.4)]"
        >
          <div className="absolute -inset-1 rounded-lg blur-md opacity-40 group-hover:opacity-80 transition duration-300 bg-gradient-to-r from-red-600 to-amber-600 pointer-events-none"></div>
          <span className="relative flex items-center gap-3 text-lg tracking-widest uppercase text-shadow-sm">
            Entrer dans la Taverne 
            <span className="group-hover:translate-x-2 transition-transform duration-300">➔</span>
          </span>
        </Link>
      </section>

      {/* GRILLE DÉMO (4x2)  */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 mb-24">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-stone-900/50 p-6 rounded-[2.5rem] border border-stone-800 backdrop-blur-md shadow-2xl">
          
          {/* LIGNES 1 & 2 : LES GIFS ANIMÉS */}
          <div className="space-y-6 flex flex-col items-center">
            <img src="/gif tab md.gif" alt="Interface MD" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Tabs du Maitre du jeu</p>
            <img src="/gif joueur brouillard.gif" alt="Brouillard de Guerre" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Brouillard de guerre dynamique</p>
          </div>
          <div className="space-y-6 flex flex-col items-center">
            <img src="/gif chat & maputils.gif" alt="Outils de Carte" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Outils de carte et journal de combat / chat / quêtes</p>
            <img src="/gif attaque dragon.gif" alt="Combat Tactique" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Combat tactique avec gestion des tours</p>
          </div>

          {/* LIGNES 3 & 4 : LES PHOTOS FIXES */}
          <div className="space-y-6 flex flex-col items-center">
            <img src="/fiche joueur.png" alt="Fiche Personnage" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Fiche de personnage</p>
            <img src="/auberge.png" alt="Environnement Auberge" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>L'auberge</p>
          </div>
          <div className="space-y-6 flex flex-col items-center">
            <img src="/compétences joueur.png" alt="Grille de Compétences" className="rounded-xl border border-stone-800 shadow-lg w-full h-auto" />
            <p>Grille de compétences</p>
          </div>

        </div>
        <div className="mt-6 text-center">
           <p className="text-amber-200/50 text-sm italic">Quelques vues de l'interface, capturées en pleine session.</p>
        </div>
      </section>

      {/*  SECTION 3 : LES DEUX FACETTES DU JEU  */}
      <section className="relative z-10 py-24 bg-stone-900/50 border-y border-stone-800 shadow-[inset_0_0_100px_rgba(0,0,0,0.5)]">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-12">
          
          {/* Côté Joueurs */}
          <div className="flex flex-col p-8 rounded-2xl bg-stone-950/50 border border-stone-800 hover:border-amber-900/50 transition-colors">
            <div className="w-16 h-16 bg-stone-900 rounded-xl flex items-center justify-center text-4xl mb-6 border border-stone-700 shadow-inner">⚔️</div>
            <h2 className="text-3xl font-black text-amber-100 mb-4 uppercase tracking-tighter">Côté Aventurier</h2>
            <ul className="space-y-4 text-stone-400">
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Création guidée de personnage niveau 1 à 20.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Lancer de dés et calcul des dégâts en un clic.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Inventaire interactif avec suivi du poids en temps réel.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Grimoire complet avec filtres de sorts par classe.</span></li>
            </ul>
          </div>

          {/* Côté MD */}
          <div className="flex flex-col p-8 rounded-2xl bg-stone-950/50 border border-stone-800 hover:border-red-900/50 transition-colors">
            <div className="w-16 h-16 bg-stone-900 rounded-xl flex items-center justify-center text-4xl mb-6 border border-stone-700 shadow-inner">🐉</div>
            <h2 className="text-3xl font-black text-red-200 mb-4 uppercase tracking-tighter">Côté Maître du Donjon</h2>
            <ul className="space-y-4 text-stone-400">
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Explorateur de cartes avec prévisualisation.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Brouillard de guerre dynamique et synchronisé.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Bestiaire SRD complet + création de monstres et pnj personnalisés.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Ordre d'initiative et gestion des tours entièrement pris en charge.</span></li>
            </ul>
          </div>
        </div>
      </section>

      {/* --- SECTION 4 : COMMENT JOUER & L'AVANTAGE VTT --- */}
      <section className="relative z-10 py-24 text-center">
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-4xl font-black text-amber-100 mb-12 drop-shadow-md uppercase tracking-tighter">Un peu de contexte</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            
            {/* Explication D&D */}
            <div className="p-8 bg-stone-900/80 rounded-3xl border border-stone-800 shadow-2xl relative overflow-hidden group text-left">
              <div className="absolute top-0 left-0 w-full h-1 bg-amber-600/50"></div>
              <h3 className="text-amber-100 font-bold text-2xl mb-4">C'est quoi D&D ?</h3>
              <p className="text-stone-400 text-sm leading-relaxed mb-3">
                D&D, c'est un jeu de rôle sur table : le Maître du Donjon raconte une histoire, les joueurs font des choix, et un jet de dé décide de la suite. Pas de plateau fixe, pas de scénario imposé — chaque partie est unique.
              </p>
              <p className="text-stone-500 text-xs leading-relaxed italic">
                Si vous pouvez l'imaginer, vous pouvez l'essayer. Et quand c'est risqué, le d20 a le dernier mot.
              </p>
            </div>

            {/* Utilité VTT */}
            <div className="p-8 bg-stone-900/80 rounded-3xl border border-stone-800 shadow-2xl relative overflow-hidden group hover:bg-stone-800/80 transition-colors text-left">
              <div className="absolute top-0 left-0 w-full h-1 bg-red-700/50"></div>
              <h3 className="text-red-400 font-bold text-2xl mb-4">Pourquoi un VTT ?</h3>
              <p className="text-stone-400 text-sm leading-relaxed mb-4">
                Un Virtual Tabletop (VTT) est l'outil idéal pour jouer en ligne ou autour de la table. Il gère la technique en coulisse pour que vous puissiez vous concentrer sur l'aventure.
              </p>
              <ul className="space-y-2 text-stone-500 text-xs italic">
                <li><span className="text-red-700 mr-2">✦</span> <strong className="text-stone-300">Praticité :</strong> Statistiques, dégâts et initiatives calculés à votre place, sans erreurs.</li>
                <li><span className="text-red-700 mr-2">✦</span> <strong className="text-stone-300">Immersion :</strong> Visualisez les champs de bataille avec des cartes et un brouillard de guerre réel.</li>
                <li><span className="text-red-700 mr-2">✦</span> <strong className="text-stone-300">Partout :</strong> Jouez avec vos amis où que vous soyez, directement depuis votre navigateur.</li>
              </ul>
            </div>

          </div>
        </div>
      </section>

      {/* --- SECTION 5 : APPEL À L'ACTION FINAL --- */}
      <section className="relative z-10 py-32 text-center bg-gradient-to-b from-transparent to-stone-900/80 border-t border-stone-800/50">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-4xl md:text-5xl font-black text-amber-50 mb-6 font-serif tracking-tighter drop-shadow-lg">
            Votre table vous attend
          </h2>
          <p className="text-stone-400 text-lg mb-10 italic font-serif">
            L'auberge est ouverte, la bière est fraîche et les gobelins rôdent. Il ne manque plus que vous.
          </p>
          <Link 
            href="/login"
            className="group relative inline-flex items-center justify-center px-12 py-5 font-black text-amber-50 transition-all duration-300 bg-red-900 border-2 border-red-950 rounded-xl hover:bg-red-800 hover:border-amber-600 hover:scale-105 active:scale-95 shadow-[0_0_40px_rgba(153,27,27,0.3)]"
          >
            <span className="relative flex items-center gap-3 text-lg tracking-widest uppercase">
              Créer un Compte Gratuit
              <span className="group-hover:translate-x-2 transition-transform duration-300">➔</span>
            </span>
          </Link>
        </div>
      </section>

      {/*  FOOTER  */}
      <footer className="relative z-10 border-t border-stone-800 bg-stone-950 pt-16 pb-8 px-6 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-8">
          
          <div className="flex flex-col items-center gap-3">
            <img src="/dnd-logo.png" alt="Logo" className="w-32 opacity-40 mix-blend-luminosity" />
            <p className="text-amber-700 text-xs uppercase tracking-[0.3em] font-black">Fait par des joueurs, pour des joueurs</p>
          </div>

          <p className="text-stone-600 text-xs mt-8 font-sans">
            © {new Date().getFullYear()} D&D Compagnon | Entièrement gratuit, pour la passion du jeu.
          </p>
        </div>
      </footer>
    </main>
  );
}