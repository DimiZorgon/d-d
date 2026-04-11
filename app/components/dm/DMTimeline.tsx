import React from "react";

export default function DMTimeline({
  campaign,
  dmTargetId,
  setDmTargetId,
  nextTurn,
  updateMonsterHp,
  removeMonster,
  openMonsterDetail
}: any) {
  // Sécurités de base : on ne l'affiche que s'il y a combat.
  if (!campaign?.combat_state?.combatants || campaign.combat_state.combatants.length === 0) return null;
  if (!campaign.in_combat) return null;

  return (
    <div className="w-full bg-slate-950 border-2 border-red-900 rounded-xl p-3 flex flex-col gap-3 shadow-inner">
      <div className="flex justify-between items-center border-b border-red-900/50 pb-3">
        <div className="flex flex-col items-center justify-center">
           <span className="text-[10px] font-bold text-slate-500 uppercase">Round</span>
           <span className="text-lg font-black text-white">{campaign.combat_state.round || 1}</span>
        </div>
        <span className="text-red-500 font-black text-sm uppercase">Initiative</span>
        <button onClick={nextTurn} className="bg-red-700 hover:bg-red-600 text-white font-black py-1 px-4 rounded text-sm shadow">
          SUIVANT ➔
        </button>
      </div>
      
      <div className="flex gap-3 items-center overflow-x-auto custom-scrollbar pb-2">
        {campaign.combat_state.combatants.map((c: any, index: number) => {
          const isCurrentTurn = index === campaign.combat_state.turn_index;
          const isTargeted = c.id === dmTargetId;

          return (
            <div 
              key={c.id} 
              onClick={() => setDmTargetId(c.id === dmTargetId ? null : c.id)}
              className={`flex flex-col gap-1 p-2 rounded-lg min-w-[130px] shrink-0 border-2 transition-all cursor-pointer ${isCurrentTurn ? 'bg-slate-800 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.3)] scale-105' : 'bg-slate-900 border-slate-700 opacity-80'} ${isTargeted ? 'ring-2 ring-yellow-400' : ''}`}
            >
              <div className="flex justify-between items-start mb-1">
                <div className="flex items-center gap-1">
                  <span className={`font-bold text-sm truncate max-w-[80px] ${c.is_monster ? 'text-red-400' : 'text-blue-400'}`}>
                    {c.name}
                  </span>
                  <div className="flex gap-0.5">
                    {/* SÉCURITÉ ACTIVE_CONDITIONS */}
                    {(Array.isArray(c.active_conditions) ? c.active_conditions : []).map((cond: any, i: number) => (
                      <span key={i} title={cond.name} className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></span>
                    ))}
                  </div>
                </div>
                <span className="bg-slate-950 text-slate-400 text-[10px] px-1 rounded border border-slate-700">{c.initiative}</span>
              </div>

              {c.is_monster && (
                <div className="flex items-center justify-between gap-1 mt-1">
                  <button 
                    onClick={(e) => { e.stopPropagation(); openMonsterDetail(c); }} 
                    className="bg-blue-900/50 hover:bg-blue-700 text-blue-300 text-[10px] font-bold px-1.5 py-0.5 rounded border border-blue-700"
                  >
                    🔍
                  </button>
                  <div className="flex items-center gap-1 bg-slate-950 rounded px-1 border border-slate-700">
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-500 font-black px-1 hover:bg-slate-800 rounded">-</button>
                    <span className={`text-[10px] font-mono font-bold ${c.hp <= 0 ? 'text-red-600' : 'text-white'}`}>{c.hp}</span>
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-500 font-black px-1 hover:bg-slate-800 rounded">+</button>
                    {c.hp <= 0 && <button onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="text-[10px] text-red-500 ml-1 font-black">X</button>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}