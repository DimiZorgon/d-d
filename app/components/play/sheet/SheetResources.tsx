/**
 * @file SheetResources.tsx
 * Gestion de la Santé, des Dés de vie et des Ressources de Classe.
 */
import React from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { calculateModifier } from "../../../../lib/dndMath";
import { RESOURCE_TO_CONDITION, CONDITIONS_DB, filterActiveConditions } from "../../../../lib/conditionEngine";

export default function SheetResources({
  characterStore,
  campaign,
  campaign_id,
  isMyTurn,
  currentRound,
  roll3DDice,
  addDiceLog
}: any) {
  const {
    name, level, hp, hitDice, stats, resources, useResource, shortRest, longRest, id
  } = characterStore;

  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  return (
    <div>
      {/* RESSOURCES DE CLASSE */}
      {resources && resources.length > 0 && (
        <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {resources.map((res: any) => (
            <div key={res.id} className="bg-stone-950 p-3 rounded-lg border border-amber-900/30 shadow-inner flex justify-between items-center">
              <div>
                <p className="text-[10px] text-amber-500 font-bold uppercase mb-1">Recharge : Repos {res.recharge === 'short' ? 'Court/Long' : 'Long'}</p>
                <span className="text-sm font-bold text-stone-300">{res.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-amber-100 font-mono text-xl">{res.current} <span className="text-stone-500 text-sm">/ {res.max}</span></span>
                <button
                  onClick={async () => {
                    useResource(res.id);
                    let logAddon = "";
                    const conditionId = RESOURCE_TO_CONDITION[res.id];
                    if (conditionId && campaign?.in_combat) {
                      const def = CONDITIONS_DB[conditionId];
                      const newCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };
                      const currentConditions = characterStore.conditions || [];
                      const activeConds = filterActiveConditions(currentConditions, currentRound);
                      if (!activeConds.some(c => c.id === conditionId)) {
                        const updated = [...activeConds, newCondition];
                        characterStore.setState({ conditions: updated });
                        if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
                        logAddon = ` (Effet actif: ${def.name}${def.duration ? ` — ${def.duration} rounds` : ''})`;
                      }
                    }
                    addDiceLog(`⚡ utilise : ${res.name}. ${res.description || ''}${logAddon}`);
                  }}
                  disabled={res.current <= 0 || (campaign?.in_combat && !isMyTurn)}
                  className={`text-[10px] font-black px-3 py-1.5 rounded shadow transition-all ${res.current <= 0 || (campaign?.in_combat && !isMyTurn) ? 'bg-stone-800 text-stone-600 cursor-not-allowed' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50'}`}
                >
                  UTILISER
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PV + REPOS */}
      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-stone-950 p-4 rounded-lg flex justify-between items-center border border-stone-800 shadow-inner">
          <div className="text-right flex-1">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1) / 4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-stone-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
          <button
            disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0}
            onClick={async () => {
              if ((hitDice?.current || 0) > 0) {
                const rollVal = await roll3DDice(`1d${hitDice?.type || 8}`);
                const h = Math.max(1, rollVal + calculateModifier(safeStats.con));
                shortRest(h);
                await supabase.from('campaign_logs').insert({ campaign_id, message: `🏕️ [${name}] prend un Repos Court et récupère ${h} PV.` });
              }
            }}
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat || (hitDice?.current || 0) <= 0 ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
          >
            <span className="font-black text-sm">REPOS COURT</span>
            <span className="text-[10px] opacity-80">Dés : {hitDice?.current || 0}/{hitDice?.max || 1}</span>
          </button>
          <button
            disabled={campaign?.in_combat}
            onClick={async () => {
              longRest();
              await supabase.from('campaign_logs').insert({ campaign_id, message: `🌙 [${name}] prend un Repos Long, Santé et Sorts restaurés !` });
            }}
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
          >
            <span className="font-black text-sm">REPOS LONG</span>
            <span className="text-[10px] opacity-80">Restauration totale</span>
          </button>
        </div>
      </section>
    </div>
  );
}
