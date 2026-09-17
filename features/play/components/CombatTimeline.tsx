import React from "react";
import { CampaignState, Combatant } from "../../../types";

interface CombatTimelineProps {
  campaign: CampaignState | null;
  id: string;
  targetId: string | null;
  setTargetId: (id: string | null) => void;
  isMyTurn: boolean;
  handleEndTurn: () => void;
}

export default function CombatTimeline({
  campaign,
  id,
  targetId,
  setTargetId,
  isMyTurn,
  handleEndTurn,
}: CombatTimelineProps) {
  if (!campaign?.in_combat || !campaign?.combat_state?.combatants) {
    return null;
  }

  const allCombatants: Combatant[] = campaign.combat_state.combatants;
  const turnIndex: number = campaign.combat_state.turn_index;

  const currentActor = allCombatants[turnIndex];
  const visibleCombatants = allCombatants.filter((c: Combatant) => !c.is_hidden);
  const currentActorIsHidden = currentActor?.is_hidden;

  return (
    <div data-testid="div-combattimeline-root"  className="w-full flex-col gap-4 animate-in fade-in">
      {currentActorIsHidden && (
        <div className="text-center text-red-400 text-xs font-black uppercase tracking-widest animate-pulse pb-1">
          🙈 Une présence inconnue agit dans l&apos;ombre...
        </div>
      )}

      <div className="bg-stone-950 border border-red-900/40 p-4 rounded-xl shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-between gap-4 overflow-x-auto custom-scrollbar backdrop-blur-md">
        <div className="flex items-center gap-4">
          <span data-testid="span-combattimeline-target-label"  className="text-red-500 font-black shrink-0 animate-pulse uppercase tracking-widest text-sm">⚔️ Ciblez :</span>
          <div className="flex gap-3">
            {visibleCombatants.map((c: Combatant) => {
              const isMe = c.id === id;
              const isCurrentActorTurn = currentActor?.id === c.id;
              const isTargeted = targetId === c.id;
              
              // 🐛 FIX : On lit correctement les PV selon qu'ils sont en objet JSON ou en chiffre
              const currentHp = typeof c.hp === 'object' ? (c.hp?.current || 0) : (c.hp || 0);
              const isDead = c.is_monster && currentHp <= 0;
              const canBeTargeted = !isMe && c.is_monster && !isDead;

              return (
                <div
                  key={c.id}
                  onClick={() => canBeTargeted && setTargetId(c.id === targetId ? null : c.id)}
                  className={`px-4 py-2 rounded-lg border whitespace-nowrap transition-all duration-300
                    ${canBeTargeted ? 'cursor-pointer hover:border-red-500 shadow-md' : 'opacity-70 cursor-default'}
                    ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_15px_rgba(220,38,38,0.8)] scale-105 z-10' : ''}
                    ${isCurrentActorTurn ? 'font-black font-serif uppercase tracking-tighter ring-1 ring-yellow-500/60' : ''}
                    ${isMe ? 'bg-red-900/40 border-amber-900/50 text-amber-100 shadow-[inset_0_0_10px_rgba(0,0,0,0.3)]' : 'bg-stone-900 border-stone-800 text-stone-400'}
                    ${isDead ? 'opacity-40 line-through' : ''}
                  `} data-testid={`div-action-${c.id || c.name || Math.random().toString(36).substring(7)}`}
                >
                  {isTargeted && '🎯 '}
                  {c.name}
                  {isCurrentActorTurn && ' 🔥'}
                  {isDead && ' 💀'}
                </div>
              );
            })}
          </div>
        </div>

        {isMyTurn && (
          <button data-testid="btn-combattimeline-1"
            onClick={handleEndTurn}
            className="bg-yellow-500 hover:bg-yellow-400 text-black font-black px-6 py-2 rounded-lg shrink-0 shadow-[0_0_15px_rgba(234,179,8,0.6)] transition-all transform hover:scale-105"
          >
            FIN DE TOUR
          </button>
        )}
      </div>
    </div>
  );
}
