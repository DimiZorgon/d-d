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
      <h1 className="text-4xl font-black mb-8 border-b-2 pb-4 text-red-700 border-red-900/40 font-serif uppercase tracking-tight">Le Bestiaire</h1>
      <form data-testid="form-tabbestiary-3" onSubmit={handleSearch} className="flex gap-2 mb-10">
        <input data-testid="input-tabbestiary-2" 
          type="text" 
          placeholder="Rechercher par nom..." 
          value={searchTerm} 
          onChange={(e) => setSearchTerm(e.target.value)} 
          className="flex-1 bg-stone-950 border border-stone-800 rounded-xl px-5 py-4 focus:outline-none focus:border-red-900/50 text-stone-300 placeholder-stone-700 shadow-inner font-serif" 
        />
        <button data-testid="btn-tabbestiary-1" type="submit" disabled={isSearching} className="px-8 py-4 rounded-xl font-black bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 uppercase tracking-[0.2em] text-xs transition-all shadow-xl active:scale-95 disabled:opacity-50">
          Traquer
        </button>
      </form>
      <div className="flex flex-col gap-4">
        {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-stone-600 font-serif italic py-10 text-center uppercase tracking-widest text-[10px]">Aucun monstre trouvé dans les grimoires...</p>}
        {searchResults.map((res: any) => {
          const data = res.data || res; // Compatibilité avec la nouvelle base
          
          // Recherche du token correspondant dans l'index Forgotten Adventures
          const tokenUrl = getTokenImage(res.name, res.id);

          return (
            <div 
              key={res.id} 
              onClick={() => setSelectedDetail(res)} 
              className="bg-stone-900/80 p-5 rounded-2xl border border-stone-800 flex justify-between items-center cursor-pointer hover:border-amber-900/50 transition-all group shadow-md hover:shadow-lg backdrop-blur-sm" data-testid={`div-set-selected-detail-${res.id || res.name || Math.random().toString(36).substring(7)}`}
            >
              <div className="flex items-center gap-5">
                {/* Bulle d'aperçu du Token */}
                <div className="w-16 h-16 rounded-full bg-stone-950 border-2 border-stone-800 flex items-center justify-center shrink-0 overflow-hidden shadow-inner group-hover:border-red-900/50 transition-all">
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
                  <h3 className="text-xl font-bold text-amber-100 font-serif group-hover:text-amber-50 transition-colors">{res.name}</h3>
                  <p className="text-xs text-stone-500 font-serif tracking-tight">
                    {data.size} {data.type} • <span className="text-red-700 font-bold font-sans">CR {data.challenge_rating}</span> • <span className="text-stone-400 font-sans">{data.hit_points || data.hp} PV</span>
                  </p>
                </div>
              </div>
              <span className="text-red-900 font-black text-[10px] uppercase tracking-[0.2em] opacity-60 group-hover:opacity-100 transition-all">Examiner ➔</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}