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
  // S'il n'y a personne dans la liste, on n'affiche rien
  if (!campaign?.combat_state?.combatants || campaign.combat_state.combatants.length === 0) {
    return null;
  }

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
      
      <span className="text-red-500 font-black shrink-0 uppercase tracking-widest text-sm ml-2">
        {campaign.in_combat ? "Ciblez :" : "Monstres prêts :"}
      </span>
      
      <div className="flex gap-3">
        {campaign.combat_state.combatants.map((c: any, i: number) => {
          const isCurrentActorTurn = campaign.in_combat && i === campaign.combat_state.turn_index;
          const isTargeted = dmTargetId === c.id;
          
          return (
            <div 
              key={c.id} 
              onClick={() => !c.is_monster && setDmTargetId(c.id)}
              className={`flex flex-col px-3 py-2 rounded-lg border min-w-[120px] transition-all duration-300 ${!c.is_monster ? 'cursor-pointer hover:border-red-400' : ''} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 scale-105' : ''} ${isCurrentActorTurn ? 'shadow-[0_0_15px_rgba(220,38,38,0.8)]' : ''} ${c.is_monster ? 'bg-slate-800 border-red-900/50' : 'bg-blue-900/30 border-blue-800/50'}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className={`font-bold text-sm truncate max-w-[100px] ${isCurrentActorTurn ? 'text-white' : 'text-slate-300'}`}>
                  {c.is_monster ? '👹' : '👤'} {c.name}
                </span>
                <span className="text-[10px] bg-slate-950 px-1 rounded text-slate-400 font-mono">{c.initiative}</span>
              </div>
              
              {c.is_monster && (
                <>
                  <div className="flex justify-between items-center bg-slate-950 rounded p-1">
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
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}