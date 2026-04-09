import React from "react";

export default function ItemDetailModal({
  selectedDetail,
  setSelectedDetail,
  activeTab,
  campaign_id,
  handleAddSpellFromGrimoire,
  handleAddItemFromCompendium,
}: any) {
  if (!selectedDetail) return null;

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className="bg-slate-900 border-2 border-slate-600 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
        <h2 className={`text-3xl font-black mb-2 ${selectedDetail.level !== undefined ? 'text-purple-500' : 'text-amber-500'}`}>{selectedDetail.name}</h2>
        {selectedDetail.level !== undefined && (
          <div className="flex gap-2 text-xs font-mono text-purple-300 mb-4 bg-purple-900/30 p-2 rounded">
            <span>Niv {selectedDetail.level}</span> • <span>{selectedDetail.casting_time}</span> • <span>{selectedDetail.range}</span>
          </div>
        )}
        {selectedDetail.weight !== undefined && (
          <div className="flex gap-2 text-xs font-mono text-amber-300 mb-4 bg-amber-900/30 p-2 rounded">
            <span>{selectedDetail.weight} lb</span>
            {selectedDetail.damage?.damage_dice && <span> • ⚔️ {selectedDetail.damage.damage_dice} {selectedDetail.damage.damage_type?.name}</span>}
          </div>
        )}
        <div className="text-slate-300 text-sm max-h-64 overflow-y-auto pr-2 custom-scrollbar space-y-2 mt-4">
          {selectedDetail.description?.map((desc: string, i: number) => <p key={i}>{desc}</p>)}
        </div>
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          campaign_id ? (
            <p className="mt-6 text-center text-slate-400 text-sm font-bold bg-slate-800 p-3 rounded-xl border border-slate-700">🔒 Seul le Maître du Donjon peut vous distribuer cet élément.</p>
          ) : (
            <button onClick={() => selectedDetail.level !== undefined ? handleAddSpellFromGrimoire(selectedDetail) : handleAddItemFromCompendium(selectedDetail)} className="w-full mt-6 bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-xl transition-colors">
              Ajouter à la fiche
            </button>
          )
        )}
      </div>
    </div>
  );
}
