/**
 * @file SearchTab.tsx
 * Panneau de recherche permettant d'interroger la base de données (Compendium et Grimoire).
 */
import React from "react";

/**
 * Traduit un mot de rareté (Rare, Uncommon...) en une classe de couleur Tailwind.
 *
 * @param rarity - Chaîne de caractères définissant la rareté.
 * @returns La classe utilitaire Tailwind de couleur texte.
 */
const getRarityColor = (rarity: string) => {
  const r = rarity?.toLowerCase() || "";
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-emerald-400";
  if (r.includes("very rare") || r.includes("très rare")) return "text-purple-400";
  if (r.includes("rare")) return "text-blue-400";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-orange-500 font-black drop-shadow-[0_0_5px_rgba(249,115,22,0.5)]";
  return "text-slate-300"; // Commun / Défaut
};

/**
 * Interface d'interrogation de bibliothèque pour épingler/trouver des sorts et objets de l'univers.
 *
 * @param props.activeTab - Le nom de l'onglet courant ("compendium", "grimoire").
 * @param props.characterClass - La classe du personnage en court.
 * @param props.handleSearch - Fonction gérant la soumission du filtre de recherche textuel.
 * @param props.searchTerm - Terme de recherche actuel tapé par le joueur.
 * @param props.setSearchTerm - Fonction pour forcer le texte de recherche.
 * @param props.isSearching - Vrai si une recherche serveur est en cours de communication.
 * @param props.spellLevelFilter - Niveau du sort choisi pour filtrage (ex: "1" ou "all").
 * @param props.setSpellLevelFilter - Setter du filtre de niveau.
 * @param props.searchResults - Liste des entités renvoyées correspondantes à la recherche.
 * @param props.setSelectedDetail - Permet d'ouvrir le modal de détails complets.
 * @param props.handleAddSpellFromGrimoire - Fonction d'ajout direct au grimoire joueur si tour de magie.
 * @returns Le panneau de recherche.
 */
export default function SearchTab({
  activeTab, characterClass, handleSearch, searchTerm, setSearchTerm,
  isSearching, spellLevelFilter, setSpellLevelFilter, searchResults, setSelectedDetail,
  handleAddSpellFromGrimoire 
}: any) {
  return (
    <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
      <h2 className={`text-2xl font-bold mb-2 ${activeTab === 'compendium' ? 'text-amber-500' : 'text-purple-500'}`}>
        {activeTab === 'compendium' ? "L'Armurerie" : `Bibliothèque ${characterClass ? `(${characterClass})` : '(Chargement...)'}`}
      </h2>
      <form onSubmit={handleSearch} className="flex flex-col gap-2 mb-8 mt-4">
        <div className="flex gap-2">
          <input type="text" placeholder="Rechercher..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none text-slate-200" />
          <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors">{isSearching ? '...' : 'Chercher'}</button>
        </div>
        {activeTab === 'grimoire' && (
          <div className="flex gap-2 mt-2">
            <select value={spellLevelFilter} onChange={e => setSpellLevelFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-300 focus:outline-none">
              <option value="all">Tous niveaux</option>
              {[0,1,2,3,4,5,6,7,8,9].map(lvl => <option key={lvl} value={lvl}>{lvl === 0 ? 'Tour de magie (0)' : `Niveau ${lvl}`}</option>)}
            </select>
          </div>
        )}
      </form>
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400 text-center">Aucun résultat trouvé.</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res;
          
          let descText = "";
          if (data.desc && data.desc.length > 0) descText = data.desc[0];
          else if (data.description && data.description.length > 0) descText = data.description[0];
          else if (data.damage?.damage_dice) descText = `Arme : ${data.damage.damage_dice} dégâts`;
          else if (data.armor_class) descText = `Armure : CA ${data.armor_class.base}`;
          else descText = "Équipement standard";

          return (
            <div key={res.id} className="bg-slate-700 p-4 rounded-lg border border-slate-600 flex justify-between items-center cursor-pointer hover:border-slate-400 transition-colors" onClick={() => setSelectedDetail(res)}>
              <div>
                <h3 className={`text-lg font-bold ${activeTab === 'compendium' ? getRarityColor(data.rarity?.name || res.rarity) : 'text-white'}`}>
                  {res.name}
                </h3>
                <div className="text-xs font-mono text-slate-300 mt-1">
                  {activeTab === 'compendium' ? `Poids: ${data.weight || 0} lb` : `Niveau: ${data.level} | ${data.casting_time}`}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 line-clamp-1 italic pr-4">{descText}</div>
              </div>
              
              <div className="flex items-center gap-3 shrink-0">
                {/* LE  BOUTON : Uniquement pour les sorts de niveau 0 */}
                {activeTab === 'grimoire' && data.level === 0 && (
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation(); // Empêche d'ouvrir les détails quand on clique sur le bouton
                      handleAddSpellFromGrimoire(res); 
                    }}
                    className="bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-3 py-1.5 rounded shadow transition-all active:scale-95"
                  >
                    ✨ Apprendre
                  </button>
                )}
                <span className="text-slate-400 text-sm">ℹ️ Détails</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}