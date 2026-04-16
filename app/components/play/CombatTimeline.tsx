import React from "react";

export default function CombatTimeline({
  campaign, // On retire campaign_id d'ici
  id,
  targetId,
  setTargetId,
  isMyTurn,
  handleEndTurn,
}: any) {
  if (!campaign?.in_combat || !campaign?.combat_state?.combatants) {

    return null;
  }
  return (
      <div className="bg-slate-900 border border-red-900 p-4 rounded-xl shadow-2xl flex items-center justify-between gap-4 overflow-x-auto custom-scrollbar">      <div className="flex items-center gap-4">
        <span className="text-red-500 font-black shrink-0 animate-pulse uppercase tracking-widest text-sm">⚔️ Ciblez :</span>
        <div className="flex gap-3">
          {campaign.combat_state.combatants.map((c: any, i: number) => {
            const isMe = c.id === id;
            const isCurrentActorTurn = i === campaign.combat_state.turn_index;
            const isTargeted = targetId === c.id;
            const canBeTargeted = !isMe && !c.is_monster;

            return (
              <div 
                key={c.id} 
                onClick={() => canBeTargeted && setTargetId(c.id)}
                className={`px-4 py-2 rounded-lg border whitespace-nowrap transition-all duration-300 ${canBeTargeted ? 'cursor-pointer hover:border-red-400' : 'opacity-70 cursor-default'} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_15px_rgba(220,38,38,0.8)] scale-105' : ''} ${isCurrentActorTurn ? 'font-bold' : ''} ${isMe ? 'bg-blue-900/50 border-blue-500 text-blue-200' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
              >
                {isTargeted && '🎯 '} {c.is_hidden ? '??? (Inconnu)' : c.name} {isCurrentActorTurn && '🔥'} {c.hp <= 0 && '💀'}
              </div>
            )
          })}
        </div>
      </div>
      
      {isMyTurn && (
        <button onClick={handleEndTurn} className="bg-yellow-500 hover:bg-yellow-400 text-black font-black px-6 py-2 rounded-lg shrink-0 shadow-[0_0_15px_rgba(234,179,8,0.6)] transition-all transform hover:scale-105">
          FIN DE TOUR
        </button>
      )}
    </div>
  );
}
