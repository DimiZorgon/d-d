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

        {selectedDetail.hit_points !== undefined && (
          <div className="text-sm text-slate-300 mt-4 space-y-2 border-t border-slate-700 pt-4">
            <div className="flex gap-4 font-mono text-red-400 mb-2">
              <span>CA: {selectedDetail.armor_class?.[0]?.value || 10}</span>
              <span>PV: {selectedDetail.hit_points}</span>
            </div>
            {selectedDetail.actions?.map((act: any, i: number) => (
              <div key={i} className="bg-slate-800 p-2 rounded border border-slate-700">
                <span className="font-bold text-white">{act.name}.</span> {act.desc}
              </div>
            ))}
            <button onClick={() => handleSpawnMonster(selectedDetail)} className="w-full mt-6 bg-red-700 hover:bg-red-600 text-white font-black py-3 rounded-xl transition-colors shadow-lg">
              👹 INVOQUER SUR LE PLATEAU
            </button>
          </div>
        )}

        {selectedDetail.hit_points === undefined && (
          <>
            {selectedDetail.cost && <p className="text-yellow-400 font-mono font-bold mb-4 bg-yellow-900/20 p-2 rounded w-fit border border-yellow-700/50">💰 Prix : {selectedDetail.cost.quantity} {selectedDetail.cost.unit}</p>}
            
            {/* 🔴 CORRECTION ICI : On empêche le rechargement (preventDefault) et on envoie les bonnes données (selectedDetail) */}
            <form 
              onSubmit={(e) => { 
                e.preventDefault(); 
                handleDistributeLoot(selectedDetail); 
              }} 
              className="bg-slate-950 p-4 rounded-xl border border-slate-700"
            >
              <div className="flex gap-2 mb-4 bg-slate-900 p-1 rounded-lg">
                <button type="button" onClick={() => setTransactionMode('give')} className={`flex-1 py-1 rounded-md text-xs font-bold ${transactionMode === 'give' ? 'bg-blue-600 text-white' : 'text-slate-500'}`}>DONNER</button>
                <button type="button" onClick={() => { setTransactionMode('sell'); setCustomPrice(selectedDetail.cost?.quantity || 0); }} className={`flex-1 py-1 rounded-md text-xs font-bold ${transactionMode === 'sell' ? 'bg-yellow-600 text-white' : 'text-slate-500'}`}>VENDRE</button>
              </div>

              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Destinataire :</label>
              <select value={targetPlayerId} onChange={e => setTargetPlayerId(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded p-2 mb-3 text-sm text-white">
                <option value="stash">📦 Coffre de Groupe</option>
                {characters.map((c: any) => <option key={c.id} value={c.id}>👤 {c.name}</option>)}
              </select>

              {transactionMode === 'sell' && targetPlayerId !== 'stash' && (
                <div className="mb-4 animate-in slide-in-from-top-2">
                  <label className="block text-[10px] font-bold text-yellow-600 uppercase mb-1">Prix de vente (po) :</label>
                  <input type="number" value={customPrice} onChange={e => setCustomPrice(Number(e.target.value))} className="w-full bg-yellow-900/20 border border-yellow-700/50 rounded p-2 text-white font-mono" />
                </div>
              )}

              <button type="submit" className={`w-full font-black py-3 rounded-lg transition-colors text-white ${transactionMode === 'sell' ? 'bg-yellow-600 hover:bg-yellow-500' : 'bg-blue-600 hover:bg-blue-500'}`}>
                {transactionMode === 'sell' ? 'CONFIRMER LA VENTE' : 'DONNER LE BUTIN'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}