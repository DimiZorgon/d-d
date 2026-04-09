import React from "react";

export default function TabCampaign({
  campaign,
  toggleCombat,
  removeMonster
}: any) {
  return (
    <div className="max-w-4xl">
      <header className="mb-12">
        <h1 className="text-5xl font-black text-white mb-2">{campaign?.name}</h1>
        <div className="flex items-center gap-6">
          <span className="text-purple-400 font-mono text-xl tracking-tighter">CODE: {campaign?.join_code}</span>
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${campaign?.in_combat ? 'bg-red-900/20 border-red-500 text-red-500' : 'bg-green-900/20 border-green-500 text-green-500'}`}>
            <span className="text-xs font-bold uppercase">{campaign?.in_combat ? 'En Combat' : 'Exploration'}</span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <h3 className="text-xl font-bold mb-6 text-purple-400">Contrôles du Maître</h3>
          <button onClick={toggleCombat} className={`w-full py-4 rounded-xl font-black text-xl transition-all shadow-xl ${campaign?.in_combat ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-red-600 hover:bg-red-500 text-white animate-bounce-slow'}`}>
            {campaign?.in_combat ? "🛑 ARRÊTER LE COMBAT (Fin de scène)" : "⚔️ LANCER L'INITIATIVE"}
          </button>
        </div>

        {!campaign?.in_combat && (
          <div className="bg-slate-900 border border-orange-900/50 p-6 rounded-2xl shadow-inner">
            <h3 className="text-lg font-bold mb-2 text-orange-500 flex justify-between items-center">
              <span>Ennemis préparés</span>
            </h3>
            <p className="text-xs text-slate-400 mb-4">Invoquez des monstres depuis le Bestiaire. Ils rejoindront la ligne d'initiative au lancement du combat.</p>
            
            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
              {(!campaign?.combat_state?.combatants || campaign.combat_state.combatants.filter((c:any) => c.is_monster).length === 0) && (
                <p className="italic text-slate-600 text-sm">Aucun monstre en attente...</p>
              )}
              {campaign?.combat_state?.combatants?.filter((c:any) => c.is_monster).map((m:any) => (
                <div key={m.id} className="flex justify-between items-center bg-slate-800 p-2 rounded border border-slate-700">
                  <div>
                    <p className="font-bold text-orange-400 text-sm">{m.name}</p>
                    <p className="text-[10px] text-slate-500 font-mono">PV: {m.hp}/{m.max_hp} • CA: {m.ac}</p>
                  </div>
                  <button onClick={() => removeMonster(m.id)} className="text-red-500 hover:text-red-400 font-bold px-2">X</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
