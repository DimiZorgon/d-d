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
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-green-700 font-serif";
  if (r.includes("very rare") || r.includes("très rare")) return "text-amber-600 font-serif";
  if (r.includes("rare")) return "text-amber-700 font-serif font-bold";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-red-800 font-serif font-black drop-shadow-[0_0_10px_rgba(153,27,27,0.3)] uppercase tracking-tighter";
  return "text-stone-500 font-serif italic"; // Commun / Gris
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
      <h1 className={`text-4xl font-black mb-8 border-b-2 pb-4 font-serif uppercase tracking-tight ${activeTab === 'compendium' ? 'text-amber-600 border-stone-800' : 'text-red-700 border-stone-800'}`}>
        {activeTab === 'compendium' ? "Armurerie du Monde" : "Bibliothèque des Arcanes"}
      </h1>
      
      {activeTab === 'compendium' && (
        <div className="mb-8">
          <button data-testid="btn-tabgrimoirecompendium-1" 
            onClick={() => setShowItemCreator(!showItemCreator)}
            className="mb-6 w-full py-3 bg-stone-800 border border-stone-700 hover:border-amber-900/50 text-stone-300 font-black rounded-xl shadow-lg transition-all active:scale-95 uppercase tracking-widest text-xs"
          >
            {showItemCreator ? "✖ Fermer l'Atelier" : "➕ Forger un nouvel objet"}
          </button>

          {showItemCreator && (
            <form data-testid="form-tabgrimoirecompendium-20" onSubmit={handleCreateCustomItem} className="bg-stone-900 border border-stone-800 p-8 rounded-2xl space-y-6 animate-in zoom-in-95 shadow-[0_0_50px_rgba(0,0,0,0.4)] mb-10">
              
              {/* Ligne 1 : Nom et Type */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-stone-950 pb-6">
                <div className="md:col-span-2">
                  <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Nom de l'objet *</label>
                  <input data-testid="input-tabgrimoirecompendium-4" required value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-50 focus:border-amber-900/50 outline-none shadow-inner font-serif" />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Catégorie</label>
                  <select data-testid="select-tabgrimoirecompendium-14" value={newItem.type} onChange={e => setNewItem({...newItem, type: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner">
                    <option value="Weapon">Arme</option>
                    <option value="Armor">Armure</option>
                    <option value="Potion">Potion</option>
                    <option value="Magic Item">Objet Magique</option>
                    <option value="Adventuring Gear">Équipement</option>
                  </select>
                </div>
              </div>

              {/* Ligne 2 : Type de ciblage (AoE) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-stone-950 pb-6">
                <div>
                  <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Ciblage</label>
                  <select data-testid="select-tabgrimoirecompendium-15" value={newItem.attackType} onChange={e => setNewItem({...newItem, attackType: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner">
                    <option value="single">Unique (Cliquer sur cible)</option>
                    <option value="circle">Zone : Cercle / Sphère</option>
                    <option value="cone">Zone : Cône</option>
                    <option value="line">Zone : Ligne</option>
                  </select>
                </div>
                {newItem.attackType !== 'single' && (
                  <div>
                    <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Rayon (ft)</label>
                    <input data-testid="input-tabgrimoirecompendium-5" type="number" value={newItem.aoeSize} onChange={e => setNewItem({...newItem, aoeSize: Number(e.target.value)})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-50 outline-none shadow-inner" />
                  </div>
                )}
              </div>

              {/* Ligne 3 : Stats (Rareté, Prix, Poids, CA, Portée) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div>
                  <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Rareté</label>
                  <select data-testid="select-tabgrimoirecompendium-16" value={newItem.rarity} onChange={e => setNewItem({...newItem, rarity: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner">
                    <option value="Common">Commun</option>
                    <option value="Uncommon">Peu Commun</option>
                    <option value="Rare">Rare</option>
                    <option value="Very Rare">Très Rare</option>
                    <option value="Legendary">Légendaire</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-amber-600 font-black mb-2 block uppercase tracking-widest font-serif">Prix (PO)</label>
                  <input data-testid="input-tabgrimoirecompendium-6" type="number" value={newItem.price || ''} onChange={e => setNewItem({...newItem, price: Number(e.target.value)})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-100 outline-none shadow-inner" />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Poids (lb)</label>
                  <input data-testid="input-tabgrimoirecompendium-7" type="number" step="0.1" value={newItem.weight || ''} onChange={e => setNewItem({...newItem, weight: Number(e.target.value)})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner" />
                </div>
                
                {newItem.type === "Armor" && (
                  <div>
                    <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">CA</label>
                    <input data-testid="input-tabgrimoirecompendium-8" type="number" value={newItem.armorClass || ''} onChange={e => setNewItem({...newItem, armorClass: Number(e.target.value)})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-50 outline-none shadow-inner" />
                  </div>
                )}
                {newItem.type === "Weapon" && (
                  <div>
                    <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Portée</label>
                    <input data-testid="input-tabgrimoirecompendium-9" placeholder="Ex: 20/60" value={newItem.range} onChange={e => setNewItem({...newItem, range: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner" />
                  </div>
                )}
              </div>

              {/* Ligne 4 : Dégâts et Soins */}
              {(newItem.type === "Weapon" || newItem.type === "Magic Item" || newItem.type === "Potion") && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-stone-950 pt-6">
                  <div>
                    <label className="text-[10px] text-red-700 font-black mb-2 block uppercase tracking-widest font-serif">Dégâts (ex: 2d6)</label>
                    <input data-testid="input-tabgrimoirecompendium-10" placeholder="Laissez vide si aucun" value={newItem.damage} onChange={e => setNewItem({...newItem, damage: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-50 focus:border-red-900/50 outline-none shadow-inner" />
                  </div>
                  <div>
                    <label className="text-[10px] text-red-700 font-black mb-2 block uppercase tracking-widest font-serif">Type Dégâts</label>
                    <select data-testid="select-tabgrimoirecompendium-17" value={newItem.damageType} onChange={e => setNewItem({...newItem, damageType: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 outline-none shadow-inner">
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
                    <label className="text-[10px] text-green-700 font-black mb-2 block uppercase tracking-widest font-serif">Soins (ex: 1d8+2)</label>
                    <input data-testid="input-tabgrimoirecompendium-11" placeholder="Laissez vide si aucun" value={newItem.healing} onChange={e => setNewItem({...newItem, healing: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-amber-50 focus:border-green-900/50 outline-none shadow-inner" />
                  </div>
                </div>
              )}

              {(newItem.type === "Magic Item" || newItem.type === "Adventuring Gear" || newItem.type === "Potion") && (
                <div className="flex items-center gap-3 py-2">
                  <input data-testid="input-tabgrimoirecompendium-12" type="checkbox" id="consumable" checked={newItem.isConsumable} onChange={e => setNewItem({...newItem, isConsumable: e.target.checked})} className="w-4 h-4 cursor-pointer accent-red-900" />
                  <label htmlFor="consumable" className="text-sm text-stone-400 font-serif italic cursor-pointer">Cet objet est à usage unique (disparaît après utilisation)</label>
                </div>
              )}

              <div>
                <label className="text-[10px] text-stone-500 font-black mb-2 block uppercase tracking-widest font-serif">Description de l'artefact</label>
                <textarea placeholder="Racontez l'histoire et les effets de cet objet..." value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} className="w-full bg-stone-950 border border-stone-800 p-3 rounded-xl text-stone-300 h-28 focus:border-amber-900/50 outline-none custom-scrollbar font-serif italic shadow-inner" />
              </div>
              <button data-testid="btn-tabgrimoirecompendium-2" type="submit" className="w-full bg-red-900 border border-red-950 hover:bg-red-800 py-4 rounded-xl font-black text-amber-50 shadow-2xl transition-all active:scale-95 uppercase tracking-[0.2em] text-sm">
                ⚒️ FORGER L'OBJET
              </button>
            </form>
          )}
        </div>
      )}
      
      <form data-testid="form-tabgrimoirecompendium-21" onSubmit={handleSearch} className="flex flex-col gap-2 mb-10">
        <div className="flex gap-2">
          <input data-testid="input-tabgrimoirecompendium-13" type="text" placeholder="Rechercher par nom..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-stone-950 border border-stone-800 rounded-xl px-5 py-4 focus:outline-none focus:border-red-900/50 text-stone-300 shadow-inner font-serif" />
          <button data-testid="btn-tabgrimoirecompendium-3" type="submit" disabled={isSearching} className="px-8 py-4 rounded-xl font-black bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 uppercase tracking-widest text-xs transition-all shadow-xl">
            Chercher
          </button>
        </div>
        {activeTab === 'grimoire' && (
          <div className="flex gap-3 mt-3">
            <select data-testid="select-tabgrimoirecompendium-18" value={spellLevelFilter} onChange={e => setSpellLevelFilter(e.target.value)} className="bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-xs text-stone-400 focus:outline-none focus:border-amber-900/50">
              <option value="all">Tous niveaux</option>
              {[0,1,2,3,4,5,6,7,8,9].map(lvl => <option key={lvl} value={lvl}>{lvl === 0 ? 'Tour de magie (0)' : `Niveau ${lvl}`}</option>)}
            </select>
            <select data-testid="select-tabgrimoirecompendium-19" value={spellClassFilter} onChange={e => setSpellClassFilter(e.target.value)} className="bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-xs text-stone-400 focus:outline-none focus:border-amber-900/50">
              <option value="all">Toutes classes</option>
              {['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard'].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
      </form>
      
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-stone-500 italic font-serif">La bibliothèque est vide...</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res;
          
          let descText = "Équipement de voyageur";
          const descSource = data.desc || data.description;
          if (Array.isArray(descSource) && descSource.length > 0) {
            descText = descSource.join(' ');
          } else if (typeof descSource === 'string' && descSource.trim() !== '') {
            descText = descSource;
          } else {
            if (data.damage?.damage_dice) descText = `Frappe : ${data.damage.damage_dice} (${data.damage.damage_type?.name || ''})`;
            else if (data.armor_class) descText = `Protection : CA ${data.armor_class.base}`;
          }

          return (
            <div key={res.id} onClick={() => setSelectedDetail(res)} className="bg-stone-900/80 p-5 rounded-2xl border border-stone-800 flex justify-between items-center cursor-pointer hover:border-amber-900/50 transition-all group shadow-md hover:shadow-lg backdrop-blur-sm" data-testid={`div-set-selected-detail-${res.id || res.name || Math.random().toString(36).substring(7)}`}>
              <div className="flex-1 min-w-0">
                <h3 className={`text-xl font-bold font-serif group-hover:text-amber-50 truncate transition-colors ${activeTab === 'compendium' ? getRarityColor(data.rarity?.name || res.rarity) : 'text-amber-100'}`}>
                  {res.name}
                </h3>
                <div className="text-[10px] font-black uppercase tracking-widest text-stone-500 mt-1.5 flex gap-4">
                  {activeTab === 'compendium' ? (
                    <><span>⚖️ {data.weight || 0} lb</span>{data.cost && <span className="text-amber-600">💰 {data.cost.quantity} {data.cost.unit}</span>}</>
                  ) : (
                    <span>🔮 Niveau: {data.level} | {data.casting_time}</span>
                  )}
                </div>
                <div className="text-xs text-stone-600 mt-2.5 truncate font-serif italic leading-relaxed">{descText}</div>
              </div>
              <span className="text-stone-600 group-hover:text-amber-600 font-black pl-5 shrink-0 transition-colors">➔</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}