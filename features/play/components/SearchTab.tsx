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
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-green-500 font-bold";
  if (r.includes("very rare") || r.includes("très rare")) return "text-red-400 font-black";
  if (r.includes("rare")) return "text-amber-400 font-bold";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-amber-500 font-black drop-shadow-[0_0_5px_rgba(217,119,6,0.5)]";
  return "text-stone-300"; // Commun / Défaut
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
    <div className="bg-stone-900/90 p-6 rounded-xl shadow-2xl border border-stone-800 h-fit animate-in fade-in backdrop-blur-md">
      <h2 className={`text-2xl font-black font-serif mb-2 ${activeTab === 'compendium' ? 'text-amber-500' : 'text-red-700'}`}>
        {activeTab === 'compendium' ? "L'Armurerie" : `Bibliothèque ${characterClass ? `(${characterClass})` : '(Chargement...)'}`}
      </h2>
      <form data-testid="form-searchtab-5" onSubmit={handleSearch} className="flex flex-col gap-2 mb-8 mt-4">
        <div className="flex gap-2">
          <input data-testid="input-searchtab-3" type="text" placeholder="Rechercher..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-stone-950 border border-stone-800 rounded-lg px-4 py-3 focus:outline-none text-stone-300 placeholder-stone-600 shadow-inner" />
          <button data-testid="btn-searchtab-1" type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-black bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 transition-all shadow-lg uppercase text-xs tracking-widest">{isSearching ? '...' : 'Chercher'}</button>
        </div>
        {activeTab === 'grimoire' && (
          <div className="flex gap-2 mt-2">
            <select data-testid="select-searchtab-4" value={spellLevelFilter} onChange={e => setSpellLevelFilter(e.target.value)} className="bg-stone-950 border border-stone-800 rounded p-2 text-sm text-stone-400 focus:outline-none shadow-inner">
              <option value="all">Tous niveaux</option>
              {[0,1,2,3,4,5,6,7,8,9].map(lvl => <option key={lvl} value={lvl}>{lvl === 0 ? 'Tour de magie (0)' : `Niveau ${lvl}`}</option>)}
            </select>
          </div>
        )}
      </form>
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-stone-500 italic font-serif text-center">Aucun résultat trouvé.</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res;
          
          let descText = "";
          if (data.desc && data.desc.length > 0) descText = data.desc[0];
          else if (data.description && data.description.length > 0) descText = data.description[0];
          else if (data.damage?.damage_dice) descText = `Arme : ${data.damage.damage_dice} dégâts`;
          else if (data.armor_class) descText = `Armure : CA ${data.armor_class.base}`;
          else descText = "Équipement standard";

          return (
            <div key={res.id} className="bg-stone-950/40 p-4 rounded-lg border border-stone-800 shadow-inner flex justify-between items-center cursor-pointer hover:border-amber-700/50 transition-all" onClick={() => setSelectedDetail(res)} data-testid={`div-set-selected-detail-${res.id || res.name || Math.random().toString(36).substring(7)}`}>
              <div>
                <h3 className={`text-lg font-bold font-serif ${activeTab === 'compendium' ? getRarityColor(data.rarity?.name || res.rarity) : 'text-amber-100'}`}>
                  {res.name}
                </h3>
                <div className="text-xs font-mono text-stone-400 mt-1">
                  {activeTab === 'compendium' ? `Poids: ${data.weight || 0} lb` : `Niveau: ${data.level} | ${data.casting_time}`}
                </div>
                <div className="text-[11px] text-stone-500 mt-1 line-clamp-1 italic pr-4">{descText}</div>
              </div>
              
              <div className="flex items-center gap-3 shrink-0">
                {/* LE  BOUTON : Uniquement pour les sorts de niveau 0 */}
                {activeTab === 'grimoire' && data.level === 0 && (
                  <button data-testid="btn-searchtab-2" 
                    onClick={(e) => { 
                      e.stopPropagation(); // Empêche d'ouvrir les détails quand on clique sur le bouton
                      handleAddSpellFromGrimoire(res); 
                    }}
                    className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)] text-xs font-black px-3 py-1.5 rounded transition-all active:scale-95 uppercase tracking-widest"
                  >
                    ✨ Apprendre
                  </button>
                )}
                <span className="text-stone-400 text-sm font-bold">ℹ️ Détails</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
