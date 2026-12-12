/**
 * @file SpellActionEngine.tsx
 * Moteur de résolution automatisé pour les sorts, gérant le ciblage, les dégâts, 
 * les jets de sauvegarde et les effets sur la grille.
 */
import { supabase } from "../../../lib/supabaseClient";
import { calculateProficiencyBonus, getScaledHealing } from "../../../lib/dndMath";
import { CONDITIONS_DB, checkAdvantage, combineRollConditions, applyResistances, getConditionFlags, SPELL_TO_CONDITION } from "../../../lib/conditionEngine";
import { getActiveMap } from "../../../lib/mapStateUtils";

/**
 * Renvoie une couleur RGBA pour le gabarit de zone selon le type de dégâts.
 */
export const getAoEColor = (damageType: string, desc?: string): string => {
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
  spell: any;
  caster: any;
  campaign: any;
  campaign_id: string;
  spellSlots: any;
  spellStats: any;
  roll3DDice: (formula: string) => Promise<number>;
  roll3DDiceDetailed: (formula: string) => Promise<any>;
  requestAoETargets: (
    type: string,
    sizeCases: number,
    sourceToken?: any,
    maxRangeCases?: number,
    color?: string,
    normalRangeCases?: number,
    label?: string
  ) => Promise<any[]>;
  rollCondition: 'normal' | 'avantage' | 'desavantage';
  setRollCondition: (cond: any) => void;
  setHasAttacked: (val: boolean) => void;
  addDiceLog: (msg: string) => void;
  castSpell: (spell: any, slot: number) => void;
  activeConditions: any[];
  extractRangeInCases: (text: string) => number;
  getScaledDamage: (spell: any, level: number, slot: number) => string | null;
  onSelfHeal?: (amount: number) => void;
  chosenSlot?: number; // ✅ Passé en paramètre au lieu de lecture DOM
}

/**
 * Exécute la logique complète d'un sort, incluant le ciblage sur la map,
 * les jets de dés et la mise à jour de la base de données.
 */
export const executeAutomatedSpell = async ({
  spell, caster, campaign, campaign_id, spellSlots, spellStats,
  roll3DDice, roll3DDiceDetailed, requestAoETargets, rollCondition,
  setRollCondition, setHasAttacked, addDiceLog, castSpell,
  activeConditions, extractRangeInCases, getScaledDamage,
  onSelfHeal, chosenSlot: passedSlot
}: SpellActionParams) => {
  const spellData = spell.data || spell;
  const spellKey = spellData.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
  
  // 1. Détermination du slot utilisé
  const chosenSlot = passedSlot !== undefined ? passedSlot : spellData.level;

  const descVal = spellData.desc || spell.description || [];
  const spellText = (Array.isArray(descVal) ? descVal.join(" ") : String(descVal)).toLowerCase();
  const rangeStr = spellData.range || "";
  const maxRange = extractRangeInCases(rangeStr + " " + spellText);
  const activeMap = getActiveMap(campaign?.map_state);
  const myToken = (activeMap?.tokens || []).find((tok: any) => tok.id === caster.id);

  let targetsToHit: any[] = [];
  const aoeMatch = spellText.match(/(sphere|cone|cylinder|line|radius|cube|zone|cercle|rayon)/i);

  const damageType = spellData.damage?.damage_type?.index || spellData.damage?.damage_type?.name;
  const aoeColor = getAoEColor(damageType, spellText);

  // Cas particuliers : Multi-shot (Eldritch Blast, etc.)
  const MULTI_SHOT_SPELLS: Record<string, (lvl: number, slot: number) => { count: number, damagePerShot: string }> = {
    "eldritch-blast": (lvl, slot) => ({ count: lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1, damagePerShot: "1d10" }),
    "magic-missile": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 1), damagePerShot: "1d4+1" }),
    "scorching-ray": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 2), damagePerShot: "2d6" })
  };
  const multiShotConfig = MULTI_SHOT_SPELLS[spellKey];

  // === DÉTECTION SOIN  ===
