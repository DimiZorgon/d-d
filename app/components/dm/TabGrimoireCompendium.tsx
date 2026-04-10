import React from "react";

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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* NOM */}
                <div>
                  <label className="text-xs text-emerald-500 font-black mb-1 block uppercase tracking-wider">Nom de l'objet *</label>
                  <input placeholder="Ex: Épée de Flammes" required value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-emerald-500 focus:outline-none transition-colors" />
                </div>
                
                {/* PRIX */}
                <div>
                  <label className="text-xs text-yellow-500 font-black mb-1 block uppercase tracking-wider">Prix (en Pièces d'Or) *</label>
                  <input type="number" required placeholder="Ex: 50" value={newItem.price === 0 ? '' : newItem.price} onChange={e => setNewItem({...newItem, price: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-yellow-500 focus:outline-none transition-colors" />
                </div>
                
                {/* POIDS */}
                <div>
                  <label className="text-xs text-slate-400 font-black mb-1 block uppercase tracking-wider">Poids (en lb)</label>
                  <input type="number" step="0.1" placeholder="Ex: 2.5" value={newItem.weight === 0 ? '' : newItem.weight} onChange={e => setNewItem({...newItem, weight: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-blue-500 focus:outline-none transition-colors" />
                </div>
                
                {/* SOIN / EFFET */}
                <div>
                  <label className="text-xs text-red-400 font-black mb-1 block uppercase tracking-wider">Soin de l'objet (Optionnel)</label>
                  <input placeholder="Ex: 1d1+13 (pour rendre 14 PV)" value={newItem.healing} onChange={e => setNewItem({...newItem, healing: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white focus:border-red-500 focus:outline-none transition-colors" />
                </div>
                
              </div>

              {/* DESCRIPTION */}
              <div>
                <label className="text-xs text-slate-400 font-black mb-1 block uppercase tracking-wider">Description</label>
                <textarea placeholder="Racontez l'histoire et les effets de cet objet..." value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} className="w-full bg-slate-950 border border-slate-700 p-3 rounded-lg text-white h-24 focus:border-emerald-500 focus:outline-none transition-colors custom-scrollbar" />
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
        
        {/* Filtres pour le Grimoire */}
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
          // Sécurisation de l'affichage de la description
          let descText = "Aucune description";
          if (Array.isArray(res.description)) {
            descText = res.description.join(' ');
          } else if (typeof res.description === 'string') {
            descText = res.description;
          }

          return (
            <div key={res.id} onClick={() => setSelectedDetail(res)} className="bg-slate-900 p-4 rounded-lg border border-slate-800 flex justify-between items-center cursor-pointer hover:border-purple-500 transition-colors group">
              <div className="flex-1 min-w-0"> {/* Ajout de min-w-0 pour que truncate fonctionne bien */}
                <h3 className="text-lg font-bold text-slate-300 group-hover:text-white truncate">{res.name}</h3>
                <div className="text-xs font-mono text-slate-500 mt-1 flex gap-3">
                  {activeTab === 'compendium' ? (
                    <><span>⚖️ {res.weight || 0} lb</span>{res.cost && <span className="text-yellow-500">💰 {res.cost.quantity} {res.cost.unit}</span>}</>
                  ) : (
                    <span>Niveau: {res.level} | {res.casting_time}</span>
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
