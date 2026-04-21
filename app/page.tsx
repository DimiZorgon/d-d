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
    <main className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-red-500/30 overflow-x-hidden">
      
      {/* EFFETS DE FOND GLOBAUX */}
      <div className="fixed inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none"></div>
      <div className="fixed left-0 right-0 top-0 -z-10 m-auto h-[500px] w-[500px] rounded-full bg-red-700 opacity-10 blur-[150px] pointer-events-none"></div>

      {/* --- SECTION 1 : ACCROCHE (HERO) --- */}
      <section className="relative z-10 flex flex-col items-center text-center max-w-6xl mx-auto px-6 pt-20 pb-20 md:pt-32 md:pb-24">
        
        {/* Badge Gratuité */}
        <div className="mb-6 px-4 py-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-black uppercase tracking-widest animate-bounce">
          ✨ 100% Gratuit pour tous
        </div>

        <div className="relative mb-8">
          <div className="absolute inset-0 blur-3xl bg-red-600/20 rounded-full scale-150 animate-pulse pointer-events-none"></div>
          <img
            src="/dnd-logo.png"
            alt="D&D 5e Logo"
            className="relative w-112 md:w-160 object-contain drop-shadow-[0_10px_30px_rgba(220,38,38,0.4)]"
          />
        </div>

        <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-400 tracking-tight mb-6">
          D&D <span className="text-red-600 drop-shadow-sm">Compagnon</span>
        </h1>
        
        <p className="text-xl md:text-2xl text-slate-400 mb-12 max-w-3xl font-medium leading-relaxed">
          Le Virtual Tabletop (VTT) <span className="text-white font-bold">automatisé</span> qui redonne vie à vos soirées de jeu de rôle.
        </p>

        <Link 
          href="/login"
          className="group relative inline-flex items-center justify-center px-10 py-5 font-black text-white transition-all duration-300 bg-red-700 rounded-xl hover:bg-red-600 hover:scale-105 active:scale-95 shadow-[0_0_40px_rgba(220,38,38,0.3)]"
        >
          <div className="absolute -inset-1 rounded-xl blur-md opacity-40 group-hover:opacity-80 transition duration-300 bg-gradient-to-r from-red-600 to-orange-500"></div>
          <span className="relative flex items-center gap-3 text-lg tracking-widest uppercase">
            Entrer dans la Taverne 
            <span className="group-hover:translate-x-2 transition-transform duration-300">➔</span>
          </span>
        </Link>
      </section>

      {/* --- SECTION 2 : DÉMO VISUELLE --- */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 mb-24">
        <div className="rounded-2xl border border-slate-700 bg-slate-900/50 p-2 shadow-2xl overflow-hidden backdrop-blur-sm">
          <div className="bg-slate-800 rounded-t-lg p-2 flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
          </div>
          <img 
            src="/sort.gif" 
            alt="Démonstration des sorts" 
            className="w-full h-auto opacity-90 rounded-b-lg"
          />
          <div className="p-4 text-center">
            <p className="text-slate-400 text-sm italic italic">Les mathématiques au service de vos lancers de sorts : sélectionnez la zone, le moteur s'occupe du reste.</p>
          </div>
          <img 
            src="/player_tab.png" 
            alt="Démonstration des sorts" 
            className="w-full h-auto opacity-90 rounded-b-lg"
          />
          <div className="p-4 text-center">
            <p className="text-slate-400 text-sm italic italic">Affichage de la page du joueur.</p>
          </div>
          <img 
            src="/screen_heros_lance_sort.png" 
            alt="Démonstration des sorts" 
            className="w-full h-auto opacity-90 rounded-b-lg"
          />
          <div className="p-4 text-center">
            <p className="text-slate-400 text-sm italic italic">Lancement d'un sort par le joueur.</p>
          </div>
          
        </div>
      </section>

      {/* --- SECTION 3 : LES DEUX FACETTES DU JEU --- */}
      <section className="relative z-10 py-24 bg-slate-900/40 border-y border-slate-800">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-12">
          
          {/* Côté Joueurs */}
          <div className="flex flex-col">
            <div className="w-16 h-16 bg-blue-600/20 rounded-2xl flex items-center justify-center text-3xl mb-6 border border-blue-500/30">👤</div>
            <h2 className="text-3xl font-black text-white mb-4 uppercase tracking-tighter">Côté Aventurier</h2>
            <ul className="space-y-4 text-slate-400">
              <li className="flex gap-3"><span className="text-blue-500">●</span> Création guidée de personnage niveau 1 à 20.</li>
              <li className="flex gap-3"><span className="text-blue-500">●</span> Lancer de dés et calcul des dégâts en un clic.</li>
              <li className="flex gap-3"><span className="text-blue-500">●</span> Inventaire interactif et gestion automatique du poids.</li>
              <li className="flex gap-3"><span className="text-blue-500">●</span> Grimoire complet avec filtres de sorts par classe.</li>
            </ul>
          </div>

          {/* Côté MD */}
          <div className="flex flex-col">
            <div className="w-16 h-16 bg-red-600/20 rounded-2xl flex items-center justify-center text-3xl mb-6 border border-red-500/30">👺</div>
            <h2 className="text-3xl font-black text-white mb-4 uppercase tracking-tighter">Côté Maître du Donjon</h2>
            <ul className="space-y-4 text-slate-400">
              <li className="flex gap-3"><span className="text-red-500">●</span> Explorateur de cartes intelligent avec prévisualisation.</li>
              <li className="flex gap-3"><span className="text-red-500">●</span> Brouillard de guerre dynamique et synchronisé.</li>
              <li className="flex gap-3"><span className="text-red-500">●</span> Bestiaire SRD complet + création de monstres personnalisés.</li>
              <li className="flex gap-3"><span className="text-red-500">●</span> Timeline de combat automatisée avec gestion des tours.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* --- SECTION 4 : RÈGLES ET CONTENU --- */}
      <section className="relative z-10 py-24 text-center">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-4xl font-black text-white mb-8">Liberté Totale</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800 shadow-xl">
              <h3 className="text-white font-bold text-xl mb-2">Standard SRD 5.1</h3>
              <p className="text-slate-400 text-sm">Tous les sorts, objets et monstres officiels sont déjà intégrés et prêts à l'emploi.</p>
            </div>
            <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800 shadow-xl hover:border-orange-500/30 transition-colors">
              <h3 className="text-orange-400 font-bold text-xl mb-2">100% Homebrew</h3>
              <p className="text-slate-400 text-sm">Créez vos propres objets légendaires et vos sorts uniques grâce à notre éditeur flexible.</p>
            </div>
          </div>
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="relative z-10 border-t border-slate-800 bg-slate-950 pt-16 pb-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-8">
          
          <div className="flex flex-col items-center gap-2">
            <img src="/dnd-logo.png" alt="Logo" className="w-32 opacity-50 grayscale" />
            <p className="text-slate-500 text-xs uppercase tracking-[0.2em] font-black">L'aventure vous attend</p>
          </div>

          <div className="text-center space-y-4 max-w-2xl">
            <p className="text-slate-500 text-xs leading-relaxed">
              D&D Compagnon est un outil communautaire indépendant. Ce projet utilise des données du System Reference Document (SRD) 5.1 sous licence OGL.
            </p>
            <div className="inline-block px-4 py-2 bg-slate-900 rounded-lg border border-slate-800">
               <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                 🤖 Note : Ce projet a été développé en collaboration avec une intelligence artificielle pour optimiser le code et l'expérience de jeu.
               </p>
            </div>
          </div>

          <p className="text-slate-600 text-[10px] mt-4">
            © {new Date().getFullYear()} D&D Compagnon | Entièrement gratuit, pour la passion du jeu.
          </p>
        </div>
      </footer>
    </main>
  );
}