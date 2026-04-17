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
  characters
}: any) {
  return (
    <nav className={`h-full w-full md:w-64 bg-slate-900 border-r border-purple-900/30 p-4 flex flex-col gap-2 overflow-y-auto ${campaign?.in_combat ? 'pt-28' : ''}`}>
      <h2 className="text-xs font-black text-purple-500 uppercase tracking-widest mb-4">Maîtrise</h2>
      <a href="/dashboard" className="text-center px-4 py-3 mb-4 rounded-lg font-black bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors shadow-lg">
        🏠 Retour à l'Auberge
      </a>
      <button onClick={() => setActiveTab("campaign")} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "campaign" ? "bg-purple-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🏰 Table de Jeu</button>
      <button onClick={() => { setActiveTab("monsters"); setSearchResults([]); }} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "monsters" ? "bg-red-800 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🐉 Bestiaire</button>
      <button onClick={() => { setActiveTab("compendium"); setSearchResults([]); }} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "compendium" ? "bg-amber-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🛡️ Armurerie</button>
      <button onClick={() => { setActiveTab("grimoire"); setSearchResults([]); }} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "grimoire" ? "bg-fuchsia-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>📖 Grimoire</button>
      <button onClick={() => setActiveTab("stash")} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "stash" ? "bg-yellow-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>📦 Coffre</button>
      <button onClick={() => setActiveTab("map")} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "map" ? "bg-blue-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🗺️ Carte</button>

      <h2 className="text-xs font-black text-slate-500 uppercase tracking-widest mt-8 mb-4">Joueurs</h2>
      {characters.map((char: any) => (
        <button key={char.id} onClick={() => setActiveTab(char.id)} className={`text-left px-4 py-3 rounded-lg font-bold transition-all flex justify-between items-center ${activeTab === char.id ? "bg-red-900/40 border border-red-500 text-red-200" : "hover:bg-slate-800 text-slate-400"} ${char.is_absent ? "opacity-50" : ""}`}>
          <span className="truncate">{char.is_absent ? '💤 ' : ''}{char.name}</span>
          <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded">Niv {char.level}</span>
        </button>
      ))}
    </nav>
  );
}