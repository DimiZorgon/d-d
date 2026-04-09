import React from "react";

export default function DMTimeline({
  campaign,
  dmTargetId,
  setDmTargetId,
  nextTurn,
  updateMonsterHp,
  removeMonster,
  handleMonsterAttack
}: any) {
  if (!campaign?.in_combat || !campaign?.combat_state?.combatants) {
    return null;
  }

  return (
    <div className="absolute top-0 left-0 right-80 z-40 bg-slate-900 border-b border-red-900 p-4 flex items-center gap-4 overflow-x-auto shadow-2xl custom-scrollbar">
      <button onClick={nextTurn} className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-6 rounded-lg shrink-0 shadow-[0_0_15px_rgba(220,38,38,0.5)]">
        TOUR SUIVANT ➔
      </button>
      
      <span className="text-red-500 font-black shrink-0 uppercase tracking-widest text-sm ml-4">Ciblez :</span>
      
      <div className="flex gap-3">
        {campaign.combat_state.combatants.map((c: any, i: number) => {
          const isCurrentActorTurn = i === campaign.combat_state.turn_index;
          const isTargeted = dmTargetId === c.id;
          
          return (
            <div 
              key={c.id} 
              onClick={() => !c.is_monster && setDmTargetId(c.id)}
              className={`p-2 rounded-lg border min-w-[160px] transition-all duration-300 ${!c.is_monster ? 'cursor-pointer hover:border-red-400' : ''} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_10px_rgba(220,38,38,0.8)] scale-105' : ''} ${isCurrentActorTurn ? 'bg-slate-700 border-white font-bold shadow-[0_0_10px_rgba(255,255,255,0.3)]' : 'bg-slate-800 border-slate-700 opacity-75'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <p className={`font-bold text-sm truncate ${c.is_monster ? 'text-orange-400' : 'text-blue-400'}`} title={c.name}>
                  {isTargeted && '🎯 '} {c.name} {isCurrentActorTurn && '🔥'} {c.hp <= 0 && '💀'}
                </p>
                <span className="text-xs font-black bg-slate-950 px-1.5 py-0.5 rounded text-slate-400">{c.initiative}</span>
              </div>
              
              {c.is_monster && (
                <div className="flex flex-col gap-1 mt-2">
                  <div className="flex justify-between items-center bg-slate-950 rounded px-1">
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-500 font-black px-2 hover:bg-slate-800 rounded">-</button>
                    <span className={`text-xs font-mono font-bold ${c.hp <= 0 ? 'text-red-600' : 'text-white'}`}>{c.hp}/{c.max_hp}</span>
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-500 font-black px-2 hover:bg-slate-800 rounded">+</button>
                    {c.hp <= 0 && <button onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="ml-2 text-xs text-slate-500 hover:text-red-500" title="Retirer du plateau">💀</button>}
                  </div>
                  
                  {isCurrentActorTurn && c.actions && (
                     <div className="flex flex-col gap-1 mt-1">
                       {c.actions.slice(0, 2).map((act: any, actIdx: number) => (
                         <button 
                           key={actIdx} 
                           onClick={(e) => { e.stopPropagation(); handleMonsterAttack(act, c); }}
                           className="bg-red-800 hover:bg-red-600 text-white text-[10px] font-bold py-1 px-1 rounded truncate w-full text-left"
                           title={act.desc}
                         >
                           ⚔️ {act.name}
                         </button>
                       ))}
                     </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  );
}
