/**
 * @file SheetSpellbook.tsx
 * Grimoire normal OU attaques de bête si le druide est en Forme Sauvage.
 */
import React, { useState, useEffect } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { extractRangeInCases, getScaledDamage } from "../../../../lib/dndMath";
import { executeAutomatedSpell } from "../SpellActionEngine";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function resolveAC(ac: any): string {
  if (Array.isArray(ac)) return String(ac[0]?.value ?? '?');
  if (typeof ac === 'object' && ac !== null) return String(ac.value ?? '?');
  return String(ac ?? '?');
}

function resolveHP(hp: any): number {
  if (typeof hp === 'object' && hp !== null) return hp.current ?? 0;
  return hp ?? 0;
}

// ─── Attaque de bête ───────────────────────────────────────────────────────────
async function executeBeastAttack({
  action, beastName, campaign_id, roll3DDice, addDiceLog, targetId, campaign
}: any) {
  const combatants = campaign?.combat_state?.combatants || [];
  const target = combatants.find((c: any) => c.id === targetId);

  if (!target) {
    addDiceLog(`⚠️ **${beastName}** — Aucune cible sélectionnée.`);
    return;
  }

  // 1. Jet d'attaque
  const attackRoll = await roll3DDice("1d20");
  const attackBonus = action.attack_bonus || 0;
  const attackTotal = attackRoll + attackBonus;
  const targetAC = Number(resolveAC(target.ac));

  let logMsg = `🐾 **${beastName}** — ${action.name} `;
  logMsg += `→ 🎯 ${target.name} : 🎲 1d20 (${attackRoll}) + ${attackBonus} = **${attackTotal}** vs CA ${targetAC}`;

  const isHit = attackTotal >= targetAC;
  logMsg += ` → ${isHit ? '✅ **Touché !**' : '❌ Raté'}`;

  if (isHit && action.damage?.length > 0) {
    let totalDmg = 0;
    const dmgParts: string[] = [];

    for (const dmg of action.damage) {
      // Parse "2d8+5", "2d8", "2d8-1"
      const match = dmg.damage_dice?.match(/(\d+)d(\d+)([+-]\d+)?/);
      if (match) {
        const rolled = await roll3DDice(`${match[1]}d${match[2]}`);
        const flat = match[3] ? parseInt(match[3]) : 0;
        const part = rolled + flat;
        totalDmg += part;
        const flatStr = flat > 0 ? `+${flat}` : flat < 0 ? `${flat}` : '';
        dmgParts.push(`${match[1]}d${match[2]} (${rolled})${flatStr} = **${part}** ${dmg.damage_type?.name || ''}`);
      }
    }

    logMsg += `\n💥 Dégâts : ${dmgParts.join(' + ')} → **${totalDmg} dégâts**`;

    // Appliquer les dégâts dans combat_state
    const updatedCombatants = combatants.map((c: any) => {
      if (c.id !== targetId) return c;
      const currentHp = resolveHP(c.hp);
      const maxHp = typeof c.hp === 'object' ? (c.hp.max ?? currentHp) : (c.max_hp ?? currentHp);
      const newHp = Math.max(0, currentHp - totalDmg);
      return {
        ...c,
        hp: typeof c.hp === 'object' ? { ...c.hp, current: newHp } : newHp,
      };
    });

    await supabase.from('campaigns').update({
      combat_state: { ...campaign.combat_state, combatants: updatedCombatants }
    }).eq('id', campaign_id);
  }

  addDiceLog(logMsg);
  if (campaign_id) {
    await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
  }
}

