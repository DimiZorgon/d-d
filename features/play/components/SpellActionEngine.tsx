/**
 * @file SpellActionEngine.tsx
 * Moteur de résolution automatisé pour les sorts, gérant le ciblage, les dégâts, 
 * les jets de sauvegarde et les effets sur la grille.
 */
import { supabase } from "../../../lib/supabaseClient";
import { calculateProficiencyBonus, getScaledHealing } from "../../../lib/dndMath";
import type { RollCondition } from "../../../lib/dndMath";
import { CONDITIONS_DB, checkAdvantage, combineRollConditions, applyResistances, getConditionFlags, SPELL_TO_CONDITION } from "../../../lib/conditionEngine";
import type { ActiveCondition } from "../../../lib/conditionEngine";
import { getActiveMap } from "../../../lib/mapStateUtils";
import {
  getAttackMissDamageMultiplier,
  getSaveDamageMultiplier,
  getSleepHpPoolFormula,
  getSpellResolutionKind,
  isSleepImmune,
  isSelfRange,
  resolveSpellArea,
  selectSleepTargets,
} from "../../../lib/spellRules";
import type { SpellCatalogData } from "../../../lib/spellRules";

interface SpellEntry extends SpellCatalogData {
  id?: string;
  name: string;
  level: number;
  description?: string | string[];
  data?: SpellCatalogData;
  isBeastAction?: boolean;
}

interface SpellCombatant {
  id: string;
  name: string;
  hp?: number | { current?: number; max?: number };
  max_hp?: number;
  ac?: number;
  stats?: Record<string, number>;
  active_conditions?: ActiveCondition[];
  conditions?: ActiveCondition[];
  forced_condition?: RollCondition;
  is_monster?: boolean;
  is_hidden?: boolean;
  xp?: number;
  data?: {
    xp?: number;
    type?: string;
    race?: string;
    condition_immunities?: unknown;
  };
  details?: { race?: string };
  [key: string]: unknown;
}

interface SpellCampaign {
  map_state?: unknown;
  combat_state: {
    combatants: SpellCombatant[];
    round?: number;
    turn_index: number;
  };
}

interface SpellStats {
  attack: number;
  dc: number;
}

interface MapToken {
  id: string;
  x: number;
  y: number;
}

interface DetailedDiceRoll {
  rawResults: { value: number }[];
}

function getCombatantCurrentHp(combatant: SpellCombatant): number {
  return typeof combatant.hp === 'number'
    ? combatant.hp
    : combatant.hp?.current ?? 0;
}

/**
 * Renvoie une couleur RGBA pour le gabarit de zone selon le type de dégâts.
 */
export const getAoEColor = (damageType?: string, desc?: string): string => {
  const type = damageType?.toLowerCase() || "";
  const d = desc?.toLowerCase() || "";
  
  if (type.includes("fire") || type.includes("feu") || d.includes("feu") || d.includes("flamme")) return "rgba(239, 68, 68, 0.5)"; // Rouge
  if (type.includes("cold") || type.includes("froid") || d.includes("froid") || d.includes("glace")) return "rgba(59, 130, 246, 0.5)"; // Bleu
  if (type.includes("poison") || type.includes("acid") || type.includes("acide") || type.includes("vibrant")) return "rgba(34, 197, 94, 0.5)"; // Vert
  if (type.includes("lightning") || type.includes("foudre") || type.includes("thunder") || type.includes("tonnerre")) return "rgba(168, 85, 247, 0.5)"; // Violet
  if (type.includes("radiant") || d.includes("soin") || d.includes("heal")) return "rgba(234, 179, 8, 0.5)"; // Doré/Jaune
  if (type.includes("necrotic") || type.includes("nécrotique")) return "rgba(31, 41, 55, 0.7)"; // Gris foncé
  
  return "rgba(220, 38, 38, 0.5)"; // Rouge par défaut (Danger)
};