const isHealingSpell = !spellData.damage && (
  !!spellData.heal_at_slot_level ||
  !!spellData.heal_at_character_level ||
  spellText.includes("regains") ||
  spellText.includes("soigne") ||
  spellText.includes("récupère")
);

  // 2. Ciblage
  if (multiShotConfig) {
    const { count } = multiShotConfig(caster.level, chosenSlot);
    for (let i = 0; i < count; i++) {
      const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange, aoeColor);
      if (caughtTokens && caughtTokens.length > 0) {
        const hitTarget = campaign.combat_state.combatants.find((c: any) => c.id === caughtTokens[0].id);
        if (hitTarget) targetsToHit.push(hitTarget);
      }
    }
  } else if (aoeMatch) {
     let aoeType = 'circle';
     if (spellText.includes('cone') || spellText.includes('cône')) aoeType = 'cone';
     else if (spellText.includes('cube') || spellText.includes('square')) aoeType = 'cube';
     else if (spellText.includes('line') || spellText.includes('ligne')) aoeType = 'line';
     
     let aoeSize = 20; 
     const sizeMatch = spellText.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres|mètre|m)(?:\b|\s|\.|,)/i);
     if (sizeMatch) {
        aoeSize = parseInt(sizeMatch[1]);
        if (sizeMatch[2].toLowerCase().startsWith('m')) aoeSize = Math.round(aoeSize * 3.28); 
     }
     const sizeCases = Math.max(1, Math.ceil(aoeSize / 5));

     const caughtTokens = await requestAoETargets(aoeType, sizeCases, myToken, maxRange, aoeColor);
     targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id));
  } else {
     const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange, aoeColor);
     targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id));
  }

  // On évite de s'auto-cibler par erreur si c'est un sort offensif
  if (!isHealingSpell) {
    targetsToHit = targetsToHit.filter(t => t.id !== caster.id);
  }
  if (targetsToHit.length === 0) return;

  // 3. Application du sort
  if (!spell.isBeastAction) castSpell(spell, chosenSlot);
  let logMsg = spell.isBeastAction 
    ? `🐾 **${caster.name}** utilise **${spell.name}**. `
    : `🔥 **${caster.name}** incante **${spell.name}** (Lvl ${chosenSlot}). `;
  if (aoeMatch) logMsg += `*(Zone: ${targetsToHit.length} cibles)* `;
  
  let updatedCombatants = [...campaign.combat_state.combatants];
  let totalGainedXp = 0;

  // Pre-roll pour les jets de sauvegarde groupés
  let groupedSaves: number[] = [];
  if (spellData.dc && targetsToHit.length > 0) {
     const { rawResults } = await roll3DDiceDetailed(`${targetsToHit.length}d20`);
     groupedSaves = rawResults.map((r: any) => r.value);
  }

  // Pre-roll dégâts si c'est une AoE (dégâts identiques pour tous)
  let aoeDamage: number | null = null;
  if (aoeMatch && spellData.damage) {
     const rawDamageStr = getScaledDamage(spell, caster.level, chosenSlot);
     const dmgMatch = rawDamageStr?.match(/(\d+)d(\d+)/);
     if (dmgMatch) {
       const diceCount = parseInt(dmgMatch[1]);
       const face = parseInt(dmgMatch[2]);
       const bonusMatch = rawDamageStr?.match(/\+\s*(\d+|MOD)/i);
       let flatBonus = bonusMatch ? (bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(caster.level) : parseInt(bonusMatch[1])) : 0;
       aoeDamage = (await roll3DDice(`${diceCount}d${face}`)) + flatBonus;
     }
  }

  for (const target of targetsToHit) {
    const tIndex = updatedCombatants.findIndex(c => c.id === target.id);
    if (tIndex === -1) continue;
    let t = { ...updatedCombatants[tIndex] };
    let isHit = false;
    let damageToApply = 0;
    let isCrit = false;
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
    } else if (spellData.damage && !spellData.dc) {
      // Jet d'attaque
      const myCombatant = campaign?.combat_state?.combatants?.find((c: any) => c.id === caster.id);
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
        if (formula.includes("d")) bonusDiceValue += await roll3DDice(formula.replace("-", ""));
        else bonusDiceValue += parseInt(formula);
      }
      if (casterFlags.rollBonusDice.some(f => f.startsWith("-"))) bonusDiceValue = -bonusDiceValue;

      const totalHit = baseRoll + spellStats.attack + bonusDiceValue;
      const targetAC = (t.ac || 10) + targetFlags.acBonus;
      isHit = baseRoll === 20 || totalHit >= targetAC;
      isCrit = baseRoll === 20;
      targetLog += `🎲 1d20${spellStats.attack >= 0 ? '+' : ''}${spellStats.attack}${bonusDiceValue !== 0 ? (bonusDiceValue > 0 ? '+' : '') + bonusDiceValue : ''} = ${totalHit} (vs CA ${targetAC}). `;

    } else if (spellData.dc) {
      // Jet de Sauvegarde
      const targetFlags = getConditionFlags(t.active_conditions || []);
      const statKey = (spellData.dc.dc_type?.name || "Wisdom").toLowerCase().substring(0, 3);
      const targetScore = t.stats?.[statKey] || t[statKey] || 10;
      const saveMod = Math.floor((targetScore - 10) / 2);
      const d20 = groupedSaves.length > 0 ? groupedSaves.shift()! : (await roll3DDice("1d20"));

      // Calcul des bonus de dés (ex: Béni +1d4)
      let bonusDiceValue = 0;
      for (const formula of targetFlags.rollBonusDice) {
        if (formula.includes("d")) bonusDiceValue += await roll3DDice(formula.replace("-", ""));
        else bonusDiceValue += parseInt(formula);
      }
      if (targetFlags.rollBonusDice.some(f => f.startsWith("-"))) bonusDiceValue = -bonusDiceValue;

      const totalSave = d20 + saveMod + bonusDiceValue;
      
      isHit = totalSave < spellStats.dc;
      targetLog += `🛡️ JS ${statKey.toUpperCase()} (Jet: ${totalSave} vs DD ${spellStats.dc}). `;
    } else {
      isHit = true; // Sort automatique
    }

    if (isHit) {
      if (spellData.damage) {
        const damageStr = multiShotConfig ? multiShotConfig(caster.level, chosenSlot).damagePerShot : getScaledDamage(spell, caster.level, chosenSlot);
        const dmgMatch = damageStr?.match(/(\d+)d(\d+)/);
        
        if (dmgMatch) {
          let diceCount = parseInt(dmgMatch[1]) * (isCrit ? 2 : 1);
          const face = parseInt(dmgMatch[2]);
          let rawDmg = (aoeDamage !== null && !isCrit) ? aoeDamage : await roll3DDice(`${diceCount}d${face}`);
          
          if (aoeDamage === null || isCrit) {
            const bonusMatch = damageStr?.match(/\+\s*(\d+|MOD)/i);
            let flatBonus = bonusMatch ? (bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(caster.level) : parseInt(bonusMatch[1])) : 0;
            rawDmg += flatBonus;
          }
          
          damageToApply = applyResistances(rawDmg, damageType, t);
          targetLog += `💥 **${damageToApply}** dégâts ${damageType || ''}. `;
          
          const curHp = typeof t.hp === 'object' ? (t.hp.current || 0) : (t.hp || 0);
          const maxHp = typeof t.hp === 'object' ? (t.hp.max || curHp) : (t.max_hp || curHp);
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

          const currentHp = typeof t.hp === 'object' ? (t.hp.current || 0) : (t.hp || 0);
          const maxHp = typeof t.hp === 'object' ? (t.hp.max || currentHp) : (t.max_hp || currentHp || 999);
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

        const currentHp = typeof t.hp === 'object' ? (t.hp.current || 0) : (t.hp || 0);
        const maxHp = typeof t.hp === 'object' ? (t.hp.max || currentHp) : (t.max_hp || currentHp || 999);
        const newHpVal = Math.min(maxHp, currentHp + healAmount);
        t.hp = { max: maxHp, current: newHpVal };

        if (t.id === caster.id && onSelfHeal) onSelfHeal(healAmount);

      } else {
        // Sort sans dégâts ni soin (conditions pures, buffs, utilitaires)
        const condLabel = SPELL_TO_CONDITION[spell.data?.index || ''];
        targetLog += `✨ ${spell.name} : effet appliqué${condLabel ? ` (${CONDITIONS_DB[condLabel]?.name || condLabel})` : ''}. `;
      }

      // Application des conditions du sort (Mappage intelligent)
      const spellName = spell.name.toLowerCase();
      let spellConditionId = (SPELL_TO_CONDITION as any)[spellKey];
      
      // Mappage de secours pour les noms de sorts communs
      if (!spellConditionId) {
        if (spellName.includes("bless") || spellName.includes("bénédiction")) spellConditionId = "blessed";
        else if (spellName.includes("bane") || spellName.includes("fléau")) spellConditionId = "baned";
        else if (spellName.includes("haste") || spellName.includes("hâte")) spellConditionId = "hasted";
        else if (spellName.includes("slow") || spellName.includes("lent")) spellConditionId = "slowed";
        else if (spellName.includes("shield") || spellName.includes("bouclier")) spellConditionId = "shielded";
      }

      if (spellConditionId) {
        const def = CONDITIONS_DB[spellConditionId];
        if (def) {
          const newCond = { 
            id: def.id, 
            name: def.name, 
            startRound: campaign.combat_state.round || 1, 
            durationRounds: def.duration,
            saveDc: spellStats.dc // Ajout du DD
          };
          const existingConds = t.active_conditions || t.conditions || [];
          if (!existingConds.some((c: any) => c.id === newCond.id)) {
            t.active_conditions = [...existingConds, newCond];
            t.conditions = t.active_conditions; // Synchroniser les deux champs
          }
          targetLog += `[État: ${def.name}] `;
        }
      } else {
        // Détection dynamique des conditions dans la description
        const conditionsRegex = /(blinded|charmed|deafened|frightened|grappled|incapacitated|invisible|paralyzed|petrified|poisoned|prone|restrained|stunned|unconscious|aveuglé|charmé|assourdi|effrayé|agrippé|neutralisé|invisible|paralysé|pétrifié|empoisonné|à terre|entravé|étourdi|inconscient)/i;
        const condMatch = spellText.match(conditionsRegex);
        if (condMatch && isHit) {
          let condName = condMatch[1].toLowerCase();
          const frToEn: Record<string, string> = { 'aveuglé': 'blinded', 'charmé': 'charmed', 'assourdi': 'deafened', 'effrayé': 'frightened', 'agrippé': 'grappled', 'neutralisé': 'incapacitated', 'paralysé': 'paralyzed', 'pétrifié': 'petrified', 'empoisonné': 'poisoned', 'à terre': 'prone', 'entravé': 'restrained', 'étourdi': 'stunned', 'inconscient': 'unconscious' };
          condName = frToEn[condName] || condName;
          
          const def = (CONDITIONS_DB as any)[condName];
          if (def) {
             const newCond = { 
               id: def.id, 
               name: def.name, 
               startRound: campaign.combat_state.round || 1, 
               durationRounds: def.duration || 10,
               saveDc: spellStats.dc // Ajout du DD
             };
             const existingConds = t.active_conditions || t.conditions || [];
            if (!existingConds.some((c: any) => c.id === newCond.id)) {
              t.active_conditions = [...existingConds, newCond];
              t.conditions = t.active_conditions; // Synchroniser les deux champs
            }
             targetLog += `[État: ${def.name}] `;
          }
        }
      }

      // Check concentration du target
      if (damageToApply > 0 && t.active_conditions?.some((c:any) => c.id === "concentration")) {
        const conMod = Math.floor((((t.stats?.con || 10) - 10) / 2));
        const dc = Math.max(10, Math.floor(damageToApply / 2));
        const roll = await roll3DDice("1d20");
        if (roll + conMod < dc) {
          t.active_conditions = t.active_conditions.filter((c:any) => c.id !== "concentration");
          targetLog += `🧠 Concentration perdue ! `;
        }
      }

      const checkHp = typeof t.hp === 'object' ? t.hp.current : t.hp;
      if (t.is_monster && checkHp <= 0) {
        targetLog += `💀 MEURT ! `;
        totalGainedXp += (t.data?.xp || t.xp || 0);
      }
    } else {
      targetLog += `✅ Évité. `;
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

      const newCurrent = typeof combatant.hp === 'object' ? (combatant.hp.current ?? prevCurrent) : (combatant.hp ?? prevCurrent);
      const newMax = typeof combatant.hp === 'object' ? (combatant.hp.max ?? storedMax) : storedMax;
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
    
    updatedCombatants = updatedCombatants.map((c: any) => {
      if (c.id === caster.id) { 
        const otherConds = (c.active_conditions || []).filter((e: any) => e.id !== "concentration");
        return { ...c, active_conditions: [...otherConds, newConc] };
      }
      return c;
    });
    // Update local store via param if needed, but here we update combatants in DB
  }

  // 5. Mise à jour finale
  // Fin de combat : seulement si TOUS les monstres VISIBLES (non cachés) sont à 0 PV
  const aliveVisibleMonsters = updatedCombatants.filter((c: any) => c.is_monster && !c.is_hidden && (typeof c.hp === 'object' ? c.hp.current : c.hp) > 0);
  let nextTurnIndex = campaign.combat_state.turn_index;
  let endTurnLog = "";

  if (false) {
    endTurnLog = `🏆 **Victoire ! FIN DU COMBAT.**`;
    await supabase.from('campaigns').update({
      combat_state: { ...campaign.combat_state, turn_index: 0, combatants: updatedCombatants },
      in_combat: false
    }).eq('id', campaign_id);
  } else {
    // Passage au tour suivant auto — on skippe les monstres morts ET cachés
    nextTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
    let safety = 0;
    while (
      updatedCombatants[nextTurnIndex] &&
      updatedCombatants[nextTurnIndex].is_monster &&
      (updatedCombatants[nextTurnIndex].hp <= 0 || updatedCombatants[nextTurnIndex].is_hidden) &&
      safety < updatedCombatants.length
    ) {
      nextTurnIndex = (nextTurnIndex + 1) % updatedCombatants.length;
      safety++;
    }
    await supabase.from('campaigns').update({
      combat_state: { ...campaign.combat_state, turn_index: nextTurnIndex, combatants: updatedCombatants }
    }).eq('id', campaign_id);
    endTurnLog = `🔔 Tour de **${updatedCombatants[nextTurnIndex].name}**.`;
  }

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
