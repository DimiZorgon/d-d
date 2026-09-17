/**
 * @file SheetStats.tsx
 * Affichage des caractéristiques (FOR, DEX, CON...) et jets de dés associés.
 */
import React from "react";
import { calculateModifier } from "../../../../lib/dndMath";
import { checkAdvantage, combineRollConditions } from "../../../../lib/conditionEngine";

export default function SheetStats({
  characterStore,
  activeConditions,
  rollCondition,
  setRollCondition,
  roll3DDiceDetailed,
  addDiceLog,
  forcedCond
}: any) {
  const { stats } = characterStore;
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  return (
    <section>
      <div className="grid grid-cols-3 md:grid-cols-6 gap-2 md:gap-4">
        {Object.entries(safeStats).map(([statName, score]) => {
          const modifier = calculateModifier(score as number);
          const engineCond = checkAdvantage(activeConditions, `roll.${statName}`);
          let finalCond = rollCondition;
          if (rollCondition === 'normal') {
            finalCond = combineRollConditions(engineCond, forcedCond || 'normal');
          }
          const adv = finalCond !== 'normal';

          return (
            <div key={statName} className={`bg-stone-800/50 p-2 md:p-4 rounded-lg text-center border transition-all ${adv ? finalCond === 'avantage' ? 'border-amber-500/60' : 'border-red-500/60' : 'border-stone-800 shadow-inner'
              }`}>
              <h3 className="uppercase font-bold font-serif text-stone-400 mb-1 text-[10px] md:text-xs">{statName}</h3>
              {adv && (
                <p className={`text-[8px] font-black uppercase mb-0.5 ${finalCond === 'avantage' ? 'text-green-400' : 'text-red-400'}`}>
                  {finalCond === 'avantage' ? '▲ AVT' : '▼ DES'}
                </p>
              )}
              <button data-testid="btn-sheetstats-1"
                onClick={async () => {
                  let baseRoll = 0;
                  if (finalCond === 'normal') {
                    const { rawResults } = await roll3DDiceDetailed("1d20");
                    baseRoll = rawResults[0]?.value || 0;
                  } else {
                    const { rawResults } = await roll3DDiceDetailed("2d20");
                    const r1 = rawResults[0]?.value || 0;
                    const r2 = rawResults[1]?.value || 0;
                    baseRoll = finalCond === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
                  }
                  const rollFormula = `1d20 ${modifier >= 0 ? "+" : "-"} ${Math.abs(modifier)}`;
                  addDiceLog(`${statName.toUpperCase()} : 🎲 ${rollFormula} -> ${baseRoll + modifier}${finalCond !== 'normal' ? ` (${finalCond})` : ''}`);
                  setRollCondition('normal');
                }}
                className="text-xl md:text-3xl font-black text-amber-100 mb-2 hover:text-amber-400 cursor-pointer"
              >
                {modifier >= 0 ? `+${modifier}` : modifier}
              </button>
              <div className="text-[10px] text-stone-500 font-bold">{score as number}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
