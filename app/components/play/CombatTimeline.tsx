/**
 * @file CombatTimeline.tsx
 * Composant affichant l'ordre de combat côté joueur.
 * Les monstres cachés (is_hidden) sont INVISIBLES pour les joueurs.
 * L'indicateur de tour reste synchronisé avec le vrai tour_index du DM.
 */
import React from "react";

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

  const allCombatants: any[] = campaign.combat_state.combatants;
  const turnIndex: number = campaign.combat_state.turn_index;

  // Le combattant actif (dans la liste complète du DM)
  const currentActor = allCombatants[turnIndex];

  // Les joueurs ne voient PAS les monstres cachés
  const visibleCombatants = allCombatants.filter((c: any) => !c.is_hidden);

  // Détermine si c'est le tour d'un acteur visible ou d'un monstre caché (= "Ennemi inconnu agit...")
  const currentActorIsHidden = currentActor?.is_hidden;

  return (
    <div className="w-full flex-col gap-4 animate-in fade-in">
      {/* Indicateur de tour caché */}
      {currentActorIsHidden && (
        <div className="text-center text-red-400 text-xs font-black uppercase tracking-widest animate-pulse pb-1">
          🙈 Une présence inconnue agit dans l&apos;ombre...
        </div>
      )}

      <div className="bg-stone-950 border border-red-900/40 p-4 rounded-xl shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-between gap-4 overflow-x-auto custom-scrollbar backdrop-blur-md">
        <div className="flex items-center gap-4">
          <span className="text-red-500 font-black shrink-0 animate-pulse uppercase tracking-widest text-sm">⚔️ Ciblez :</span>
          <div className="flex gap-3">
            {visibleCombatants.map((c: any) => {
              const isMe = c.id === id;
              // Est-ce le combattant dont c'est le tour ? (basé sur l'actor réel, pas l'index filtré)
              const isCurrentActorTurn = currentActor?.id === c.id;
              const isTargeted = targetId === c.id;
              const isDead = c.is_monster && c.hp <= 0;
              // Seuls les monstres vivants peuvent être ciblés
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
                  `}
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
          <button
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