interface SpellActionParams {
  spell: SpellEntry;
  caster: SpellCombatant & { level: number };
  campaign: SpellCampaign;
  campaign_id: string;
  spellStats: SpellStats;
  roll3DDice: (formula: string) => Promise<number>;
  roll3DDiceDetailed: (formula: string) => Promise<DetailedDiceRoll>;
  requestAoETargets: (
    type: string,
    sizeCases: number,
    sourceToken?: MapToken,
    maxRangeCases?: number,
    color?: string,
    normalRangeCases?: number,
    label?: string,
    allowSelfTarget?: boolean
  ) => Promise<MapToken[]>;
  rollCondition: RollCondition;
  setRollCondition: (cond: RollCondition) => void;
  setHasAttacked: (val: boolean) => void;
  addDiceLog: (msg: string) => void;
  castSpell: (spell: SpellEntry, slot: number) => void;
  activeConditions: ActiveCondition[];
  extractRangeInCases: (text: string) => number;
  getScaledDamage: (spell: SpellEntry, level: number, slot: number) => string | null;
  onSelfHeal?: (amount: number) => void;
  chosenSlot?: number; // ✅ Passé en paramètre au lieu de lecture DOM
}

/**
 * Exécute la logique complète d'un sort, incluant le ciblage sur la map,
 * les jets de dés et la mise à jour de la base de données.
 */
export const executeAutomatedSpell = async ({
  spell, caster, campaign, campaign_id, spellStats,
  roll3DDice, roll3DDiceDetailed, requestAoETargets, rollCondition,
  setRollCondition, setHasAttacked, addDiceLog, castSpell,
  activeConditions, extractRangeInCases, getScaledDamage,
  onSelfHeal, chosenSlot: passedSlot
}: SpellActionParams) => {
  const spellData = spell.data || spell;
  const spellKey = spellData.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
  const mappedSpellCondition = SPELL_TO_CONDITION[spellKey];
  const resolutionKind = getSpellResolutionKind(spellData);
  
  // 1. Détermination du slot utilisé
  const chosenSlot = passedSlot ?? spellData.level ?? spell.level;

  const descVal = spellData.desc || spell.description || [];
  const spellText = (Array.isArray(descVal) ? descVal.join(" ") : String(descVal)).toLowerCase();
  const rangeStr = spellData.range || "";
  const selfTarget = isSelfRange(rangeStr);
  const maxRange = extractRangeInCases(rangeStr);
  const activeMap = getActiveMap(campaign?.map_state);
  const myToken = (activeMap?.tokens || []).find((tok: MapToken) => tok.id === caster.id);

  let targetsToHit: SpellCombatant[] = [];
  const spellArea = resolveSpellArea(spellData, spellText);
  const aoeMatch = spellArea !== null;

  const damageType = spellData.damage?.damage_type?.index || spellData.damage?.damage_type?.name;
  const aoeColor = getAoEColor(damageType, spellText);

  // Cas particuliers : Multi-shot (Eldritch Blast, etc.)
  const MULTI_SHOT_SPELLS: Record<string, (lvl: number, slot: number) => { count: number, damagePerShot: string }> = {
    "eldritch-blast": (lvl) => ({ count: lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1, damagePerShot: "1d10" }),
    "magic-missile": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 1), damagePerShot: "1d4+1" }),
    "scorching-ray": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 2), damagePerShot: "2d6" })
  };
  const multiShotConfig = MULTI_SHOT_SPELLS[spellKey];

  // === DÉTECTION SOIN  ===
