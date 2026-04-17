/**
 * @file TabBestiary.tsx
 * Composant de recherche et référencement des monstres pour le Maître du Jeu.
 */
import React from "react";
import { getTokenImage } from "../../../lib/tokenUtils";

/**
 * L'interface du bestiaire listant les monstres SRD.
 *
 * @param props.searchTerm - Terme de recherche actuel (ex: "Dragon").
 * @param props.setSearchTerm - Setter pour modifier le champ.
 * @param props.handleSearch - Callback lors de la soumission du filtre.
 * @param props.isSearching - Indicateur de recherche en cours.
 * @param props.searchResults - Liste des monstres renvoyée par l'API DB.
 * @param props.setSelectedDetail - Permet d'ouvrir le modal de détail du monstre choisi.
 * @returns Onglet principal d'accès au bestiaire.
 */
export default function TabBestiary({
  searchTerm,
  setSearchTerm,
  handleSearch,
  isSearching,
  searchResults,
  setSelectedDetail
}: any) {
  return (
    <div className="max-w-4xl animate-in fade-in">
      <h1 className="text-4xl font-black mb-8 border-b pb-4 text-red-500 border-red-900/50">Le Bestiaire</h1>
      <form onSubmit={handleSearch} className="flex gap-2 mb-8">
        <input 
          type="text" 
          placeholder="Rechercher un monstre (ex: Goblin...)" 
          value={searchTerm} 
          onChange={(e) => setSearchTerm(e.target.value)} 
          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-500 text-slate-200" 
        />
        <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-red-700 hover:bg-red-600 text-white">
          Traquer
        </button>
      </form>
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400">Aucun monstre trouvé.</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res; // Compatibilité avec la nouvelle base
          
          // Recherche du token correspondant dans l'index Forgotten Adventures
          const tokenUrl = getTokenImage(res.name, res.id);

          return (
            <div 
              key={res.id} 
              onClick={() => setSelectedDetail(res)} 
              className="bg-slate-900 p-4 rounded-lg border border-slate-800 flex justify-between items-center cursor-pointer hover:border-red-500 transition-colors group"
            >
              <div className="flex items-center gap-4">
                {/* Bulle d'aperçu du Token */}
                <div className="w-12 h-12 rounded-full bg-slate-800 border-2 border-slate-700 flex items-center justify-center shrink-0 overflow-hidden shadow-inner group-hover:border-red-500/50 transition-colors">
                  {tokenUrl ? (
                    <img 
                      src={tokenUrl} 
                      className="w-full h-full object-cover" 
                      alt="" 
                      onError={(e: any) => { 
                        e.currentTarget.style.display = 'none'; 
                        e.currentTarget.nextElementSibling.style.display = 'flex'; 
                      }}
                    />
                  ) : null}
                  <span className={`${tokenUrl ? 'hidden' : 'flex'} items-center justify-center text-xl`}>👹</span>
                </div>

                <div>
                  <h3 className="text-lg font-bold text-red-400 group-hover:text-red-300">{res.name}</h3>
                  <p className="text-xs text-slate-500">
                    {data.size} {data.type} • CR {data.challenge_rating} • {data.hit_points || data.hp} PV
                  </p>
                </div>
              </div>
              <span className="text-red-600 font-bold text-sm">Examiner ➔</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}