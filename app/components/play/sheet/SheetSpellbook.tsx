/**
 * @file SheetSpellbook.tsx
 * Gestion du grimoire du personnage et de l'incantation via le moteur automatisé.
 */
import React from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { getSpellIcon } from "../../../../lib/iconEngine";
import { extractRangeInCases, getScaledDamage } from "../../../../lib/dndMath";
import { executeAutomatedSpell } from "../SpellActionEngine";

export default function SheetSpellbook({
  characterStore,
  campaign,
  isMyTurn,
  hasAttacked,
  condFlags,
  distanceToTarget,
  rollCondition,
  setRollCondition,
  setHasAttacked,
  requestAoETargets,
  aoeRequest,
  setAoeRequest,
  getScaledDamage,
  addDiceLog,
  roll3DDice,
  roll3DDiceDetailed,
  setSelectedDetail
}: any) {
  const { spells, spellSlots, level, getSpellStats, castSpell, name, id: charId, campaign_id } = characterStore;
  const spellStats = getSpellStats();

  const maxSpellLevel = Object.entries(spellSlots || {})
    .filter(([, slot]: any) => slot.max > 0)
    .reduce((max, [lvl]) => Math.max(max, parseInt(lvl)), 0);

  const shareToChat = async (spellName: string, icon: string, descText: string) => {
    if (!campaign_id) return;
    const cleanDesc = descText.length > 200 ? descText.substring(0, 200) + '...' : descText;
    const msg = `📢 ${name} partage : ${icon} ${spellName}\n« ${cleanDesc} »`;
    await supabase.from('campaign_logs').insert({ campaign_id, message: msg });
  };

  return (
    <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 backdrop-blur-md shadow-inner">
      <h2 className="text-xl font-bold font-serif text-red-400 border-b border-stone-800 pb-2 mb-3">Sorts</h2>

      {spellSlots && Object.keys(spellSlots).length > 0 && (
        <div className="mb-4 p-2 bg-stone-950/60 rounded-lg border border-red-900/40">
          <div className="flex flex-wrap gap-2">
            {Object.entries(spellSlots)
              .filter(([, slot]: any) => slot.max > 0)
              .sort(([a], [b]) => parseInt(a) - parseInt(b))
              .map(([lvl, slot]: any) => (
                <div key={lvl} className="flex flex-col items-center bg-stone-900 border border-red-900/50 rounded-lg px-2 py-1 min-w-[40px]">
                  <span className="text-[9px] text-red-400 font-black uppercase mb-1">Niv {lvl}</span>
                  <span className={`text-xs font-mono font-bold ${slot.current === 0 ? 'text-red-500' : 'text-amber-100'}`}>
                    {slot.current}/{slot.max}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        {spells.map((spell: any) => {
          const spellData = spell.data || spell;
          const isLevelTooHigh = spellData.level > 0 && spellData.level > maxSpellLevel;

          const availableSlots = Object.entries(spellSlots || {})
            .filter(([lvl, slot]: any) => parseInt(lvl) >= (spellData.level || 0) && slot.current > 0)
            .map(([lvl]) => parseInt(lvl)).sort((a, b) => a - b);

          const isSlotUnavailable = spellData.level > 0 && availableSlots.length === 0;
          const isBlocked = isLevelTooHigh || isSlotUnavailable;
          const spellDescText = (spellData.desc || []).join(" ");
          const spellMaxRange = extractRangeInCases((spellData.range || "") + " " + spellDescText);
          const spellOutOfRange = distanceToTarget !== null && distanceToTarget > spellMaxRange;

          return (
            <div key={spell.id} className={`flex flex-col p-1.5 rounded border bg-stone-900 transition-all ${isLevelTooHigh ? 'border-red-900/50 opacity-40' : 'border-stone-800'}`}>
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-2">
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${spellData.level === 0 ? 'bg-stone-800' : 'bg-red-900/50'}`}>
                    {spellData.level === 0 ? 'Tour' : `L${spellData.level}`}
                  </span>
                  <span onClick={() => setSelectedDetail(spell)} className={`cursor-pointer hover:underline text-sm font-bold ${isBlocked ? 'text-stone-500' : 'text-stone-300'}`}>
                    {spell.name}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {spellData.level > 0 && availableSlots.length > 0 && !isBlocked && (
                    <select id={`slot-select-${spell.id}`} className="bg-stone-950 border border-red-900/50 text-[10px] rounded px-1 outline-none font-bold" defaultValue={availableSlots[0]}>
                      {availableSlots.map(lvl => <option key={lvl} value={lvl}>Slot {lvl}</option>)}
                    </select>
                  )}
                  <button onClick={() => shareToChat(spell.name, "✨", spellDescText)} className="text-stone-400 hover:text-amber-100 bg-stone-800 p-1 rounded">📢</button>
                  <button
                    onClick={() => executeAutomatedSpell({
                      spell, caster: characterStore, campaign, campaign_id: characterStore.campaign_id,
                      spellSlots, spellStats, roll3DDice, roll3DDiceDetailed, requestAoETargets,
                      rollCondition, setRollCondition, setHasAttacked, addDiceLog, castSpell,
                      activeConditions: characterStore.conditions || [], extractRangeInCases, getScaledDamage,
                      onSelfHeal: (amount: number) => characterStore.heal(amount)
                    })}
                    disabled={!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct || spellOutOfRange}
                    className={`text-[10px] font-black px-2 py-1 rounded ${(!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct) ? 'bg-stone-950 text-stone-600' : spellOutOfRange ? 'bg-red-950/50 text-red-500' : 'bg-red-900 border-red-950 text-amber-50 animate-pulse'}`}
                  >
                    {spellOutOfRange ? `TROP LOIN (${spellMaxRange}c)` : 'INCANTER'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
