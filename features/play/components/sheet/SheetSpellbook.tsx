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
        hp: { max: maxHp, current: newHp },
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
  // État local pour les slots de sorts sélectionnés par l'utilisateur
  const [chosenSlots, setChosenSlots] = useState<Record<string, number>>({});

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

  // ── Mode Forme Sauvage / Grimoire ─────────────────────────────────────────────────────
  let displaySpells = spells;
  let displayTitle = "Sorts";
  let displayColor = "text-red-400";
  let displayBorderColor = "border-stone-800";
  let hideSlots = false;

  if (isWildShaped) {
    displaySpells = [];
    displayTitle = `🐾 Attaques — ${beastName}`;
    displayColor = "text-green-400";
    displayBorderColor = "border-green-900/40";
    hideSlots = true;

    if (beastData?.actions) {
      beastData.actions.forEach((action: any, i: number) => {
        const dmg = action.damage && action.damage.length > 0 ? action.damage[0] : null;
        displaySpells.push({
          id: `beast-action-${i}`,
          name: action.name,
          level: 0,
          data: {
            desc: [action.desc],
            damage: dmg ? { damage_dice: dmg.damage_dice, damage_type: dmg.damage_type } : null,
            range: action.desc, 
          },
          attack_bonus: action.attack_bonus,
          isBeastAction: true,
          usage: action.usage
        });
      });
    }

    if (beastData?.special_abilities) {
       beastData.special_abilities.forEach((sa: any, i: number) => {
         displaySpells.push({
          id: `beast-sa-${i}`,
          name: sa.name,
          level: 0,
          data: {
            desc: [sa.desc]
          },
          isBeastAction: true
        });
       });
    }
  }

  return (
    <section className={`bg-stone-950/80 p-4 rounded-lg border ${displayBorderColor} backdrop-blur-md shadow-inner`}>
      <h2 className={`text-xl font-bold font-serif ${displayColor} border-b ${displayBorderColor} pb-2 mb-3`}>{displayTitle}</h2>

      {spellSlots && Object.keys(spellSlots).length > 0 && !hideSlots && (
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
        {displaySpells.map((spell: any) => {
          const spellData = spell.data || spell;
          const isLevelTooHigh = spellData.level > 0 && spellData.level > maxSpellLevel;
          const availableSlots = Object.entries(spellSlots || {})
            .filter(([lvl, slot]: any) => parseInt(lvl) >= (spellData.level || 0) && slot.current > 0)
            .map(([lvl]) => parseInt(lvl)).sort((a, b) => a - b);
          const isBlocked = !spell.isBeastAction && (isLevelTooHigh || (spellData.level > 0 && availableSlots.length === 0));
          const rawSpellDesc = spellData.desc || [];
          const spellDescText = Array.isArray(rawSpellDesc) ? rawSpellDesc.join(" ") : String(rawSpellDesc);
          const spellMaxRange = extractRangeInCases((spellData.range || "") + " " + spellDescText);
          const spellOutOfRange = distanceToTarget !== null && distanceToTarget > spellMaxRange;

          const isCombat = campaign?.in_combat;
          const canCast = !isCombat || (isMyTurn && !hasAttacked && condFlags.canAct);
          const hasDamage = !!(spellData.damage || spell.isBeastAction);
          const shouldShowCastBtn = isCombat || !hasDamage;

          return (
            <div key={spell.id} className={`flex flex-col p-1.5 rounded border bg-stone-900 transition-all ${isLevelTooHigh ? 'border-red-900/50 opacity-40' : 'border-stone-800'}`}>
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center gap-2">
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${spellData.level === 0 ? 'bg-stone-800' : 'bg-red-900/50'}`}>
                    {spell.isBeastAction ? 'Attaque' : (spellData.level === 0 ? 'Tour' : `L${spellData.level}`)}
                  </span>
                  <span
                    onClick={() => setSelectedDetail(spell)}
                    className={`cursor-pointer hover:underline text-sm font-bold ${isBlocked ? 'text-stone-500' : 'text-stone-300'}`} data-testid={`span-set-selected-detail-${spell.id || spell.name || Math.random().toString(36).substring(7)}`}
                  >
                    {spell.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!spell.isBeastAction && spellData.level > 0 && availableSlots.length > 0 && !isBlocked && (
                    <select
                      value={chosenSlots[spell.id] || availableSlots[0]}
                      onChange={(e) => setChosenSlots({ ...chosenSlots, [spell.id]: parseInt(e.target.value) })}
                      className="bg-stone-950 border border-red-900/50 text-[10px] rounded px-1 outline-none font-bold"
                    >
                      {availableSlots.map((lvl: any) => (
                        <option key={lvl} value={lvl}>Slot {lvl}</option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => shareToChat(spell.name, spell.isBeastAction ? "🐾" : "✨", spellDescText)}
                    className="text-stone-400 hover:text-amber-100 bg-stone-800 p-1 rounded" data-testid={`btn-action-${spell.id || spell.name || Math.random().toString(36).substring(7)}`}
                  >
                    📢
                  </button>
                  {shouldShowCastBtn && (
                  <button
                    onClick={() => executeAutomatedSpell({
                      spell, caster: characterStore, campaign,
                      campaign_id: characterStore.campaign_id,
                      spellSlots, 
                      spellStats: spell.isBeastAction && spell.attack_bonus != null ? { ...spellStats, attack: spell.attack_bonus } : spellStats, 
                      roll3DDice, roll3DDiceDetailed,
                      requestAoETargets, rollCondition, setRollCondition,
                      setHasAttacked, addDiceLog, castSpell,
                      activeConditions: characterStore.conditions || [],
                      extractRangeInCases, getScaledDamage,
                      onSelfHeal: (amount: number) => characterStore.heal(amount),
                      chosenSlot: chosenSlots[spell.id] || availableSlots[0]
                    })}
                    disabled={!canCast || isBlocked || spellOutOfRange}
                    className={`text-[10px] font-black px-2 py-1 rounded ${
                      (!canCast || isBlocked)
                        ? 'bg-stone-950 text-stone-600'
                        : spellOutOfRange
                          ? 'bg-red-950/50 text-red-500'
                          : 'bg-red-900 border-red-950 text-amber-50 animate-pulse'
                    }`} data-testid={`btn-execute-automated-spell-${spell.id || spell.name || Math.random().toString(36).substring(7)}`}
                  >
                    {spellOutOfRange ? `TROP LOIN (${spellMaxRange}c)` : (spell.isBeastAction ? 'ATTAQUER' : 'INCANTER')}
                  </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
