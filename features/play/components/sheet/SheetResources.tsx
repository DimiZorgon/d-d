/**
 * @file SheetResources.tsx
 * Gestion de la Santé, des Dés de vie et des Ressources de Classe.
 * Les ressources affichent leur description au clic et respectent les règles
 * d'utilisation en combat (action / action bonus / réaction / hors tour).
 */
import React, { useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import ResourceModal from "./ResourceModal";
import { calculateModifier, calculateProficiencyBonus } from "../../../../lib/dndMath";
import { RESOURCE_TO_CONDITION, CONDITIONS_DB, filterActiveConditions } from "../../../../lib/conditionEngine";
import { getTokenImage } from "../../../../lib/tokenUtils";

// ─── Métadonnées des ressources ────────────────────────────────────────────────
// Règles PHB : action type + si utilisable hors de son tour (réaction)
const RESOURCE_META: Record<string, {
  icon: string;
  actionType: string;        // "Action" | "Action bonus" | "Réaction" | "Libre"
  combatOnly: boolean;       // true = inutile hors combat
  usableOutOfTurn: boolean;  // true = réactions (utilisable même si !isMyTurn)
  rulesDetail: string;
}> = {
  rage: {
    icon: "💢", actionType: "Action bonus", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Vous entrez en Rage par une action bonus. La rage dure 1 minute (10 rounds). Elle prend fin si vous êtes inconscient ou si vous n'avez pas attaqué ni subi de dégâts depuis votre dernier tour.\n\n✦ Avantage aux jets de Force et sauvegardes de Force.\n✦ Bonus aux dégâts au corps à corps (FOR) : +2 niv 1-8, +3 niv 9-15, +4 niv 16+.\n✦ Résistance aux dégâts contondants, perforants et tranchants."
  },
  second_wind: {
    icon: "💖", actionType: "Action bonus", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Par une action bonus, vous récupérez 1d10 + votre niveau de guerrier en points de vie. Recharge au repos court ou long."
  },
  action_surge: {
    icon: "🔥", actionType: "Libre (ce tour)", combatOnly: true, usableOutOfTurn: false,
    rulesDetail: "Lors de votre tour, vous pouvez dépenser cette ressource pour effectuer une action supplémentaire en plus de votre action normale et de votre éventuelle action bonus. Elle ne peut pas être utilisée pour déclencher une autre action de Sursaut d'action. Recharge au repos court ou long."
  },
  ki: {
    icon: "☯️", actionType: "Action bonus", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Vos points de ki alimentent vos techniques de moine. Vous récupérez tous vos points de ki lors d'un repos court ou long.\n\n✦ Déluge de coups (1 pt) : Après l'action Attaquer, 2 attaques à mains nues en action bonus.\n✦ Défense patiente (1 pt) : Esquive en action bonus.\n✦ Déplacement aérien (1 pt) : Désengagement ou Foncer en action bonus. Saut x2."
  },
  lay_on_hands: {
    icon: "🙏", actionType: "Action", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Vous disposez d'une réserve de points de vie sacrés égale à 5 × votre niveau de paladin. Par une action, vous touchez une créature pour lui restituer autant de PV que vous le souhaitez, en puisant dans cette réserve.\n\nAlternativement, vous pouvez dépenser 5 points pour soigner une maladie ou un poison qui affecte la cible.\n\nRecharge au repos long."
  },
  channel_divinity: {
    icon: "✝️", actionType: "Action", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Vous canalisez l'énergie divine pour alimenter des effets magiques. Chaque utilisation de Canalisation d'énergie est un effet différent selon votre archétype (Renvoi des morts-vivants, Condamnation sacrée, etc.).\n\nLorsque vous utilisez votre Canalisation d'énergie, vous devez finir un repos court ou long pour pouvoir l'utiliser à nouveau (certains niveaux offrent plusieurs utilisations)."
  },
  bardic_inspiration: {
    icon: "🎵", actionType: "Action bonus", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Par une action bonus, vous choisissez une créature autre que vous-même dans un rayon de 18 mètres qui peut vous entendre. Elle obtient un Dé d'Inspiration bardique (d6 au niv 1, d8 niv 5, d10 niv 10, d12 niv 15).\n\nLa créature peut ajouter ce dé à un jet d'attaque, de caractéristique ou de sauvegarde dans les 10 minutes. Ce dé peut être ajouté après avoir vu le résultat, mais avant que le MD annonce s'il réussit ou échoue.\n\nNiv 1-4 : recharge repos long. Niv 5+ : recharge repos court ou long."
  },
  wild_shape: {
    icon: "🐻", actionType: "Action", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Par une action, vous assumez magiquement la forme d'une bête que vous avez déjà vue. Votre profil de jeu est remplacé par celui de la bête (sauf l'Intelligence, la Sagesse et le Charisme). Vous conservez vos maîtrises mais utilisez celles de la bête si elles sont supérieures.\n\nVous ne pouvez pas lancer de sorts. Vous récupérez votre forme si vos PV de bête tombent à 0 (les dégâts excédentaires s'appliquent à votre forme normale).\n\nRecharge : 2 utilisations, recharge au repos court ou long."
  },
  sorcery_points: {
    icon: "🌀", actionType: "Action bonus", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Vos points de sorcellerie alimentent votre Métamagie et votre Flexibilité des sorts.\n\n✦ Créer un emplacement de sort (action bonus) : Dépensez des points pour créer un slot (1→2 pts, 2→3 pts, 3→5 pts, 4→6 pts, 5→7 pts). Maximum niveau 5.\n✦ Convertir un slot (action bonus) : Dépensez un slot pour récupérer un nombre de points égal au niveau du slot.\n✦ Métamagie : Modifiez vos sorts (Sort subtil, Gémellaire, Étendu, etc.).\n\nRecharge au repos long."
  },
  superiority_dice: {
    icon: "🎯", actionType: "Libre (lors d'une attaque)", combatOnly: true, usableOutOfTurn: false,
    rulesDetail: "Vos Dés de supériorité (d8 niv 1-9, d10 niv 10-17, d12 niv 18+) alimentent vos manœuvres de maître des batailles. Vous les dépensez lorsque vous utilisez une manœuvre (lors d'une attaque, ou en réaction).\n\n✦ Attaque dévastatrice : Ajoutez le dé aux dégâts. Si la cible rate un JS FOR, elle tombe à terre.\n✦ Désarmement : Ajoutez le dé aux dégâts. JS FOR ou DEX sinon lâche une arme.\n✦ Pousser à l'avantage : Ajoutez le dé aux dégâts. Si la cible rate un JS FOR, avantage sur les attaques jusqu'à votre prochain tour.\n✦ Et bien d'autres...\n\nRecharge au repos court ou long."
  },
  divine_sense: {
    icon: "👁️", actionType: "Action", combatOnly: false, usableOutOfTurn: false,
    rulesDetail: "Par une action, vous ouvrez votre conscience à la présence de créatures surnaturelles puissantes. Jusqu'à la fin de votre prochain tour, vous connaissez l'emplacement de tout céleste, fiélon ou mort-vivant dans un rayon de 18 mètres, à condition qu'ils ne soient pas derrière un abri total.\n\nVous savez le type de la créature (céleste, fiélon ou mort-vivant) sans en connaître l'identité précise.\n\nUtilisations : 1 + votre modificateur de Charisme. Recharge au repos long."
  },
};

// Libellé court pour le badge d'action type
const ACTION_TYPE_COLOR: Record<string, string> = {
  "Action": "bg-red-900/60 text-red-300",
  "Action bonus": "bg-amber-900/60 text-amber-300",
  "Réaction": "bg-blue-900/60 text-blue-300",
  "Libre (ce tour)": "bg-purple-900/60 text-purple-300",
  "Libre (lors d'une attaque)": "bg-purple-900/60 text-purple-300",
};

export default function SheetResources({
  characterStore,
  campaign,
  campaign_id,
  isMyTurn,
  currentRound,
  roll3DDice,
  addDiceLog,
  setHasAttacked
}: any) {
  const {
    name, level, hp, hitDice, stats, resources, useResource: consumeResource, shortRest, longRest, id
  } = characterStore;

  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const [activeModalResource, setActiveModalResource] = useState<any>(null);
  const [expandedResource, setExpandedResource] = useState<string | null>(null);

  // ─── Logique d'utilisation ─────────────────────────────────────────────────
  const canUseResource = (res: any): boolean => {
    if (res.current <= 0) return false;
    const meta = RESOURCE_META[res.id];
    if (!campaign?.in_combat) return true; // Hors combat : tout est accessible
    // En combat : réactions = utilisables hors tour, sinon faut être son tour
    if (meta?.usableOutOfTurn) return true;
    return isMyTurn;
  };

  const getDisabledReason = (res: any): string => {
    if (res.current <= 0) return "Plus de charges disponibles";
    const meta = RESOURCE_META[res.id];
    if (campaign?.in_combat && !isMyTurn && !meta?.usableOutOfTurn) return "Utilisable uniquement pendant votre tour";
    return "";
  };

  // ─── Ressources complexes (avec modale) ───────────────────────────────────
  const handleComplexResourceConfirm = async (actionData: any) => {
    if (!activeModalResource) return;
    const res = activeModalResource;
    const { points, actionChoice, targetId } = actionData;

    await consumeResource(res.id, points);
    let logAddon = "";

    if (res.id === "ki") {
      if (actionChoice === "flurry") {
        logAddon = `\n👊 **Déluge de coups** : 2 attaques à mains nues en action bonus !`;
        if (setHasAttacked) setHasAttacked(false);
      } else if (actionChoice === "patient_defense") {
        logAddon = `\n🛡️ **Défense patiente** : Esquive en action bonus !`;
        const def = CONDITIONS_DB["dodging"];
        const newCondition = { id: def.id, name: def.name, startRound: campaign.combat_state?.round || 1, durationRounds: def.duration };
        const updated = [...(characterStore.conditions || []), newCondition];
        characterStore.setState({ conditions: updated });
        if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
      } else if (actionChoice === "step_of_the_wind") {
        logAddon = `\n💨 **Déplacement aérien** : Désengagement/Foncer en action bonus, saut x2 !`;
        const def = CONDITIONS_DB["dashing"];
        const newCondition = { id: def.id, name: def.name, startRound: campaign.combat_state?.round || 1, durationRounds: def.duration };
        const updated = [...(characterStore.conditions || []), newCondition];
        characterStore.setState({ conditions: updated });
        if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
      }
    } else if (res.id === "lay_on_hands") {
      if (targetId) {
        if (targetId === id) {
          const curHp = typeof hp === 'object' ? (hp.current || 0) : (hp || 0);
          const maxHp = typeof hp === 'object' ? (hp.max || curHp) : (curHp || 10);
          const newHp = Math.min(maxHp, curHp + points);
          characterStore.heal(points);
          await supabase.from('characters').update({ hp: { max: maxHp, current: newHp } }).eq('id', id);
          logAddon = `\n💖 **Imposition des mains** : +**${points} PV** (${curHp} → **${newHp}/${maxHp}**).`;
        } else {
          const { data } = await supabase.from('characters').select('hp, name').eq('id', targetId).single();
          if (data) {
            const curHp = typeof data.hp === 'object' ? (data.hp.current || 0) : (data.hp || 0);
            const maxHp = typeof data.hp === 'object' ? (data.hp.max || curHp) : (data.hp || curHp);
            const newHp = Math.min(maxHp, curHp + points);
            await supabase.from('characters').update({ hp: { max: maxHp, current: newHp } }).eq('id', targetId);
            logAddon = `\n💖 **Imposition des mains** : +**${points} PV** sur une cible (${curHp} → **${newHp}/${maxHp}**).`;
          } else {
            logAddon = `\n💖 **Imposition des mains** : Dépense **${points} points** pour soigner une cible !`;
          }
        }
      }
    } else if (res.id === "bardic_inspiration") {
      logAddon = `\n🎵 **Inspiration bardique** donnée à un allié ! (dé d${level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6})`;
    } else if (res.id === "sorcery_points") {
      if (actionChoice === "create_slot") {
        const slotLvl = points;
        const costMap: Record<number, number> = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };
        const cost = costMap[slotLvl] || 0;
        const slots = characterStore.spellSlots;
        if (res.current >= cost) {
          const newSlots = { ...slots, [slotLvl]: { ...slots[slotLvl], current: Math.min(slots[slotLvl].max, (slots[slotLvl]?.current || 0) + 1) } };
          characterStore.setState({ spellSlots: newSlots });
          if (id) await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', id);
          logAddon = `\n✨ **Conversion** : Création d'un slot de Niveau ${slotLvl} (Coût : ${cost} pts) !`;
        }
      } else if (actionChoice === "metamagic") {
        logAddon = `\n🌀 **Métamagie** appliquée !`;
      }
    } else if (res.id === "wild_shape") {
      if (actionData.actionChoice === "revert") {
        await characterStore.revertWildShape();
        logAddon = `\n🧝 **Fin de Forme Sauvage** : Retour à la forme de druide.`;
      } else if (actionData.selectedBeast) {
        const beast = actionData.selectedBeast;
        const beastTokenUrl = getTokenImage(beast.name, beast.id, true);
        await characterStore.wildShape(beast, beastTokenUrl);
        const beastAC = Array.isArray(beast.data?.armor_class)
          ? beast.data.armor_class[0]?.value ?? '?'
          : beast.data?.armor_class ?? '?';
        const beastSpeed = beast.data?.speed?.walk
          ? String(beast.data.speed.walk).replace(/\s*ft\.?\s*/i, '') + ' ft'
          : '?';
        logAddon = `\n🐻 **Forme Sauvage** : Transformation en **${beast.name}** ! (PV ${beast.data?.hit_points ?? '?'}, CA ${beastAC}, Vitesse ${beastSpeed})`;
      }
    } else if (res.id === "superiority_dice") {
        const dieType = level >= 18 ? 12 : level >= 10 ? 10 : 8;
        const rolled = await roll3DDice(`1d${dieType}`);
        const strMod = calculateModifier(safeStats.str);
        const pb = calculateProficiencyBonus(level);
        const dc = 8 + pb + strMod;

        let effectLog = `\n🎯 **Dé de Supériorité** : 1d${dieType} = **${rolled}**. `;

        const { targetCombatantId } = actionData;

        // Manœuvres nécessitant un JS sur le monstre
        const savManeuvers: Record<string, { stat: string; condId: string; condName: string; effectDesc: string }> = {
          trip_attack:      { stat: "str", condId: "prone",      condName: "À terre",  effectDesc: "tombe à terre (Prone)" },
          pushing_attack:   { stat: "str", condId: "prone",      condName: "À terre",  effectDesc: "avantage accordé à vos attaques jusqu'au prochain tour" },
          menacing_attack:  { stat: "wis", condId: "frightened", condName: "Effrayé",  effectDesc: "est Effrayé jusqu'à la fin de votre prochain tour" },
          disarming_attack: { stat: "str", condId: "",           condName: "",         effectDesc: "lâche son arme" },
        };

        const maneuver = savManeuvers[actionChoice];

        if (maneuver && targetCombatantId && campaign?.in_combat) {
          const combatants = [...campaign.combat_state.combatants];
          const tIdx = combatants.findIndex((c: any) => c.id === targetCombatantId);

          if (tIdx !== -1) {
            const target = { ...combatants[tIdx] };
            const targetStatScore = target.stats?.[maneuver.stat] ?? target[maneuver.stat] ?? 10;
            const saveMod = calculateModifier(targetStatScore);

            // Utiliser roll3DDice pour les dés animés
            const savRoll = await roll3DDice("1d20");
            const saveTotal = savRoll + saveMod;
            const saveStat = maneuver.stat.toUpperCase();

            effectLog += `\n🛡️ **JS ${saveStat}** de ${target.name} : 1d20 (${savRoll}) ${saveMod >= 0 ? '+' : ''}${saveMod} = **${saveTotal}** vs DD ${dc}. `;

            if (saveTotal < dc) {
              effectLog += `❌ Raté ! ${target.name} **${maneuver.effectDesc}**. `;

              // Appliquer la condition si applicable
              if (maneuver.condId) {
                const existingConds = target.active_conditions || target.conditions || [];
                if (!existingConds.some((c: any) => c.id === maneuver.condId)) {
                  const newCond = {
                    id: maneuver.condId,
                    name: maneuver.condName,
                    startRound: campaign.combat_state.round || 1,
                    durationRounds: maneuver.condId === "frightened" ? 1 : null
                  };
                  target.active_conditions = [...existingConds, newCond];
                  target.conditions = target.active_conditions;
                }
              }
            } else {
              effectLog += `✅ Réussi ! Aucun effet supplémentaire. `;
            }

            combatants[tIdx] = target;

            // Persister le combat_state mis à jour
            await supabase.from('campaigns').update({
              combat_state: { ...campaign.combat_state, combatants }
            }).eq('id', campaign_id);
          }
        } else if (actionChoice === "rally") {
          effectLog += `💪 **Ralliement** : Un allié reçoit ${rolled} PV temporaires. `;
        } else if (actionChoice === "commanders_strike") {
          effectLog += `📣 **Frappe du commandant** : Un allié peut réagir pour attaquer et ajoute +${rolled} aux dégâts. `;
        } else {
          effectLog += `Manœuvre libre : +${rolled} appliqués. `;
        }

        logAddon = effectLog;
      }
      


    addDiceLog(`⚡ **${res.name}** (${points} pts). ${logAddon}`);
    setActiveModalResource(null);
  };

  // ─── Ressources simples ────────────────────────────────────────────────────
  const handleSimpleResource = async (res: any) => {
    const normalizedId = res.id.replace(/-/g, '_');
    await consumeResource(res.id);

    let customActionLog = "";

    if (normalizedId === "second_wind") {
      const rollVal = await roll3DDice("1d10");
      const healAmount = rollVal + level;
      const curHp = typeof hp === 'object' ? (hp.current || 0) : (hp || 0);
      const maxHp = typeof hp === 'object' ? (hp.max || curHp) : (curHp || 10);
      const newHp = Math.min(maxHp, curHp + healAmount);
      characterStore.heal(healAmount);
      if (id) {
        await supabase.from('characters').update({ hp: { max: maxHp, current: newHp } }).eq('id', id);
      }
      customActionLog = `\n💖 **Second Souffle** : 1d10 (${rollVal}) + ${level} = **${healAmount} PV** récupérés (${curHp} → **${newHp}/${maxHp}**) !`;
    } else if (normalizedId === "action_surge") {
      if (setHasAttacked) setHasAttacked(false);
      customActionLog = `\n🔥 **Sursaut d'action** : Action supplémentaire gagnée ce tour !`;
    } else if (normalizedId === "rage") {
      customActionLog = `\n💢 **Rage** : Avantage FOR, résistance dégâts physiques (10 rounds).`;
    } else if (normalizedId === "channel_divinity") {
      customActionLog = `\n✝️ **Canalisation d'énergie** : Utilisation dépensée.`;
    } else if (normalizedId === "divine_sense") {
      customActionLog = `\n👁️ **Sens Divin** : Détection des créatures surnaturelles dans 18m jusqu'à la fin du prochain tour.`;
    } else if (normalizedId === "superiority_dice") {
      customActionLog = `\n🎯 **Dé de supériorité** dépensé pour une manœuvre.`;
    } else if (normalizedId.includes("cunning_action")) {
      customActionLog = `\n👣 **Action rusée** utilisée en action bonus.`;
    }

    // Condition automatique liée à la ressource
    const conditionId = RESOURCE_TO_CONDITION[res.id] || RESOURCE_TO_CONDITION[normalizedId];
    let logAddon = "";
    if (conditionId && campaign?.in_combat) {
      const def = CONDITIONS_DB[conditionId];
      if (def) {
        const newCondition = {
          id: def.id, name: def.name,
          startRound: campaign.combat_state?.round || 1,
          durationRounds: def.duration
        };
        const currentConditions = characterStore.conditions || [];
        const activeConds = filterActiveConditions(currentConditions, campaign.combat_state?.round || 1);
        if (!activeConds.some((c: any) => c.id === conditionId)) {
          const updated = [...activeConds, newCondition];
          characterStore.setState({ conditions: updated });
          if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
          logAddon = ` → État actif : **${def.name}**${def.duration ? ` (${def.duration} rounds)` : ''}`;
        }
      }
    }

    addDiceLog(`⚡ **${res.name}** utilisé.${logAddon}${customActionLog}`);
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div>

      {/* RESSOURCES DE CLASSE */}
      {resources && resources.length > 0 && (
        <div className="mb-6 flex flex-col gap-2">
          {resources.map((res: any) => {
            const normalizedId = res.id.replace(/-/g, '_');
            const meta = RESOURCE_META[normalizedId] || RESOURCE_META[res.id];
            const isExpanded = expandedResource === res.id;
            const usable = canUseResource(res);
            const disabledReason = getDisabledReason(res);
            const complexResources = ["ki", "lay_on_hands", "sorcery_points", "bardic_inspiration", "wild_shape", "superiority_dice"];
            const isComplex = complexResources.includes(normalizedId);

            return (
              <div key={res.id} className={`rounded-lg border shadow-inner transition-all ${isExpanded ? 'border-amber-700/60 bg-stone-900' : 'border-amber-900/30 bg-stone-950'}`}>
                {/* Ligne principale */}
                <div className="flex items-center gap-3 p-3">
                  {/* Icône + nom cliquable */}
                  <button data-testid="btn-sheetresources-1"
                    onClick={() => setExpandedResource(isExpanded ? null : res.id)}
                    className="flex items-center gap-2 flex-1 text-left group"
                  >
                    <span className="text-xl">{meta?.icon || "⚡"}</span>
                    <div className="flex flex-col">
                      <span className={`text-sm font-bold transition-colors ${isExpanded ? 'text-amber-300' : 'text-stone-300 group-hover:text-amber-200'}`}>
                        {res.name}
                        <span className="ml-1.5 text-stone-600 text-xs">{isExpanded ? '▲' : '▼'}</span>
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {meta && (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${ACTION_TYPE_COLOR[meta.actionType] || 'bg-stone-800 text-stone-400'}`}>
                            {meta.actionType}
                          </span>
                        )}
                        <span className="text-[9px] text-stone-500">
                          Repos {res.recharge === 'short' ? 'Court/Long' : 'Long'}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Compteur + bouton */}
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-amber-100 font-mono text-base min-w-[3rem] text-center">
                      {res.current}<span className="text-stone-500 text-xs">/{res.max}</span>
                    </span>
                    <button data-testid="btn-sheetresources-2"
                      title={disabledReason || `Utiliser ${res.name}`}
                      onClick={() => {
                        if (isComplex) { 
                          const isAlreadyWildShaped = normalizedId === "wild_shape" && !!characterStore.details?.beast_name;
                          setActiveModalResource({ ...res, isActive: isAlreadyWildShaped });
                          return;
                        }
                        handleSimpleResource(res);
                      }}
                      disabled={!usable}
                      className={`text-[10px] font-black px-3 py-1.5 rounded shadow transition-all whitespace-nowrap ${
                        !usable
                          ? 'bg-stone-800 text-stone-600 cursor-not-allowed'
                          : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 active:scale-95'
                      }`}
                    >
                      UTILISER
                    </button>
                  </div>
                </div>

                {/* Panneau description (accordéon) */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-stone-800/60">
                    <p className="text-[11px] text-stone-400 leading-relaxed whitespace-pre-line">
                      {meta?.rulesDetail || res.description || "Aucune description disponible."}
                    </p>
                    {disabledReason && (
                      <p className="mt-2 text-[10px] text-red-400 font-bold">⚠ {disabledReason}</p>
                    )}
                    {!usable && !disabledReason && meta?.usableOutOfTurn === false && campaign?.in_combat && (
                      <p className="mt-2 text-[10px] text-amber-600 font-bold">
                        ⏱ Nécessite votre tour ({meta.actionType})
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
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
          <button data-testid="btn-sheetresources-3"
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
          <button data-testid="btn-sheetresources-4"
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

      {activeModalResource && (
        <ResourceModal
          resource={activeModalResource}
          campaign_id={campaign_id}
          myId={id}
          campaign={campaign}
          level={level}
          seenBeasts={characterStore.details?.seen_beasts || []}
          onClose={() => setActiveModalResource(null)}
          onConfirm={handleComplexResourceConfirm}
        />
      )}
    </div>
  );
}