// ─── Composant principal ───────────────────────────────────────────────────────
export default function SheetSpellbook({
  characterStore, campaign, isMyTurn, hasAttacked, condFlags,
  distanceToTarget, rollCondition, setRollCondition, setHasAttacked,
  requestAoETargets, aoeRequest, setAoeRequest, getScaledDamage,
  addDiceLog, roll3DDice, roll3DDiceDetailed, setSelectedDetail,
  targetId
}: any) {
  const { spells, spellSlots, level, getSpellStats, castSpell, name, id: charId, campaign_id } = characterStore;
  const spellStats = getSpellStats();
  const beastData = characterStore.details?.beast_data;
  const beastName = characterStore.details?.beast_name;
  const isWildShaped = !!beastData;

  // Cible sélectionnée pour les attaques de bête
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");

  // Synchroniser avec la cible de la map si elle existe
  useEffect(() => {
    if (targetId) setSelectedTargetId(targetId);
  }, [targetId]);

  const maxSpellLevel = Object.entries(spellSlots || {})
    .filter(([, slot]: any) => (slot as any).max > 0)
    .reduce((max, [lvl]) => Math.max(max, parseInt(lvl)), 0);

  const shareToChat = async (spellName: string, icon: string, descText: string) => {
    if (!campaign_id) return;
    const cleanDesc = descText.length > 200 ? descText.substring(0, 200) + '...' : descText;
    await supabase.from('campaign_logs').insert({
      campaign_id,
      message: `📢 ${name} partage : ${icon} ${spellName}\n« ${cleanDesc} »`
    });
  };

  // ── Mode Forme Sauvage ─────────────────────────────────────────────────────
  if (isWildShaped) {
    const attackActions = (beastData.actions || []).filter((a: any) =>
      a.attack_bonus != null || a.damage?.length > 0
    );
    const otherActions = (beastData.actions || []).filter((a: any) =>
      a.attack_bonus == null && !a.damage?.length && a.name !== "Multiattack"
    );
    const multiattack = beastData.actions?.find((a: any) => a.name === "Multiattack");

    // Monstres vivants disponibles comme cibles
    const aliveCombatants = (campaign?.combat_state?.combatants || []).filter(
      (c: any) => c.is_monster && resolveHP(c.hp) > 0
    );
    const currentTarget = (campaign?.combat_state?.combatants || []).find(
      (c: any) => c.id === targetId
    );

    return (
      <section className="bg-stone-950/80 p-4 rounded-lg border border-green-900/40 backdrop-blur-md shadow-inner">
        <h2 className="text-xl font-bold font-serif text-green-400 border-b border-green-900/40 pb-2 mb-3">
          🐾 Attaques — {beastName}
        </h2>

        {/* Multiattaque */}
        {multiattack && (
          <div className="mb-3 p-2 bg-green-950/30 rounded border border-green-900/40 text-xs text-green-300">
            <span className="font-bold">Multiattaque : </span>{multiattack.desc}
          </div>
        )}
        {campaign?.in_combat && !targetId && (
          <div className="mb-3 p-2 bg-stone-900 border border-amber-900/40 rounded text-[11px] text-amber-600">
            🗺️ Cliquez sur un token ennemi sur la carte pour cibler.
          </div>
        )}
        {campaign?.in_combat && targetId && currentTarget && (
          <div className="mb-3 p-2 bg-red-950/30 border border-red-900/40 rounded text-[11px] text-red-300">
            🎯 Cible : <strong>{currentTarget.name}</strong> — PV {resolveHP(currentTarget.hp)} · CA {resolveAC(currentTarget.ac)}
          </div>
        )}

        {/* Sélecteur de cible */}
        {campaign?.in_combat && (
          <div className="mb-3">
            <p className="text-[10px] text-stone-500 font-bold uppercase mb-1">Cible</p>
            {aliveCombatants.length === 0 ? (
              <p className="text-[10px] text-stone-600 italic">Aucun ennemi en vie dans le combat.</p>
            ) : (
              <div className="grid grid-cols-2 gap-1">
                {aliveCombatants.map((c: any) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedTargetId(c.id)}
                    className={`p-2 text-left rounded border transition-all ${
                      selectedTargetId === c.id
                        ? 'bg-red-900/40 border-red-500 text-red-100'
                        : 'bg-stone-900 border-stone-700 hover:border-red-700 text-stone-300'
                    }`}
                  >
                    <div className="font-bold text-xs truncate">{c.name}</div>
                    <div className="text-[9px] text-stone-500">
                      PV {resolveHP(c.hp)} · CA {resolveAC(c.ac)}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {!currentTarget && aliveCombatants.length > 0 && (
              <p className="text-[10px] text-amber-600 mt-1">⚠ Sélectionnez une cible</p>
            )}
          </div>
        )}

        {/* Attaques */}
        <div className="flex flex-col gap-1 mb-3">
          {attackActions.map((action: any, i: number) => {
            const dmgSummary = action.damage
              ?.map((d: any) => `${d.damage_dice} ${d.damage_type?.name || ''}`)
              .join(' + ') || '';
            const canAttack = isMyTurn && !hasAttacked && condFlags.canAct && !!targetId;


            return (
              <div key={i} className="flex items-center justify-between p-2 rounded bg-stone-900 border border-green-900/30">
                <div>
                  <span className="text-sm font-bold text-green-200">{action.name}</span>
                  <div className="text-[10px] text-stone-400 mt-0.5">
                    {action.attack_bonus != null && `+${action.attack_bonus} pour toucher`}
                    {dmgSummary && ` · ${dmgSummary}`}
                  </div>
                </div>
                {campaign?.in_combat && (
                  <button
                    onClick={() => executeBeastAttack({
                      action, beastName, campaign_id, roll3DDice, addDiceLog,
                      targetId, campaign
                    })}
                    disabled={!canAttack}
                    title={!targetId ? "Cliquez sur une cible sur la carte" : `Attaquer ${currentTarget?.name ?? ''}`}
                    className={`text-[10px] font-black px-2 py-1 rounded transition-all whitespace-nowrap ${
                      !canAttack
                        ? 'bg-stone-950 text-stone-600 cursor-not-allowed'
                        : 'bg-green-900 border border-green-950 hover:bg-green-800 text-amber-50 animate-pulse'
                    }`}
                  >
                    ATTAQUER
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Capacités spéciales */}
        {otherActions.length > 0 && (
          <div className="flex flex-col gap-1">
            <p className="text-[10px] text-stone-500 font-bold uppercase mb-1">Capacités spéciales</p>
            {otherActions.map((action: any, i: number) => (
              <div key={i} className="p-2 rounded bg-stone-900 border border-stone-800">
                <span className="text-xs font-bold text-stone-300">{action.name}</span>
                {action.usage && (
                  <span className="ml-2 text-[9px] text-amber-600 font-bold">
                    Recharge {action.usage.min_value}+
                  </span>
                )}
                <p className="text-[10px] text-stone-500 mt-0.5 line-clamp-2">{action.desc}</p>
              </div>
            ))}
          </div>
        )}

        {/* Capacités passives */}
        {beastData.special_abilities?.length > 0 && (
          <div className="mt-3 flex flex-col gap-1">
            <p className="text-[10px] text-stone-500 font-bold uppercase mb-1">Capacités passives</p>
            {beastData.special_abilities.map((sa: any, i: number) => (
              <div key={i} className="p-2 rounded bg-stone-900 border border-stone-800">
                <span className="text-xs font-bold text-stone-400">{sa.name}</span>
                <p className="text-[10px] text-stone-500 mt-0.5 line-clamp-2">{sa.desc}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  // ── Mode normal : grimoire ─────────────────────────────────────────────────
  return (
    <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 backdrop-blur-md shadow-inner">
      <h2 className="text-xl font-bold font-serif text-red-400 border-b border-stone-800 pb-2 mb-3">Sorts</h2>

      {spellSlots && Object.keys(spellSlots).length > 0 && (
        <div className="mb-4 p-2 bg-stone-950/60 rounded-lg border border-red-900/40">
          <div className="flex flex-wrap gap-2">
            {Object.entries(spellSlots)
              .filter(([, slot]: any) => (slot as any).max > 0)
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
          const isBlocked = isLevelTooHigh || (spellData.level > 0 && availableSlots.length === 0);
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
                  <span
                    onClick={() => setSelectedDetail(spell)}
                    className={`cursor-pointer hover:underline text-sm font-bold ${isBlocked ? 'text-stone-500' : 'text-stone-300'}`}
                  >
                    {spell.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {spellData.level > 0 && availableSlots.length > 0 && !isBlocked && (
                    <select
                      id={`slot-select-${spell.id}`}
                      className="bg-stone-950 border border-red-900/50 text-[10px] rounded px-1 outline-none font-bold"
                      defaultValue={availableSlots[0]}
                    >
                      {availableSlots.map(lvl => (
                        <option key={lvl} value={lvl}>Slot {lvl}</option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => shareToChat(spell.name, "✨", spellDescText)}
                    className="text-stone-400 hover:text-amber-100 bg-stone-800 p-1 rounded"
                  >
                    📢
                  </button>
                  <button
                    onClick={() => executeAutomatedSpell({
                      spell, caster: characterStore, campaign,
                      campaign_id: characterStore.campaign_id,
                      spellSlots, spellStats, roll3DDice, roll3DDiceDetailed,
                      requestAoETargets, rollCondition, setRollCondition,
                      setHasAttacked, addDiceLog, castSpell,
                      activeConditions: characterStore.conditions || [],
                      extractRangeInCases, getScaledDamage,
                      onSelfHeal: (amount: number) => characterStore.heal(amount)
                    })}
                    disabled={!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct || spellOutOfRange}
                    className={`text-[10px] font-black px-2 py-1 rounded ${
                      (!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct)
                        ? 'bg-stone-950 text-stone-600'
                        : spellOutOfRange
                          ? 'bg-red-950/50 text-red-500'
                          : 'bg-red-900 border-red-950 text-amber-50 animate-pulse'
                    }`}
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