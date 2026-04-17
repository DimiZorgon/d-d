/**
 * @file TabGrimoireCompendium.tsx
 * L'interface d'administration globale du compendium et du grimoire pour le Maître du jeu.
 */
import React from "react";


/**
 * Relie la gravité de la rareté du loot à des couleurs Tailwind pour l'interface de contrôle MD.
 *
 * @param rarity - Rareté SRD pure (ex "Legendary").
 * @returns La classe CSS de coloration.
 */
const getRarityColor = (rarity: string) => {
  const r = rarity?.toLowerCase() || "";
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-emerald-400";
  if (r.includes("very rare") || r.includes("très rare")) return "text-purple-400";
  if (r.includes("rare")) return "text-blue-400";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-orange-500 font-black drop-shadow-[0_0_5px_rgba(249,115,22,0.5)]";
  return "text-slate-400"; // Commun / Gris
};


/**
 * Module d'interface dédié au MD permettant de lire, rechercher, créer et assigner des objets et des sorts.
 *
 * @param props.activeTab - Le menu de navigation sélectionné par le MD.
 * @param props.showItemCreator - Affichage ou non de la modale d'édition d'objet personnalisé.
 * @param props.setShowItemCreator - Setter du modal de l'item creator.
 * @param props.handleCreateCustomItem - Commande postant un nouvel objet dans la DB de la campagne courante.
 * @param props.newItem - Objet local de brouillon pour le formulaire.
 * @param props.setNewItem - Mise à jour du brouillon de l'item form.
 * @param props.handleSearch - Exécution du fetch vers Supabase pour requêter les objets globaux.
 * @param props.searchTerm - Boite de texte pour la recherche MD.
 * @param props.setSearchTerm - Moteur de setter du texte de recherche.
 * @param props.isSearching - Drapeau de blocage en chargement (API busy).
 * @param props.spellLevelFilter - Niveau du sort choisi.
 * @param props.setSpellLevelFilter - Setter du niveau de sort.
 * @param props.searchResults - La pile des objets à l'écran.
 * @param props.setSelectedDetail - Éclate la fiche technique d'un objet MD au centre de l'écran.
 * @returns Composant de liste et gestion des bases de données de lore.
 */
