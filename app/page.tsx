/**
 * @file page.tsx (Landing Page)
 * Page vitrine du projet D&D Compagnon avec description et redirection vers la connexion.
 */
import Link from 'next/link';

/**
 * Composant de présentation du site. Accroche visuelle et appels à l'action.
 *
 * @returns La Landing Page formatée.
 */
export default function LandingPage() {
  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 font-serif selection:bg-red-900/50 overflow-x-hidden">
      
      {/* EFFETS DE FOND GLOBAUX (Ambiance Feu de camp / Magie) */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none z-0"></div>
      <div className="fixed top-[-20%] left-[-10%] w-[800px] h-[800px] bg-red-900/10 blur-[120px] rounded-full pointer-events-none z-0"></div>
      <div className="fixed bottom-[-20%] right-[-10%] w-[600px] h-[600px] bg-amber-700/10 blur-[120px] rounded-full pointer-events-none z-0"></div>

      {/* --- SECTION 1 : ACCROCHE (HERO) --- */}
      <section className="relative z-10 flex flex-col items-center text-center max-w-6xl mx-auto px-6 pt-20 pb-20 md:pt-32 md:pb-24">
        
        {/* Badge Gratuité - Style Sceau de cire / Parchemin */}
        <div className="mb-6 px-5 py-1.5 rounded-full border border-amber-700/50 bg-amber-900/30 text-amber-400 text-xs font-bold uppercase tracking-[0.2em] shadow-[0_0_15px_rgba(217,119,6,0.2)]">
          ✨ 100% Gratuit pour tous
        </div>

        <div className="relative mb-8">
          <div className="absolute inset-0 blur-3xl bg-red-700/20 rounded-full scale-150 animate-pulse pointer-events-none"></div>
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
          Le Virtual Tabletop (VTT) <span className="text-amber-200 font-bold italic">automatisé</span> qui redonne vie à vos soirées de jeu de rôle.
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

      {/* --- SECTION 2 : DÉMO VISUELLE --- */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 mb-24">
        <div className="rounded-xl border border-stone-800 bg-stone-900/80 p-3 shadow-2xl overflow-hidden backdrop-blur-md ring-1 ring-white/5">
          {/* Fausse barre de reliure dorée pour remplacer les boutons Mac */}
          <div className="bg-stone-950 rounded-t-lg p-2 flex justify-center items-center border-b border-stone-800">
             <div className="w-1/3 h-1 bg-gradient-to-r from-transparent via-amber-900/50 to-transparent rounded-full"></div>
          </div>
          
          <img 
            src="/sort.gif" 
            alt="Démonstration des sorts" 
            className="w-full h-auto opacity-95 border-b border-stone-800"
          />
          <div className="p-4 text-center bg-stone-950/50">
            <p className="text-amber-200/70 text-sm italic">Les mathématiques au service de vos lancers de sorts : sélectionnez la zone, le moteur s'occupe du reste.</p>
          </div>
          
          <img 
            src="/player_tab.png" 
            alt="Démonstration interface joueur" 
            className="w-full h-auto opacity-95 border-y border-stone-800"
          />
          <div className="p-4 text-center bg-stone-950/50">
            <p className="text-amber-200/70 text-sm italic">Affichage de la page du joueur.</p>
          </div>
          
          <img 
            src="/screen_heros_lance_sort.png" 
            alt="Démonstration lancement sort" 
            className="w-full h-auto opacity-95 rounded-b-lg border-t border-stone-800"
          />
          <div className="p-4 text-center bg-stone-950/50 rounded-b-lg">
            <p className="text-amber-200/70 text-sm italic">Lancement d'un sort par le joueur.</p>
          </div>
        </div>
      </section>

      {/* --- SECTION 3 : LES DEUX FACETTES DU JEU --- */}
      <section className="relative z-10 py-24 bg-stone-900/50 border-y border-stone-800 shadow-[inset_0_0_100px_rgba(0,0,0,0.5)]">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-12">
          
          {/* Côté Joueurs */}
          <div className="flex flex-col p-8 rounded-2xl bg-stone-950/50 border border-stone-800 hover:border-amber-900/50 transition-colors">
            <div className="w-16 h-16 bg-stone-900 rounded-xl flex items-center justify-center text-4xl mb-6 border border-stone-700 shadow-inner">⚔️</div>
            <h2 className="text-3xl font-black text-amber-100 mb-4 uppercase tracking-tighter">Côté Aventurier</h2>
            <ul className="space-y-4 text-stone-400">
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Création guidée de personnage niveau 1 à 20.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Lancer de dés et calcul des dégâts en un clic.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Inventaire interactif et gestion automatique du poids.</span></li>
              <li className="flex gap-3 items-start"><span className="text-amber-600 mt-1">✦</span> <span>Grimoire complet avec filtres de sorts par classe.</span></li>
            </ul>
          </div>

          {/* Côté MD */}
          <div className="flex flex-col p-8 rounded-2xl bg-stone-950/50 border border-stone-800 hover:border-red-900/50 transition-colors">
            <div className="w-16 h-16 bg-stone-900 rounded-xl flex items-center justify-center text-4xl mb-6 border border-stone-700 shadow-inner">🐉</div>
            <h2 className="text-3xl font-black text-red-200 mb-4 uppercase tracking-tighter">Côté Maître du Donjon</h2>
            <ul className="space-y-4 text-stone-400">
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Explorateur de cartes intelligent avec prévisualisation.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Brouillard de guerre dynamique et synchronisé.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Bestiaire SRD complet + création de monstres personnalisés.</span></li>
              <li className="flex gap-3 items-start"><span className="text-red-700 mt-1">✦</span> <span>Timeline de combat automatisée avec gestion des tours.</span></li>
            </ul>
          </div>
        </div>
      </section>

      {/* --- SECTION 4 : RÈGLES ET CONTENU --- */}
      <section className="relative z-10 py-24 text-center">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-4xl font-black text-amber-100 mb-12 drop-shadow-md">Liberté Totale</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="p-8 bg-stone-900/80 rounded-2xl border border-stone-800 shadow-2xl relative overflow-hidden group">
              <div className="absolute top-0 left-0 w-full h-1 bg-amber-600/50"></div>
              <h3 className="text-amber-100 font-bold text-2xl mb-3">Standard SRD 5.1</h3>
              <p className="text-stone-400 text-base leading-relaxed">Tous les sorts, objets et monstres officiels sont déjà intégrés et prêts à l'emploi.</p>
            </div>
            <div className="p-8 bg-stone-900/80 rounded-2xl border border-stone-800 shadow-2xl relative overflow-hidden group hover:bg-stone-800/80 transition-colors">
              <div className="absolute top-0 left-0 w-full h-1 bg-red-700/50"></div>
              <h3 className="text-red-400 font-bold text-2xl mb-3">100% Homebrew</h3>
              <p className="text-stone-400 text-base leading-relaxed">Créez vos propres objets légendaires et vos sorts uniques grâce à notre éditeur flexible.</p>
            </div>
          </div>
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="relative z-10 border-t border-stone-800 bg-stone-950 pt-16 pb-8 px-6 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-8">
          
          <div className="flex flex-col items-center gap-3">
            <img src="/dnd-logo.png" alt="Logo" className="w-32 opacity-40 mix-blend-luminosity" />
            <p className="text-amber-700 text-xs uppercase tracking-[0.3em] font-black">L'aventure vous attend</p>
          </div>

          <div className="text-center space-y-5 max-w-2xl mt-4">
            <p className="text-stone-500 text-sm leading-relaxed italic">
              D&D Compagnon est un outil communautaire indépendant. Ce projet utilise des données du System Reference Document (SRD) 5.1 sous licence OGL.
            </p>
            <div className="inline-block px-5 py-3 bg-stone-900/50 rounded-lg border border-stone-800/50">
               <p className="text-stone-400 text-xs font-bold uppercase tracking-wider">
                 <span className="text-amber-500 mr-2">⚒️</span> Note : Ce projet a été développé en collaboration avec une intelligence artificielle pour optimiser le code et l'expérience de jeu.
               </p>
            </div>
          </div>

          <p className="text-stone-600 text-xs mt-8 font-sans">
            © {new Date().getFullYear()} D&D Compagnon | Entièrement gratuit, pour la passion du jeu.
          </p>
        </div>
      </footer>
    </main>
  );
}