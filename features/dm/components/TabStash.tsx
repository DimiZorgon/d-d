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
    <div data-testid="div-click-tabstash-1" className="bg-stone-900 p-8 rounded-2xl shadow-2xl border-2 border-stone-800 h-fit animate-in fade-in backdrop-blur-md">
      <h2 className="text-2xl font-black mb-8 text-amber-600 border-b-2 border-amber-900/50 pb-3 font-serif uppercase tracking-widest">Le Coffre Commun</h2>
      <div className="flex flex-col gap-2">
        {(!campaign?.shared_inventory || campaign.shared_inventory.length === 0) ? (
          <p className="text-stone-600 italic font-serif py-4 text-center">La malle est vide, l'aventure attend...</p>
        ) : (
          campaign.shared_inventory.map((item: any, idx: number) => (
            <div 
              key={idx} 
              className="flex justify-between items-center bg-stone-950/40 p-4 rounded-xl border border-stone-800 hover:border-amber-900/50 transition-all cursor-pointer group shadow-inner" 
              onClick={() => setSelectedDetail(item)} data-testid={`div-set-selected-detail-${item.id || item.name || Math.random().toString(36).substring(7)}`}
            >
              <span className="font-bold text-amber-500 font-serif group-hover:text-amber-400 transition-colors uppercase tracking-tight">{item.name}</span>
              <span className="text-stone-500 text-[10px] font-black uppercase tracking-widest opacity-60 group-hover:opacity-100 transition-all">Détails ➔</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}