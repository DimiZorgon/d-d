import React from "react";
import DMTimeline from "./DMTimeline"; 

export default function TabCampaign({
  campaign,
  characters,
  toggleCombat,
  isActionPending,
  dmTargetId,
  setDmTargetId,
  nextTurn,
  updateMonsterHp,
  removeMonster,
  toggleMonsterVisibility,
  handleMonsterAttack,
  openMonsterDetail
}: any) {
  return (
    <div>
      <header className="mb-12">
        <h1 className="text-5xl font-black text-white mb-2">{campaign?.name}</h1>
        <div className="flex items-center gap-6">
          <span className="text-purple-400 font-mono text-xl tracking-tighter">CODE: {campaign?.join_code}</span>
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${campaign?.in_combat ? 'bg-red-900/20 border-red-500 text-red-500' : 'bg-green-900/20 border-green-500 text-green-500'}`}>
            <span className="text-xs font-bold uppercase">{campaign?.in_combat ? 'En Combat' : 'Exploration'}</span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-8">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <h3 className="text-xl font-bold mb-6 text-purple-400">Contrôles du Maître</h3>
          <button disabled={isActionPending} onClick={toggleCombat} className={`w-full py-4 rounded-xl font-black text-xl transition-all shadow-xl ${campaign?.in_combat ? 'bg-red-700 hover:bg-red-600 text-white' : 'bg-green-700 hover:bg-green-600 text-white'}`}>
            {campaign?.in_combat ? "🛑 TERMINER LE COMBAT" : "⚔️ LANCER LE COMBAT"}
          </button>
          
          {campaign?.in_combat && (
            <div className="mt-6">
              <DMTimeline 
                campaign={campaign} 
                dmTargetId={dmTargetId} 
                setDmTargetId={setDmTargetId} 
                nextTurn={nextTurn} 
                updateMonsterHp={updateMonsterHp} 
                removeMonster={removeMonster} 
                toggleMonsterVisibility={toggleMonsterVisibility}
                handleMonsterAttack={handleMonsterAttack} 
                openMonsterDetail={openMonsterDetail} 
              />
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-orange-900/50 p-6 rounded-2xl shadow-inner">
          <h3 className="text-lg font-bold mb-2 text-orange-500 flex justify-between items-center">
            <span>Ennemis préparés</span>
          </h3>
          <p className="text-xs text-slate-400 mb-4">Invoquez des monstres depuis le Bestiaire. Ils rejoindront la ligne d'initiative au lancement du combat.</p>
          
          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
            {(!campaign?.combat_state?.combatants || campaign.combat_state.combatants.filter((c:any) => c.is_monster).length === 0) && (
              <p className="italic text-slate-600 text-sm">Aucun monstre en attente...</p>
            )}
            {campaign?.combat_state?.combatants?.filter((c:any) => c.is_monster).map((m:any) => {
              // Bouclier pour les PV
              const displayHp = typeof m.hp === 'object' ? (m.hp?.current || 0) : (m.hp ?? "?");
              return (
                <div key={m.id} className="flex justify-between items-center bg-slate-800 p-2 rounded border border-slate-700">
                  <div>
                    <p className="font-bold text-orange-400 text-sm">{m.name}</p>
                    <p className="text-[10px] text-slate-500 font-mono">PV: {displayHp}/{m.max_hp} • CA: {m.ac}</p>
                  </div>
                  {!campaign?.in_combat && (
                    <div className="flex gap-3 items-center">
                      <button onClick={() => toggleMonsterVisibility(m.id)} className="text-slate-400 hover:text-white text-lg" title={m.is_hidden ? "Caché aux joueurs" : "Visible"}>
                        {m.is_hidden ? '🙈' : '👁️'}
                      </button>
                      <button onClick={() => removeMonster(m.id)} className="text-red-500 hover:text-white font-black text-xl px-2">×</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}