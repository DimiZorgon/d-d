/**
 * @file CombatTimeline.tsx
 * Composant affichant l'ordre de combat et permettant de cibler les ennemis ou de passer son tour.
 */
import React from "react";

/**
 * Interface de la frise de combat (Timeline) pour pointer une cible.
 *
 * @param props.campaign - Données de la campagne (combat_state, etc.).
 * @param props.id - L'identifiant du joueur.
 * @param props.targetId - L'identifiant de la cible actuelle sélectionnée.
 * @param props.setTargetId - Fonction de mise à jour de la cible.
 * @param props.isMyTurn - Indique si c'est actuellement le tour du joueur.
 * @param props.handleEndTurn - Fonction à appeler pour terminer son tour.
 * @returns Le composant de combat.
 */
export default function CombatTimeline({
  campaign,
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
    <div className="w-full flex-col gap-4 animate-in fade-in">
      <div className="bg-stone-950 border border-red-900/40 p-4 rounded-xl shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-between gap-4 overflow-x-auto custom-scrollbar backdrop-blur-md">
        <div className="flex items-center gap-4">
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
                  className={`px-4 py-2 rounded-lg border whitespace-nowrap transition-all duration-300 ${canBeTargeted ? 'cursor-pointer hover:border-amber-600 shadow-md' : 'opacity-70 cursor-default'} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_15px_rgba(220,38,38,0.8)] scale-105 z-10' : ''} ${isCurrentActorTurn ? 'font-black font-serif uppercase tracking-tighter' : ''} ${isMe ? 'bg-red-900/40 border-amber-900/50 text-amber-100 shadow-[inset_0_0_10px_rgba(0,0,0,0.3)]' : 'bg-stone-900 border-stone-800 text-stone-500'}`}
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
    </div>
  );
}
