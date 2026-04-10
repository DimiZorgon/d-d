import React from "react";

export default function DMTimeline({
  campaign,
  dmTargetId,
  setDmTargetId,
  nextTurn,
  updateMonsterHp,
  removeMonster,
  handleMonsterAttack,
  openMonsterDetail
}: any) {
  if (!campaign?.combat_state?.combatants || campaign.combat_state.combatants.length === 0) return null;

  return (
    <div className="absolute bottom-6 left-6 right-6 z-40 bg-slate-900 border-2 border-red-900 rounded-2xl p-4 flex items-center gap-4 overflow-x-auto shadow-[0_20px_50px_rgba(0,0,0,0.5)] custom-scrollbar">
      {campaign.in_combat ? (
        <button onClick={nextTurn} className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-6 rounded-lg shrink-0 shadow-[0_0_15px_rgba(220,38,38,0.5)]">
          TOUR SUIVANT ➔
        </button>
      ) : (
        <div className="bg-slate-800 text-slate-400 font-black py-2 px-6 rounded-lg shrink-0 border border-slate-700 border-dashed">
          🛠️ PRÉPARATION...
        </div>
      )}
      
      {campaign.in_combat && (
        <div className="flex flex-col shrink-0 bg-slate-950 px-3 py-1 rounded border border-slate-700 items-center justify-center">
           <span className="text-[10px] font-bold text-slate-500 uppercase">Round</span>
           <span className="text-xl font-black text-white">{campaign.combat_state.round || 1}</span>
        </div>
      )}
      
      <span className="text-red-500 font-black shrink-0">Initiative :</span>
      
      <div className="flex gap-4 items-center">
        {campaign.combat_state.combatants.map((c: any, index: number) => {
          const isCurrentActorTurn = campaign.in_combat && campaign.combat_state.turn_index === index;
          return (
            <div 
              key={c.id} 
              onClick={() => setDmTargetId(c.id)} 
              className={`shrink-0 flex flex-col items-center p-2 rounded-xl border-2 cursor-pointer transition-all ${dmTargetId === c.id ? 'bg-red-900/40 border-red-500 scale-105' : 'bg-slate-800 border-slate-700 hover:border-slate-500'} ${isCurrentActorTurn ? 'shadow-[0_0_20px_rgba(220,38,38,0.6)] ring-2 ring-red-500 ring-offset-2 ring-offset-slate-900' : ''}`}
            >
              <div className="flex items-center gap-2 mb-1">
                {isCurrentActorTurn && <span className="text-red-500 animate-pulse text-xs">▶</span>}
                <span className="font-bold text-white text-sm">{c.name} {c.is_monster ? "👹" : "👤"}</span>
                
                {/* Bouton indépendant pour ouvrir la fiche (stoppe le clic principal) */}
                {c.is_monster && openMonsterDetail && (
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation(); // Empêche de changer la cible !
                      openMonsterDetail(c); 
                    }} 
                    className="bg-blue-900/50 hover:bg-blue-700 text-blue-300 text-[10px] font-bold px-1.5 py-0.5 rounded border border-blue-700 transition-colors"
                    title="Ouvrir la fiche détaillée"
                  >
                    🔍 Fiche
                  </button>
                )}

                <span className="bg-slate-950 text-slate-400 text-[10px] px-1 rounded border border-slate-700">{c.initiative}</span>
              </div>

              {c.is_monster && (
                  <div className="flex items-center gap-1 bg-slate-950 rounded px-1 py-0.5 border border-slate-700">
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-500 font-black px-2 hover:bg-slate-800 rounded">-</button>
                    <span className={`text-xs font-mono font-bold ${c.hp <= 0 ? 'text-red-600' : 'text-white'}`}>{c.hp}/{c.max_hp}</span>
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-500 font-black px-2 hover:bg-slate-800 rounded">+</button>
                    {c.hp <= 0 && <button onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="ml-2 text-xs text-slate-500 hover:text-red-500" title="Retirer du plateau">💀</button>}
                  </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}