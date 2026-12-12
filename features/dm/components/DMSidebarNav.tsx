/**
 * @file DMSidebarNav.tsx
 * Menu de navigation vertical du Maître de Jeu (MD) contrôlant les vues (Campagne, Joueurs, etc.).
 */
import React from "react";

/**
 * La Navbar principale de l'interface MD.
 *
 * @param props.campaign - Accès à la présence de combat en cours pour colorer l'UI.
 * @param props.activeTab - L'onglet courant affiché (campagne, joueurs, grimoire...).
 * @param props.setActiveTab - Déclencheur pour permuter l'écran du centre.
 * @param props.setSearchResults - Flush la recherche globale.
 * @param props.characters - La liste des joueurs pour compter qui est absent/présent.
 * @returns Barre de navigation avec alertes visuelles de combat.
 */
export default function DMSidebarNav({
  campaign,
  activeTab,
  setActiveTab,
  setSearchResults,
  characters,
  isNavOpen,
  setIsNavOpen
}: any) {
  const selectTab = (tab: string, resetSearch = false) => {
    setActiveTab(tab);
    if (resetSearch) setSearchResults([]);
    if (window.innerWidth < 1024) setIsNavOpen(false);
  };

  return (
    <nav className={`h-full w-full md:w-64 bg-stone-900 border-r border-stone-800 p-4 flex flex-col gap-2 overflow-y-auto ${campaign?.in_combat ? 'pt-28' : ''} shadow-2xl`}>
      <div className="flex items-center justify-between mb-4 border-b border-stone-800 pb-2">
        <h2 className="text-xs font-black text-red-700 uppercase tracking-[0.2em] font-serif">Maîtrise</h2>
        <button data-testid="btn-dmsidebarnav-1" onClick={() => setIsNavOpen(false)} className="text-stone-400 hover:text-red-500 font-black text-xs uppercase tracking-widest transition-colors">
          × Fermer
        </button>
      </div>
      <a href="/dashboard" className="text-center px-4 py-3 mb-4 rounded-lg font-black bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-all shadow-lg active:scale-95 uppercase text-xs tracking-widest">
        🏠 Retour à l&apos;Auberge
      </a>
      <button data-testid="btn-dmsidebarnav-2" onClick={() => selectTab("campaign")} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "campaign" ? "bg-red-900 border border-red-950 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)]" : "hover:bg-stone-800 text-stone-400"}`}>🏰 Table de Jeu</button>
      <button data-testid="btn-dmsidebarnav-3" onClick={() => selectTab("monsters", true)} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "monsters" ? "bg-red-800 border border-red-950 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)]" : "hover:bg-stone-800 text-stone-400"}`}>🐉 Bestiaire</button>
      <button data-testid="btn-dmsidebarnav-4" onClick={() => selectTab("compendium", true)} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "compendium" ? "bg-stone-700 border border-stone-800 text-amber-50 shadow-inner" : "hover:bg-stone-800 text-stone-400"}`}>🛡️ Armurerie</button>
      <button data-testid="btn-dmsidebarnav-5" onClick={() => selectTab("grimoire", true)} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "grimoire" ? "bg-red-900 border border-red-950 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)]" : "hover:bg-stone-800 text-stone-400"}`}>📖 Grimoire</button>
      <button data-testid="btn-dmsidebarnav-6" onClick={() => selectTab("stash")} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "stash" ? "bg-amber-700 border border-amber-900 text-amber-50 shadow-[0_0_10px_rgba(180,83,9,0.3)]" : "hover:bg-stone-800 text-stone-400"}`}>📦 Coffre</button>
      <button data-testid="btn-dmsidebarnav-7" onClick={() => selectTab("npc")} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "npc" ? "bg-stone-700 border border-amber-700/50 text-amber-50 shadow-inner" : "hover:bg-stone-800 text-stone-400"}`}>🎭 Personnages (PNJ)</button>
      <button data-testid="btn-dmsidebarnav-8" onClick={() => selectTab("map")} className={`text-left px-4 py-2 rounded-lg font-black font-serif transition-all uppercase text-[11px] tracking-widest ${activeTab === "map" ? "bg-stone-800 border border-stone-700 text-amber-50 shadow-inner" : "hover:bg-stone-800 text-stone-400"}`}>🗺️ Carte</button>

      <h2 className="text-xs font-black text-stone-500 uppercase tracking-[0.2em] mt-8 mb-4 font-serif border-b border-stone-800 pb-2">Joueurs</h2>
      {characters.map((char: any) => (
        <button data-testid={`btn-char-${char.id}`}  key={char.id} onClick={() => selectTab(char.id)} className={`text-left px-4 py-3 rounded-lg font-bold transition-all flex justify-between items-center ${activeTab === char.id ? "bg-stone-800 border border-amber-900/50 text-amber-100 shadow-lg" : "hover:bg-stone-800 text-stone-500"} ${char.is_absent ? "opacity-40 grayscale" : ""}`}>
          <span className="truncate font-serif">{char.is_absent ? '💤 ' : ''}{char.name}</span>
          <span className="text-[10px] bg-stone-950 border border-stone-800 px-1.5 py-0.5 rounded shadow-inner text-stone-400">Niv {char.level}</span>
        </button>
      ))}
    </nav>
  );
}