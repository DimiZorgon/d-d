/**
 * @file TabStash.tsx
 * L'interface du coffre commun à toute l'équipe consultable par le Maître de Jeu.
 */
import React from "react";

/**
 * Composant listant le Stash (objets de groupe non affectés).
 *
 * @param props.campaign - Accès en lecture seule à `shared_inventory` de la partie courante.
 * @param props.setSelectedDetail - Permet au MD d'inspecter un objet précis du coffre.
 * @returns Rendu de la réserve partagée.
 */
export default function TabStash({
  campaign,
  setSelectedDetail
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
              className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-yellow-500/50 transition-colors cursor-pointer" 
              onClick={() => setSelectedDetail(item)}
            >
              <span className="font-bold text-yellow-400">{item.name}</span>
              <span className="text-slate-400 text-sm">ℹ️ Détails</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}