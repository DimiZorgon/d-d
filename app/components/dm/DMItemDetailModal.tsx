import React from "react";

export default function DMItemDetailModal({
  selectedDetail,
  setSelectedDetail,
  handleSpawnMonster,
  handleDistributeLoot,
  transactionMode,
  setTransactionMode,
  customPrice,
  setCustomPrice,
  targetPlayerId,
  setTargetPlayerId,
  characters
}: any) {
  if (!selectedDetail) return null;

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className="bg-slate-900 border-2 border-purple-600 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
        <h2 className="text-3xl font-black mb-2 text-purple-500">{selectedDetail.name}</h2>
        
        <div className="text-slate-300 text-sm max-h-48 overflow-y-auto custom-scrollbar mb-6">
          {selectedDetail.description?.map((d: string, i: number) => <p key={i} className="mb-2">{d}</p>)}
        </div>

        {selectedDetail.hit_points !== undefined ? (
          <div className="border-t border-slate-700 pt-4">
             <button onClick={() => handleSpawnMonster(selectedDetail)} className="w-full bg-red-700 hover:bg-red-600 text-white font-black py-3 rounded-lg shadow-lg transition-colors">
               👹 AJOUTER À LA TIMELINE
             </button>
          </div>
        ) : (
          <div className="border-t border-slate-700 pt-4">
              <div className="flex gap-2 mb-4 bg-slate-950 p-1 rounded-lg">
                <button onClick={() => setTransactionMode('give')} className={`flex-1 py-2 text-xs font-bold rounded ${transactionMode === 'give' ? 'bg-purple-600 text-white' : 'text-slate-500'}`}>DONNER</button>
                <button onClick={() => setTransactionMode('sell')} className={`flex-1 py-2 text-xs font-bold rounded ${transactionMode === 'sell' ? 'bg-yellow-600 text-white' : 'text-slate-500'}`}>VENDRE</button>
              </div>

              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Destinataire :</label>
              <select value={targetPlayerId} onChange={e => setTargetPlayerId(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded p-2 mb-3 text-sm text-white">
                <option value="stash">📦 Coffre de Groupe</option>
                {characters.map((c: any) => <option key={c.id} value={c.id}>👤 {c.name}</option>)}
              </select>

              {transactionMode === 'sell' && targetPlayerId !== 'stash' && (
                <div className="mb-4 animate-in slide-in-from-top-2">
                  <label className="block text-[10px] font-bold text-yellow-600 uppercase mb-1">Prix de vente (po) :</label>
                  <input type="number" value={customPrice} onChange={e => setCustomPrice(Number(e.target.value))} className="w-full bg-yellow-900/20 border border-yellow-700/50 rounded p-2 text-white font-mono focus:outline-none focus:border-yellow-500" />
                </div>
              )}

              <button onClick={() => handleDistributeLoot(selectedDetail)} className={`w-full font-black py-3 rounded-lg transition-colors text-white shadow-lg ${transactionMode === 'sell' ? 'bg-yellow-600 hover:bg-yellow-500' : 'bg-purple-600 hover:bg-purple-500'}`}>
                {transactionMode === 'sell' ? `VENDRE (${customPrice} po)` : 'DONNER'}
              </button>
          </div>
        )}
      </div>
    </div>
  );
}