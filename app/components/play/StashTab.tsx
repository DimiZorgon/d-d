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
    <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
      <h2 className="text-2xl font-black mb-6 text-yellow-500 border-b border-yellow-900/50 pb-2">Coffre de Groupe</h2>
      <div className="flex flex-col gap-2">
        {(!campaign?.shared_inventory || campaign.shared_inventory.length === 0) ? (
          <p className="text-slate-500 italic">Le coffre est vide...</p>
        ) : (
          campaign.shared_inventory.map((item: any, idx: number) => (
            <div 
              key={idx} 
              className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-yellow-500/50 transition-colors" 
            >
              <div className="flex items-center gap-3 truncate">
                 <span className="font-bold text-yellow-400 truncate">{item.name}</span>
                 <button onClick={() => setSelectedDetail(item)} className="text-[10px] shrink-0 bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded text-slate-300 transition-colors">ℹ️ Détails</button>
              </div>
              
              <button 
                onClick={() => handleTakeFromStash(item, idx)} 
                className="bg-yellow-600 hover:bg-yellow-500 text-white font-bold text-xs px-3 py-1.5 rounded shadow shrink-0 ml-2"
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