export default function TabGrimoireCompendium({
  activeTab,
  showItemCreator,
  setShowItemCreator,
  handleCreateCustomItem,
  newItem,
  setNewItem,
  handleSearch,
  searchTerm,
  setSearchTerm,
  isSearching,
  spellLevelFilter,
  setSpellLevelFilter,
  spellClassFilter,
  setSpellClassFilter,
  searchResults,
  setSelectedDetail
}: any) {
  return (
    <div className="max-w-4xl animate-in fade-in">
      <h1 className={`text-4xl font-black mb-8 border-b pb-4 ${activeTab === 'compendium' ? 'text-amber-500 border-amber-900/50' : 'text-fuchsia-500 border-fuchsia-900/50'}`}>
        {activeTab === 'compendium' ? "Armurerie du Monde" : "Bibliothèque des Arcanes"}
      </h1>
      
      {activeTab === 'compendium' && (
        <div className="mb-8">
          <button 
            onClick={() => setShowItemCreator(!showItemCreator)}
            className="mb-4 w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg shadow-lg transition-colors"
          >
            {showItemCreator ? "✖ ANNULER" : "➕ CRÉER UN NOUVEL OBJET"}
          </button>

          {showItemCreator && (
            <form onSubmit={handleCreateCustomItem} className="bg-slate-900 border-2 border-emerald-600/30 p-6 rounded-2xl space-y-4 animate-in zoom-in-95">
              
              {/* Ligne 1 : Nom et Type */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-700 pb-4">
                <div className="md:col-span-2">
                  <label className="text-xs text-emerald-500 font-black mb-1 block uppercase">Nom de l'objet *</label>
                  <input required value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-emerald-500 outline-none" />
                </div>
                <div>
                  <label className="text-xs text-purple-400 font-black mb-1 block uppercase">Type</label>
                  <select value={newItem.type} onChange={e => setNewItem({...newItem, type: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none">
                    <option value="Weapon">Arme</option>
                    <option value="Armor">Armure</option>
                    <option value="Potion">Potion</option>
                    <option value="Magic Item">Objet Magique</option>
                    <option value="Adventuring Gear">Équipement basique</option>
                  </select>
                </div>
              </div>

              {/* Ligne 2 : Type de ciblage (AoE) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-slate-700 pb-4">
                <div>
                  <label className="text-xs text-sky-400 font-black mb-1 block uppercase">Type de ciblage</label>
                  <select value={newItem.attackType} onChange={e => setNewItem({...newItem, attackType: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none">
                    <option value="single">Cible unique (Point & Click)</option>
                    <option value="circle">Zone : Cercle / Sphère</option>
                    <option value="cone">Zone : Cône</option>
                    <option value="line">Zone : Ligne</option>
                  </select>
                </div>
                {newItem.attackType !== 'single' && (
                  <div>
                    <label className="text-xs text-sky-400 font-black mb-1 block uppercase">Taille de la zone (ft)</label>
                    <input type="number" value={newItem.aoeSize} onChange={e => setNewItem({...newItem, aoeSize: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none" />
                  </div>
                )}
              </div>

              {/* Ligne 3 : Stats (Rareté, Prix, Poids, CA, Portée) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs text-slate-400 font-black mb-1 block uppercase">Rareté</label>
                  <select value={newItem.rarity} onChange={e => setNewItem({...newItem, rarity: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none">
                    <option value="Common">Commun</option>
                    <option value="Uncommon">Peu Commun</option>
                    <option value="Rare">Rare</option>
                    <option value="Very Rare">Très Rare</option>
                    <option value="Legendary">Légendaire</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-yellow-500 font-black mb-1 block uppercase">Prix (PO)</label>
                  <input type="number" value={newItem.price || ''} onChange={e => setNewItem({...newItem, price: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 font-black mb-1 block uppercase">Poids (lb)</label>
                  <input type="number" step="0.1" value={newItem.weight || ''} onChange={e => setNewItem({...newItem, weight: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none" />
                </div>
                
                {newItem.type === "Armor" && (
                  <div>
                    <label className="text-xs text-sky-400 font-black mb-1 block uppercase">Classe d'Armure</label>
                    <input type="number" value={newItem.armorClass || ''} onChange={e => setNewItem({...newItem, armorClass: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none" />
                  </div>
                )}
                {newItem.type === "Weapon" && (
                  <div>
                    <label className="text-xs text-sky-400 font-black mb-1 block uppercase">Portée (ft)</label>
                    <input placeholder="Ex: 20/60 (vide = mêlée)" value={newItem.range} onChange={e => setNewItem({...newItem, range: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none" />
                  </div>
                )}
              </div>

              {/* Ligne 4 : Dégâts et Soins */}
              {(newItem.type === "Weapon" || newItem.type === "Magic Item" || newItem.type === "Potion") && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-700 pt-4">
                  <div>
                    <label className="text-xs text-red-500 font-black mb-1 block uppercase">Dégâts (ex: 2d6)</label>
                    <input placeholder="Laissez vide si aucun" value={newItem.damage} onChange={e => setNewItem({...newItem, damage: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-red-500 outline-none" />
                  </div>
                  <div>
                    <label className="text-xs text-red-400 font-black mb-1 block uppercase">Type de Dégâts</label>
                    <select value={newItem.damageType} onChange={e => setNewItem({...newItem, damageType: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white outline-none">
                      <option value="Slashing">Tranchant</option>
                      <option value="Piercing">Perçant</option>
                      <option value="Bludgeoning">Contondant</option>
                      <option value="Fire">Feu</option>
                      <option value="Cold">Froid</option>
                      <option value="Radiant">Radiant</option>
                      <option value="Necrotic">Nécrotique</option>
                      <option value="Force">Force</option>
                      <option value="Poison">Poison</option>
                      <option value="Lightning">Foudre</option>
                      <option value="Thunder">Tonnerre</option>
                      <option value="Acid">Acide</option>
                      <option value="Psychic">Psychique</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-emerald-500 font-black mb-1 block uppercase">Soins (ex: 1d8+2)</label>
                    <input placeholder="Laissez vide si aucun" value={newItem.healing} onChange={e => setNewItem({...newItem, healing: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-emerald-500 outline-none" />
                  </div>
                </div>
              )}

              {(newItem.type === "Magic Item" || newItem.type === "Adventuring Gear" || newItem.type === "Potion") && (
                <div className="flex items-center gap-2 pt-2">
                  <input type="checkbox" id="consumable" checked={newItem.isConsumable} onChange={e => setNewItem({...newItem, isConsumable: e.target.checked})} className="w-4 h-4 cursor-pointer" />
                  <label htmlFor="consumable" className="text-sm text-slate-300 font-bold cursor-pointer">Cet objet est à usage unique (disparaît après utilisation)</label>
                </div>
              )}

              <div>
                <label className="text-xs text-slate-400 font-black mb-1 block uppercase tracking-wider">Description</label>
                <textarea placeholder="Racontez l'histoire et les effets de cet objet..." value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white h-24 focus:border-emerald-500 outline-none custom-scrollbar" />
              </div>
              <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 py-3 rounded-xl font-black text-white shadow-lg transition-all active:scale-95">
                ⚒️ FORGER L'OBJET
              </button>
            </form>
          )}
        </div>
      )}
      
      <form onSubmit={handleSearch} className="flex flex-col gap-2 mb-8">
        <div className="flex gap-2">
          <input type="text" placeholder="Rechercher pour distribuer..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 focus:outline-none focus:border-purple-500 text-slate-200" />
          <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-purple-600 hover:bg-purple-500 text-white">
            Chercher
          </button>
        </div>
        {activeTab === 'grimoire' && (
          <div className="flex gap-2 mt-2">
            <select value={spellLevelFilter} onChange={e => setSpellLevelFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-300 focus:outline-none">
              <option value="all">Tous niveaux</option>
              {[0,1,2,3,4,5,6,7,8,9].map(lvl => <option key={lvl} value={lvl}>{lvl === 0 ? 'Tour de magie (0)' : `Niveau ${lvl}`}</option>)}
            </select>
            <select value={spellClassFilter} onChange={e => setSpellClassFilter(e.target.value)} className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-300 focus:outline-none">
              <option value="all">Toutes classes</option>
              {['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard'].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
      </form>
      
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400">Aucun résultat.</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res;
          
          let descText = "Équipement standard";
          const descSource = data.desc || data.description;
          if (Array.isArray(descSource) && descSource.length > 0) {
            descText = descSource.join(' ');
          } else if (typeof descSource === 'string' && descSource.trim() !== '') {
            descText = descSource;
          } else {
            if (data.damage?.damage_dice) descText = `Arme : ${data.damage.damage_dice} dégâts (${data.damage.damage_type?.name || ''})`;
            else if (data.armor_class) descText = `Armure : CA ${data.armor_class.base}`;
          }

          return (
            <div key={res.id} onClick={() => setSelectedDetail(res)} className="bg-slate-900 p-4 rounded-lg border border-slate-800 flex justify-between items-center cursor-pointer hover:border-purple-500 transition-colors group">
              <div className="flex-1 min-w-0">
                <h3 className={`text-lg font-bold group-hover:text-white truncate ${activeTab === 'compendium' ? getRarityColor(data.rarity?.name || res.rarity) : 'text-slate-300'}`}>
                  {res.name}
                </h3>
                <div className="text-xs font-mono text-slate-500 mt-1 flex gap-3">
                  {activeTab === 'compendium' ? (
                    <><span>⚖️ {data.weight || 0} lb</span>{data.cost && <span className="text-yellow-500">💰 {data.cost.quantity} {data.cost.unit}</span>}</>
                  ) : (
                    <span>Niveau: {data.level} | {data.casting_time}</span>
                  )}
                </div>
                <div className="text-xs text-slate-600 mt-2 truncate">{descText}</div>
              </div>
              <span className="text-slate-500 group-hover:text-purple-400 font-black pl-4 shrink-0">➔</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}