const isHealingSpell = resolutionKind === 'healing' || (!spellData.damage && (
  !!spellData.heal_at_slot_level ||
  !!spellData.heal_at_character_level ||
  spellText.includes("regains") ||
  spellText.includes("soigne") ||
  spellText.includes("récupère")
));

  // 2. Ciblage
  if (selfTarget && !aoeMatch && !multiShotConfig) {
    targetsToHit = campaign.combat_state.combatants.filter((combatant) => combatant.id === caster.id);
  } else if (multiShotConfig) {
    const { count } = multiShotConfig(caster.level, chosenSlot);
    for (let i = 0; i < count; i++) {
      const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange, aoeColor);
      if (caughtTokens && caughtTokens.length > 0) {
        const hitTarget = campaign.combat_state.combatants.find((combatant) => combatant.id === caughtTokens[0].id);
        if (hitTarget) targetsToHit.push(hitTarget);
      }
    }
  } else if (aoeMatch) {
     const caughtTokens = await requestAoETargets(spellArea.type, spellArea.sizeCases, myToken, maxRange, aoeColor);
     targetsToHit = campaign.combat_state.combatants.filter((combatant) => caughtTokens.some((token) => token.id === combatant.id));
  } else {
     const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange, aoeColor, undefined, undefined, isHealingSpell);
     targetsToHit = campaign.combat_state.combatants.filter((combatant) => caughtTokens.some((token) => token.id === combatant.id));
  }

  if (!isHealingSpell && !selfTarget && !aoeMatch) {
    targetsToHit = targetsToHit.filter(t => t.id !== caster.id);
  }
  if (targetsToHit.length === 0) {
    addDiceLog(`⚠️ **${spell.name}** : aucune cible sélectionnée; le sort n'a pas été dépensé.`);
    return;
  }

  let sleepPool = 0;
  let sleepAffectedIds = new Set<string>();
  if (resolutionKind === 'sleep') {
    sleepPool = await roll3DDice(getSleepHpPoolFormula(chosenSlot));
    sleepAffectedIds = selectSleepTargets(
      targetsToHit.map((target) => {
        return {
          id: target.id,
          hitPoints: getCombatantCurrentHp(target),
          immune: isSleepImmune(
            target.data?.type || target.type,
            target.data?.condition_immunities || target.condition_immunities,
            target.race || target.data?.race || target.details?.race
          ),
        };
      }),
      sleepPool
    );
  }

  // 3. Application du sort
  if (!spell.isBeastAction) castSpell(spell, chosenSlot);
  let logMsg = spell.isBeastAction 
    ? `🐾 **${caster.name}** utilise **${spell.name}**. `
    : `🔥 **${caster.name}** incante **${spell.name}** (Lvl ${chosenSlot}). `;
  if (aoeMatch) logMsg += `*(Zone: ${targetsToHit.length} cibles)* `;
  
  let updatedCombatants = [...campaign.combat_state.combatants];
  let totalGainedXp = 0;

  // Pre-roll dégâts si c'est une AoE (dégâts identiques pour tous)
  let aoeDamage: number | null = null;
  if (aoeMatch && spellData.damage && resolutionKind !== 'sleep' && resolutionKind !== 'utility') {
     const rawDamageStr = getScaledDamage(spell, caster.level, chosenSlot);
     const dmgMatch = rawDamageStr?.match(/(\d+)d(\d+)/);
     if (dmgMatch) {
       const diceCount = parseInt(dmgMatch[1]);
       const face = parseInt(dmgMatch[2]);
       const bonusMatch = rawDamageStr?.match(/\+\s*(\d+|MOD)/i);
       const flatBonus = bonusMatch ? (bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(caster.level) : parseInt(bonusMatch[1])) : 0;
       aoeDamage = (await roll3DDice(`${diceCount}d${face}`)) + flatBonus;
     }
  }

  for (const target of targetsToHit) {
    const tIndex = updatedCombatants.findIndex(c => c.id === target.id);
    if (tIndex === -1) continue;
    const t = { ...updatedCombatants[tIndex] };
    let isHit = false;
    let damageToApply = 0;
    let isCrit = false;
    let missDamageMultiplier = 1;
    let saveSucceeded = false;
    let applyCondition = true;
    let targetLog = `\n➤ **${t.name}** : `;

    // Détection des soins (damage_type ou mots-clés description)
    const isHealing = damageType?.toLowerCase() === "healing" || 
                      spellText.includes("soigne") || 
                      spellText.includes("regains") || 
                      spellText.includes("rend") ||
                      !!spellData.heal_at_slot_level || 
                      !!spellData.heal_at_character_level;

    // Résolution Attaque vs Sauvegarde
    if (isHealing) {
      isHit = true; // Réussite automatique pour les soins
    } else if (resolutionKind === 'attack') {
      // Jet d'attaque
      const myCombatant = campaign.combat_state.combatants.find((combatant) => combatant.id === caster.id);
      const casterFlags = getConditionFlags(activeConditions || []);
      const targetFlags = getConditionFlags(t.active_conditions || []);

      const forcedCond = myCombatant?.forced_condition || 'normal';
      const engineCond = checkAdvantage(activeConditions, 'attack.spell');
      let finalCond = rollCondition;
      if (rollCondition === 'normal') {
        finalCond = combineRollConditions(engineCond, forcedCond);
      }
      
      let baseRoll = 10;
      if (finalCond === 'normal') {
        baseRoll = await roll3DDice("1d20");
      } else {
        const { rawResults } = await roll3DDiceDetailed("2d20");
        const r1 = rawResults[0]?.value;
        const r2 = rawResults[1]?.value;
        baseRoll = finalCond === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
      }

      // Calcul des bonus de dés (ex: Béni +1d4)
      let bonusDiceValue = 0;
      for (const formula of casterFlags.rollBonusDice) {
        const sign = formula.startsWith("-") ? -1 : 1;
        const unsignedFormula = formula.replace(/^-/, "");
        const bonus = unsignedFormula.includes("d")
          ? await roll3DDice(unsignedFormula)
          : parseInt(unsignedFormula);
        bonusDiceValue += sign * bonus;
      }

      const totalHit = baseRoll + spellStats.attack + bonusDiceValue;
      const targetAC = (t.ac || 10) + targetFlags.acBonus;
      const attackHits = baseRoll === 20 || totalHit >= targetAC;
      isHit = attackHits;
      if (!attackHits) {
        const partialDamage = getAttackMissDamageMultiplier(spellKey);
        if (partialDamage > 0) {
          isHit = true;
          applyCondition = false;
          missDamageMultiplier = partialDamage;
        }
      }
      isCrit = baseRoll === 20;
      targetLog += `🎲 1d20${spellStats.attack >= 0 ? '+' : ''}${spellStats.attack}${bonusDiceValue !== 0 ? (bonusDiceValue > 0 ? '+' : '') + bonusDiceValue : ''} = ${totalHit} (vs CA ${targetAC}). `;
      if (!attackHits && missDamageMultiplier < 1) targetLog += 'Raté : dégâts initiaux réduits de moitié. ';
      else targetLog += attackHits ? 'Touché. ' : 'Raté. ';

    } else if (spellData.dc) {
      // Jet de Sauvegarde
      const targetFlags = getConditionFlags(t.active_conditions || []);
      const statKey = (spellData.dc.dc_type?.index || spellData.dc.dc_type?.name || "wis").toLowerCase().substring(0, 3);
      const directStat = t[statKey];
      const targetScore = t.stats?.[statKey] ?? (typeof directStat === 'number' ? directStat : 10);
      const saveMod = Math.floor((targetScore - 10) / 2);
      const autoFail = (statKey === 'str' && targetFlags.autoFailStr)
        || (statKey === 'dex' && targetFlags.autoFailDex);
      const saveCondition = checkAdvantage(t.active_conditions || [], `save.${statKey}`);
      let d20 = 0;
      if (!autoFail && saveCondition === 'normal') {
        d20 = await roll3DDice("1d20");
      } else if (!autoFail) {
        const { rawResults } = await roll3DDiceDetailed("2d20");
        const firstRoll = rawResults[0]?.value || 1;
        const secondRoll = rawResults[1]?.value || 1;
        d20 = saveCondition === 'avantage'
          ? Math.max(firstRoll, secondRoll)
          : Math.min(firstRoll, secondRoll);
      }

      // Calcul des bonus de dés (ex: Béni +1d4)
      let bonusDiceValue = 0;
      if (!autoFail) for (const formula of targetFlags.rollBonusDice) {
        const sign = formula.startsWith("-") ? -1 : 1;
        const unsignedFormula = formula.replace(/^-/, "");
        const bonus = unsignedFormula.includes("d")
          ? await roll3DDice(unsignedFormula)
          : parseInt(unsignedFormula);
        bonusDiceValue += sign * bonus;
      }

      const totalSave = d20 + saveMod + bonusDiceValue;
      
      saveSucceeded = !autoFail && totalSave >= spellStats.dc;
      const saveDamageMultiplier = getSaveDamageMultiplier(saveSucceeded, spellData.dc.dc_success);
      isHit = !saveSucceeded || (Boolean(spellData.damage) && saveDamageMultiplier > 0);
      applyCondition = !saveSucceeded;
      targetLog += autoFail
        ? `🛡️ JS ${statKey.toUpperCase()} échoué automatiquement. `
        : `🛡️ JS ${statKey.toUpperCase()} (Jet: ${totalSave} vs DD ${spellStats.dc}). `;
    } else if (resolutionKind === 'sleep') {
      isHit = sleepAffectedIds.has(t.id);
    } else {
      isHit = true; // Sort automatique
    }

    if (isHit) {
      if (resolutionKind === 'sleep') {
        targetLog += `💤 ${spell.name} : ${t.name} est affecté par un seuil de ${sleepPool} PV. `;
      } else if (spellData.damage && resolutionKind !== 'utility') {
        const damageStr = multiShotConfig ? multiShotConfig(caster.level, chosenSlot).damagePerShot : getScaledDamage(spell, caster.level, chosenSlot);
        const dmgMatch = damageStr?.match(/(\d+)d(\d+)/);
        
        if (dmgMatch) {
          const diceCount = parseInt(dmgMatch[1]) * (isCrit ? 2 : 1);
          const face = parseInt(dmgMatch[2]);
          let rawDmg = (aoeDamage !== null && !isCrit) ? aoeDamage : await roll3DDice(`${diceCount}d${face}`);
          
          if (aoeDamage === null || isCrit) {
            const bonusMatch = damageStr?.match(/\+\s*(\d+|MOD)/i);
            const flatBonus = bonusMatch ? (bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(caster.level) : parseInt(bonusMatch[1])) : 0;
            rawDmg += flatBonus;
          }
          
          const saveMultiplier = spellData.dc
            ? getSaveDamageMultiplier(saveSucceeded, spellData.dc.dc_success)
            : 1;
          damageToApply = applyResistances(Math.floor(rawDmg * saveMultiplier * missDamageMultiplier), damageType, t);
          targetLog += `💥 **${damageToApply}** dégâts ${damageType || ''}. `;
          if (spellKey === 'acid-arrow' && missDamageMultiplier === 1) {
            targetLog += 'Appliquer 2d4 dégâts d’acide à la fin du prochain tour de la cible. ';
          }
          
          const curHp = getCombatantCurrentHp(t);
          const maxHp = typeof t.hp === 'object' && t.hp !== null ? (t.hp.max || curHp) : (t.max_hp || curHp);
          t.hp = { max: maxHp, current: Math.max(0, curHp - damageToApply) };
        }
      } else if (spellData.heal_at_slot_level || spellData.heal_at_character_level) {
        // Soin structuré SRD (ex: Cure Wounds, Healing Word...)
        const healStr = getScaledHealing(spell, caster.level, chosenSlot);
        if (healStr) {
          const dmgMatch = healStr.match(/(\d+)d(\d+)/);
          let healAmount = 0;
          if (dmgMatch) {
            const diceCount = parseInt(dmgMatch[1]);
            const face = parseInt(dmgMatch[2]);
            const rolled = await roll3DDice(`${diceCount}d${face}`);
            const bonusMatch = healStr.match(/\+\s*(\d+|MOD)/i);
            const spellMod = spellStats.attack - calculateProficiencyBonus(caster.level);
            const flatBonus = bonusMatch
              ? (bonusMatch[1].toUpperCase() === "MOD" ? spellMod : parseInt(bonusMatch[1]))
              : 0;
            healAmount = rolled + flatBonus;
            targetLog += `💚 ${spell.name} : 🎲 ${diceCount}d${face} (${rolled}) + ${flatBonus} = **${healAmount} PV** soignés. `;
          }

          const currentHp = getCombatantCurrentHp(t);
          const maxHp = typeof t.hp === 'object' && t.hp !== null ? (t.hp.max || currentHp) : (t.max_hp || currentHp || 999);
          const newHpVal = Math.min(maxHp, currentHp + healAmount);
          t.hp = { max: maxHp, current: newHpVal };

          // Mise à jour du store local si le caster se soigne lui-même
          if (t.id === caster.id && onSelfHeal) onSelfHeal(healAmount);
        }

      } else if (isHealing) {
        // Fallback : soin détecté par mots-clés (desc sans heal_at_slot_level)
        const dmgMatch = spellText.match(/(\d+)d(\d+)/);
        const spellMod = spellStats.attack - calculateProficiencyBonus(caster.level);
        let rolled = 0;
        let healAmount = spellMod;

        if (dmgMatch) {
          rolled = await roll3DDice(`${dmgMatch[1]}d${dmgMatch[2]}`);
          healAmount = rolled + spellMod;
        }
        targetLog += `💚 ${spell.name} : 🎲 ${dmgMatch ? `${dmgMatch[1]}d${dmgMatch[2]} (${rolled})` : '—'} + ${spellMod} = **${healAmount} PV** soignés. `;

        const currentHp = getCombatantCurrentHp(t);
        const maxHp = typeof t.hp === 'object' && t.hp !== null ? (t.hp.max || currentHp) : (t.max_hp || currentHp || 999);
        const newHpVal = Math.min(maxHp, currentHp + healAmount);
        t.hp = { max: maxHp, current: newHpVal };

        if (t.id === caster.id && onSelfHeal) onSelfHeal(healAmount);

      } else {
        const condLabel = mappedSpellCondition
          ? CONDITIONS_DB[mappedSpellCondition]?.name || mappedSpellCondition
          : null;
        targetLog += condLabel
          ? `✨ ${spell.name} : ${condLabel} appliqué. `
          : `✨ ${spell.name} : effet non automatisé, résolution manuelle requise. `;
      }

      // Application des conditions du sort (Mappage intelligent)
      const spellName = spell.name.toLowerCase();
      let spellConditionId = mappedSpellCondition;
      
      // Mappage de secours pour les noms de sorts communs
      if (!spellConditionId) {
        if (spellName.includes("bless") || spellName.includes("bénédiction")) spellConditionId = "blessed";
        else if (spellName.includes("bane") || spellName.includes("fléau")) spellConditionId = "baned";
        else if (spellName.includes("haste") || spellName.includes("hâte")) spellConditionId = "hasted";
        else if (spellName.includes("slow") || spellName.includes("lent")) spellConditionId = "slowed";
        else if (spellName.includes("shield") || spellName.includes("bouclier")) spellConditionId = "shielded";
      }

      if (spellConditionId && applyCondition) {
        const def = CONDITIONS_DB[spellConditionId];
        if (def) {
          const newCond = { 
            id: def.id, 
            name: def.name, 
            startRound: campaign.combat_state.round || 1, 
            durationRounds: spellKey === 'sleep' ? 10 : def.duration,
            saveDc: spellStats.dc // Ajout du DD
          };
          const existingConds = t.active_conditions || t.conditions || [];
          if (!existingConds.some((condition) => condition.id === newCond.id)) {
            t.active_conditions = [...existingConds, newCond];
            t.conditions = t.active_conditions; // Synchroniser les deux champs
          }
          targetLog += `[État: ${def.name}] `;
        }
      } else if (!spellConditionId && applyCondition) {
        // Détection dynamique des conditions dans la description
        const conditionsRegex = /(blinded|charmed|deafened|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious|aveuglé|charmé|assourdi|effrayé|agrippé|neutralisé|invisible|paralysé|pétrifié|empoisonné|à terre|entravé|étourdi|inconscient)/i;
        const condMatch = spellText.match(conditionsRegex);
        if (condMatch && isHit) {
          let condName = condMatch[1].toLowerCase();
          const frToEn: Record<string, string> = { 'aveuglé': 'blinded', 'charmé': 'charmed', 'assourdi': 'deafened', 'effrayé': 'frightened', 'agrippé': 'grappled', 'neutralisé': 'incapacitated', 'paralysé': 'paralyzed', 'pétrifié': 'petrified', 'empoisonné': 'poisoned', 'à terre': 'prone', 'entravé': 'restrained', 'étourdi': 'stunned', 'inconscient': 'unconscious' };
          condName = frToEn[condName] || condName;
          
          const def = CONDITIONS_DB[condName];
          if (def) {
             const newCond = { 
               id: def.id, 
               name: def.name, 
               startRound: campaign.combat_state.round || 1, 
               durationRounds: def.duration || 10,
               saveDc: spellStats.dc // Ajout du DD
             };
             const existingConds = t.active_conditions || t.conditions || [];
            if (!existingConds.some((condition) => condition.id === newCond.id)) {
              t.active_conditions = [...existingConds, newCond];
              t.conditions = t.active_conditions; // Synchroniser les deux champs
            }
             targetLog += `[État: ${def.name}] `;
          }
        }
      }

      // Check concentration du target
      if (damageToApply > 0 && t.active_conditions?.some((condition) => condition.id === "concentration")) {
        const conMod = Math.floor((((t.stats?.con || 10) - 10) / 2));
        const dc = Math.max(10, Math.floor(damageToApply / 2));
        const roll = await roll3DDice("1d20");
        if (roll + conMod < dc) {
          t.active_conditions = t.active_conditions.filter((condition) => condition.id !== "concentration");
          targetLog += `🧠 Concentration perdue ! `;
        }
      }

      const checkHp = getCombatantCurrentHp(t);
      if (t.is_monster && checkHp <= 0) {
        targetLog += `💀 MEURT ! `;
        totalGainedXp += (t.data?.xp || t.xp || 0);
      }
    } else {
      targetLog += resolutionKind === 'sleep'
        ? `Sommeil n'affecte pas cette cible. `
        : saveSucceeded
          ? `✅ Réussite à la sauvegarde. `
          : `✅ Évité. `;
    }

    updatedCombatants[tIndex] = t;
    logMsg += targetLog;
  }

  // === PERSISTANCE HP DES JOUEURS DANS LA TABLE CHARACTERS ===
  for (const combatant of updatedCombatants) {
    if (!combatant.is_monster) {
      // On relit les HP depuis la table pour garantir la structure { max, current }
      const { data: dbChar } = await supabase.from('characters').select('hp').eq('id', combatant.id).single();
      const stored = dbChar?.hp;
      const prevCurrent = typeof stored === 'object' && stored !== null ? (stored.current ?? 0) : (stored ?? 0);
      const storedMax = typeof stored === 'object' && stored !== null ? (stored.max ?? prevCurrent) : prevCurrent;

      const newCurrent = typeof combatant.hp === 'object' && combatant.hp !== null ? (combatant.hp.current ?? prevCurrent) : (combatant.hp ?? prevCurrent);
      const newMax = typeof combatant.hp === 'object' && combatant.hp !== null ? (combatant.hp.max ?? storedMax) : storedMax;
      const hpToWrite = { max: newMax, current: Math.max(0, Math.min(newMax, newCurrent)) };

      await supabase.from('characters').update({ hp: hpToWrite }).eq('id', combatant.id);

      // Log si les PV ont changé
      if (hpToWrite.current !== prevCurrent) {
        const delta = hpToWrite.current - prevCurrent;
        const icon = delta > 0 ? '💚' : '💥';
        const label = delta > 0 ? `+${delta} PV soignés` : `${delta} PV perdus`;
        const healMsg = `${icon} **${combatant.name}** : ${prevCurrent} → **${hpToWrite.current}/${hpToWrite.max}** PV (${label})`;
        await supabase.from('campaign_logs').insert({ campaign_id, message: healMsg });
      }
    }
  }

  // 4. Gestion de la concentration du lanceur
  if (spellData.concentration) {
    const concDef = CONDITIONS_DB["concentration"];
    const newConc = { id: concDef.id, name: concDef.name, startRound: campaign.combat_state.round || 1, durationRounds: null };
    
    updatedCombatants = updatedCombatants.map((c) => {
      if (c.id === caster.id) { 
        const otherConds = (c.active_conditions || []).filter((condition) => condition.id !== "concentration");
        return { ...c, active_conditions: [...otherConds, newConc] };
      }
      return c;
    });
    // Update local store via param if needed, but here we update combatants in DB
  }

  // 5. Mise à jour finale
  // Fin de combat : seulement si TOUS les monstres VISIBLES (non cachés) sont à 0 PV
  // Passage au tour suivant auto — on skippe les monstres morts ET cachés.
  let nextTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
  let safety = 0;
  while (
    updatedCombatants[nextTurnIndex] &&
    updatedCombatants[nextTurnIndex].is_monster &&
    (getCombatantCurrentHp(updatedCombatants[nextTurnIndex]) <= 0 || updatedCombatants[nextTurnIndex].is_hidden) &&
    safety < updatedCombatants.length
  ) {
    nextTurnIndex = (nextTurnIndex + 1) % updatedCombatants.length;
    safety++;
  }
  await supabase.from('campaigns').update({
    combat_state: { ...campaign.combat_state, turn_index: nextTurnIndex, combatants: updatedCombatants }
  }).eq('id', campaign_id);
  const endTurnLog = `🔔 Tour de **${updatedCombatants[nextTurnIndex].name}**.`;

  if (totalGainedXp > 0) {
    const newXp = (caster.xp || 0) + totalGainedXp;
    await supabase.from('characters').update({ xp: newXp }).eq('id', caster.id);
    logMsg += `\n✨ +${totalGainedXp} XP gagné par ${caster.name} !`;
  }

  await supabase.from('campaign_logs').insert([
    { campaign_id, message: logMsg },
    { campaign_id, message: endTurnLog }
  ]);

  setRollCondition('normal');
  setHasAttacked(true);
};
