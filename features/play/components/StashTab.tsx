/**
 * @file StashTab.tsx
 * Composant d'interface affichant le coffre partagé de la campagne et permettant de prendre des objets.
 */
import React from "react";

/**
 * Affiche l'inventaire partagé ("Stash") d'une équipe.
 *
 * @param props.campaign - Les données de la campagne incluant le shared_inventory.
 * @param props.setSelectedDetail - Fonction sélectionnant un objet pour en voir l'aperçu.
 * @param props.handleTakeFromStash - Fonction permettant au joueur de transférer l'objet.
 * @returns Le panneau d'interface pour le coffre partagé.
 */
export default function StashTab({
  campaign,
  setSelectedDetail,
  handleTakeFromStash
}: any) {
  return (
    <div className="bg-stone-900/90 p-6 rounded-xl shadow-2xl border border-stone-800 h-fit animate-in fade-in backdrop-blur-md">
      <h2 className="text-2xl font-black mb-6 font-serif text-amber-500 border-b border-amber-900/40 pb-2">Coffre de Groupe</h2>
      <div className="flex flex-col gap-2">
        {(!campaign?.shared_inventory || campaign.shared_inventory.length === 0) ? (
          <p className="text-stone-500 italic font-serif">Le coffre est vide...</p>
        ) : (
          campaign.shared_inventory.map((item: any, idx: number) => (
            <div 
              key={idx} 
              className="flex justify-between items-center bg-stone-950/40 p-3 rounded-lg border border-stone-800 hover:border-amber-700/50 transition-all shadow-inner" 
            >
              <div className="flex items-center gap-3 truncate">
                 <span className="font-bold text-amber-400 truncate font-serif">{item.name}</span>
                 <button data-testid="btn-stashtab-1" onClick={() => setSelectedDetail(item)} className="text-[10px] shrink-0 bg-stone-800 border border-stone-700 hover:border-amber-700 px-2 py-1 rounded text-stone-300 transition-colors shadow">ℹ️ Détails</button>
              </div>
              
              <button data-testid="btn-stashtab-2" 
                onClick={() => handleTakeFromStash(item, idx)} 
                className="bg-amber-700 border border-amber-900 hover:bg-amber-600 text-amber-50 font-black text-xs px-3 py-1.5 rounded shadow-[0_0_10px_rgba(180,83,9,0.2)] shrink-0 ml-2 transition-all active:scale-95"
              >
                Prendre
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
