/**
 * @file page.tsx (Play)
 * Exécuteur principal de la session de jeu côté Joueur.
 */
"use client";

import { useEffect, useState, Suspense, useRef, useSyncExternalStore } from "react";
import { useCharacterStore } from "../../lib/characterStore";
import { calculateDistance, calculateModifier, RollCondition, rollD20Condition, calculateProficiencyBonus, extractRangeInCases, getWeaponAttackAbility, getWeaponAttackProfile, isAoEAttack } from "../../lib/dndMath";
import { supabase } from "../../lib/supabaseClient";

import { Tab, XP_THRESHOLDS } from "../../features/play/components/constants";
import ItemDetailModal from "../../features/play/components/ItemDetailModal";
import CombatTimeline from "../../features/play/components/CombatTimeline";
import CharacterSheetTab from "../../features/play/components/CharacterSheetTab";
import SkillsTab from "../../features/play/components/SkillsTab";
import SearchTab from "../../features/play/components/SearchTab";
import StashTab from "../../features/play/components/StashTab";
import SheetInventory from "../../features/play/components/sheet/SheetInventory";
import SidebarLogs from "../../features/play/components/SidebarLogs";
import LevelUpModal from "../../features/play/components/LevelUpModal";
import MapTab from "../../features/play/components/MapTab";
import { checkAdvantage, getDamageBonus, filterActiveConditions, rollAutomaticSaves, combineRollConditions, getConditionFlags } from "../../lib/conditionEngine";
import { useSearchParams } from "next/navigation";
import { DiceProvider, useDiceRoller } from "../components/DiceProvider";
import { migrateMapState, isMultiMapState, getActiveMap } from "../../lib/mapStateUtils";

const CLASS_MAP: Record<string, string> = {
  "Guerrier": "Fighter", "Mage": "Wizard", "Roublard": "Rogue", "Clerc": "Cleric", "Rôdeur": "Ranger",
  "Paladin": "Paladin", "Barde": "Bard", "Barbare": "Barbarian", "Druide": "Druid", "Sorcier": "Sorcerer",
  "Moine": "Monk", "Occultiste": "Warlock"
};

const DEFAULT_STATS = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

interface LevelUpPrompt {
  level: number;
  xp: number;
  nextLevel: number;
  class: string;
  stats: typeof DEFAULT_STATS;
}

function subscribeToViewport(callback: () => void): () => void {
  window.addEventListener('resize', callback);
  return () => window.removeEventListener('resize', callback);
}

function isDesktopViewport(): boolean {
  return window.innerWidth > 768;
}

function getServerViewportSnapshot(): boolean {
  return false;
}

/**
 * Mécanisme d'état de l'application Joueur : websocket Supabase, chargement conditionnel de MapTab, logs et fiche de personnage.
 * Attache les écouteurs de websocket pour recevoir les dégâts reçus ou l'XP donnés par le MD.
 * 
 * @returns Le client VTT en temps réel pour le joueur.
 */
function PlayContent() {
  const searchParams = useSearchParams();
  const urlCharId = searchParams ? searchParams.get("id") : null;

  const characterStore = useCharacterStore();
  const {
    id, campaign_id, name, level, hp, stats, inventory, xp,
    class: characterClass, heal, addDiceLog, applyLevelUp, addItem, removeItem, addSpell, loadCharacter
  } = characterStore;

  const { roll3DDice, roll3DDiceDetailed } = useDiceRoller();

  const [activeTab, setActiveTab] = useState<Tab>('fiche');
  const [rollCondition, setRollCondition] = useState<RollCondition>('normal');
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [campaign, setCampaign] = useState<any>(null);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [campaignLogs, setCampaignLogs] = useState<any[]>([]);
  const [playerMessage, setPlayerMessage] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [spellLevelFilter, setSpellLevelFilter] = useState("all");
  const [isActionPending, setIsActionPending] = useState(false);
  const [logsOpenOverride, setLogsOpenOverride] = useState<boolean | null>(null);
  const isDesktop = useSyncExternalStore(subscribeToViewport, isDesktopViewport, getServerViewportSnapshot);
  const logsOpen = logsOpenOverride ?? isDesktop;
  const setLogsOpen = (open: boolean) => setLogsOpenOverride(open);

  const currentRound = campaign?.combat_state?.round || 1;
  const condFlags = getConditionFlags(filterActiveConditions(characterStore.conditions || [], currentRound));

  const logsCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const turnStateKey = `${campaign_id || ''}:${campaign?.combat_state?.turn_index ?? 0}`;
  const [turnActionState, setTurnActionState] = useState({
    turnKey: '',
    hasAttacked: false,
    movementUsed: 0,
  });
  const isCurrentTurnState = turnActionState.turnKey === turnStateKey;
  const hasAttacked = isCurrentTurnState ? turnActionState.hasAttacked : false;
  const movementUsed = isCurrentTurnState ? turnActionState.movementUsed : 0;
  const setHasAttacked = (attacked: boolean) => {
    setTurnActionState((current) => ({
      turnKey: turnStateKey,
      hasAttacked: attacked,
      movementUsed: current.turnKey === turnStateKey ? current.movementUsed : 0,
    }));
  };
  const setMovementUsed = (nextValue: number | ((current: number) => number)) => {
    setTurnActionState((current) => {
      const currentTurn = current.turnKey === turnStateKey;
      const currentMovement = currentTurn ? current.movementUsed : 0;
      return {
        turnKey: turnStateKey,
        hasAttacked: currentTurn ? current.hasAttacked : false,
        movementUsed: typeof nextValue === 'function' ? nextValue(currentMovement) : nextValue,
      };
    });
  };

  const handleLogsMouseLeave = () => {
    logsCloseTimeoutRef.current = setTimeout(() => setLogsOpen(false), 400);
  };
  const handleLogsMouseEnter = () => {
    if (logsCloseTimeoutRef.current) clearTimeout(logsCloseTimeoutRef.current);
    setLogsOpen(true);
  };

  const [manualPendingLevelUp, setManualPendingLevelUp] = useState<LevelUpPrompt | null>(null);
  const [dismissedAutoLevelUpKey, setDismissedAutoLevelUpKey] = useState<string | null>(null);
  const [aoeRequest, setAoeRequest] = useState<any>(null);

  const requestAoETargets = (
    type: string,
    sizeCases: number,
    sourceToken?: any,
    maxRangeCases?: number,
    color?: string,
    normalRangeCases?: number,
    label?: string,
    allowSelfTarget?: boolean
  ) => {
    setActiveTab('map');
    return new Promise<any[]>((resolve) => {
      setAoeRequest({
        type,
        sizeCases,
        resolve,
        source: sourceToken,
        maxRange: maxRangeCases,
        normalRangeCases,
        color,
        label,
        allowSelfTarget,
      });
    });
  };

  const totalWeight = inventory.reduce((sum: any, item: any) => sum + (item.weight || 0), 0);
  const safeStats = stats || DEFAULT_STATS;
  let expectedLevel = 1;
  if (typeof xp === 'number') {
    for (let i = XP_THRESHOLDS.length - 1; i >= 0; i--) {
      if (xp >= XP_THRESHOLDS[i]) {
        expectedLevel = i + 1;
        break;
      }
    }
  }
  const autoLevelUpKey = id && typeof xp === 'number' && typeof level === 'number' && expectedLevel > level
    ? `${id}:${level}:${expectedLevel}`
    : null;
  const automaticPendingLevelUp = autoLevelUpKey && autoLevelUpKey !== dismissedAutoLevelUpKey
    ? { level, xp, nextLevel: expectedLevel, class: characterClass, stats: safeStats }
    : null;
  const pendingLevelUp = manualPendingLevelUp || automaticPendingLevelUp;
  const setPendingLevelUp = (pending: LevelUpPrompt | null) => {
    setManualPendingLevelUp(pending);
    if (!pending && autoLevelUpKey) setDismissedAutoLevelUpKey(autoLevelUpKey);
  };

  useEffect(() => {
    const initFetch = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      if (urlCharId) {
        const { data: char } = await supabase.from('characters').select('*').eq('id', urlCharId).eq('user_id', user.id).single();
        if (char) loadCharacter(char);
      } else {
        const { data: char } = await supabase.from('characters').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).single();
        if (char) loadCharacter(char);
      }
    };
    initFetch();
  }, [loadCharacter, urlCharId]);

  useEffect(() => {
    if (!campaign_id) return;
    supabase.from('campaigns').select('*').eq('id', campaign_id).single().then(({ data }) => setCampaign(data));
    supabase.from('campaign_logs').select('*').eq('campaign_id', campaign_id).order('created_at', { ascending: false }).limit(100).then(({ data }) => setCampaignLogs(data || []));

    const campChannel = supabase.channel(`camp-${campaign_id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaign_id}` }, (p) => {
        setCampaign((prev: any) => {
          if (!prev) return p.new;
          const parseJSON = (val: any) => typeof val === 'string' ? JSON.parse(val) : val;
          const newCombat = p.new.combat_state ? parseJSON(p.new.combat_state) : null;
          const newMap = p.new.map_state ? parseJSON(p.new.map_state) : null;
          const newInv = p.new.shared_inventory ? parseJSON(p.new.shared_inventory) : null;
          return {
            ...prev, ...p.new,
            combat_state: (newCombat && Array.isArray(newCombat.combatants)) ? newCombat : prev.combat_state,
            map_state: newMap ? (isMultiMapState(newMap) ? newMap : migrateMapState(newMap)) : prev.map_state,
            shared_inventory: (newInv && Array.isArray(newInv)) ? newInv : prev.shared_inventory
          };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_logs', filter: `campaign_id=eq.${campaign_id}` }, (payload) => setCampaignLogs(prev => [payload.new, ...prev].slice(0, 100)))
      .subscribe();
    return () => { supabase.removeChannel(campChannel); };
  }, [campaign_id]);

  useEffect(() => {
    if (!id) return;
    const characterChannel = supabase.channel(`character-updates-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'characters', filter: `id=eq.${id}` }, (payload) => { loadCharacter(payload.new); })
      .subscribe();
    return () => { supabase.removeChannel(characterChannel); };
  }, [id, loadCharacter]);

  const activeCombatant = campaign?.combat_state?.combatants?.[campaign?.combat_state?.turn_index];
  const isMyTurn = campaign?.in_combat && activeCombatant?.id === id;
  const myCombatantGlobal = campaign?.combat_state?.combatants?.find((c: any) => c.id === id);
  const globalForcedCond = myCombatantGlobal?.forced_condition || 'normal';

  // Enregistrement automatique des bêtes rencontrées pour la Forme Sauvage du Druide
  useEffect(() => {
    if (characterClass !== 'Druide' && characterClass !== 'Druid') return;
    if (!campaign?.combat_state?.combatants || !id) return;

    const combatants = campaign.combat_state.combatants;
    let newSeen = false;
    const currentSeen = characterStore.details?.seen_beasts || [];
    const updatedSeen = [...currentSeen];

    for (const c of combatants) {
      if (c.is_monster) {
        const type = c.data?.type?.toLowerCase() || '';
        if ((type === 'beast' || type === 'bête') && !updatedSeen.includes(c.name)) {
          updatedSeen.push(c.name);
          newSeen = true;
        }
      }
    }

    if (newSeen) {
      const newDetails = { ...characterStore.details, seen_beasts: updatedSeen };
      useCharacterStore.setState({ details: newDetails });
      supabase.from('characters').update({ details: newDetails }).eq('id', id).then();
      addDiceLog(`🐾 Nouvelles bêtes mémorisées pour la Forme Sauvage !`);
    }
  }, [campaign?.combat_state?.combatants, id, characterClass, characterStore.details, addDiceLog]);

  const handleConfirmLevelUp = async (hpIncrease: number) => {
    if (!pendingLevelUp || !id) return;
    await applyLevelUp(pendingLevelUp.nextLevel, hpIncrease);
    if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: `🎊 ${name} passe au Niveau ${pendingLevelUp.nextLevel} ! (+${hpIncrease} PV MAX)` });
    setPendingLevelUp(null);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    const typesToSearch = activeTab === 'compendium' ? ['Equipment', 'Magic-Items'] : ['Spells'];
    let query = supabase.from('srd_compendium').select('*').in('type', typesToSearch).ilike('name', `%${searchTerm}%`);
    if (activeTab === 'grimoire' && spellLevelFilter !== "all") query = query.filter("data->>level", "eq", spellLevelFilter);
    const { data } = await query.limit(30);
    let finalData = data || [];
    if (activeTab === 'grimoire') {
      const englishClass = CLASS_MAP[characterClass] || characterClass;
      if (englishClass) {
        finalData = finalData.filter((item: any) => {
          const classes = item.data?.classes || [];
          return classes.some((c: any) => c.index === englishClass.toLowerCase() || c.name === englishClass);
        });
      }
    }
    setSearchResults(finalData);
    setIsSearching(false);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerMessage.trim() || !campaign_id) return;
    setIsActionPending(true);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `🗣️ ${name} : ${playerMessage}` });
    setPlayerMessage("");
    setIsActionPending(false);
  };

  const handleEndTurn = async () => {
    if (!campaign?.combat_state || !campaign_id) return;
    setIsActionPending(true);

    const combatants = campaign.combat_state.combatants;
    const currentIndex = campaign.combat_state.turn_index;
    const currentActor = combatants[currentIndex];

    const logsToAdd: string[] = [];
    const updatedCombatants = [...combatants];

    if (currentActor && currentActor.id === id && currentActor.active_conditions?.length) {
      const { kept, logs: saveLogs } = rollAutomaticSaves(currentActor, currentActor.active_conditions);
      updatedCombatants[currentIndex] = { ...currentActor, active_conditions: kept };
      logsToAdd.push(...saveLogs);

      await supabase.from("characters").update({ details: { ...useCharacterStore.getState().details, conditions: kept } }).eq("id", id);
      useCharacterStore.setState({ conditions: kept });
    }

    let nextIndex = (currentIndex + 1) % updatedCombatants.length;
    let safetyCounter = 0;
    while (updatedCombatants[nextIndex]?.is_monster && (typeof updatedCombatants[nextIndex]?.hp === 'object' ? updatedCombatants[nextIndex]?.hp.current : updatedCombatants[nextIndex]?.hp) <= 0 && safetyCounter < updatedCombatants.length) {
      nextIndex = (nextIndex + 1) % updatedCombatants.length;
      safetyCounter++;
    }
    
    let currentRound = campaign.combat_state.round || 1;
    if (nextIndex <= currentIndex && safetyCounter < updatedCombatants.length) currentRound++;

    const newState = { ...campaign.combat_state, turn_index: nextIndex, round: currentRound, combatants: updatedCombatants };
    const nextActor = newState.combatants[nextIndex];
    setCampaign({ ...campaign, combat_state: newState });

    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", campaign_id);

    if (nextIndex === 0) logsToAdd.push(`🔔 -- DÉBUT DU ROUND ${currentRound} -- C'est à ${nextActor.name}.`);
    else logsToAdd.push(`🔔 Fin du tour de ${name}. C'est à ${nextActor.name} !`);

    for (const msg of logsToAdd) await supabase.from("campaign_logs").insert({ campaign_id, message: msg });

    setIsActionPending(false);
  };

  const handleTakeFromStash = async (item: any, idx: number) => {
    if (!campaign_id) return;
    setIsActionPending(true);
    const isSpell = item.type === "Spells";
    const newStash = [...campaign.shared_inventory];
    newStash.splice(idx, 1);

    if (isSpell) await addSpell(item);
    else await addItem(item);

    await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', campaign_id);
    const logMsg = isSpell ? `📢 ${name} a recopié le sort [${item.name}] depuis le coffre vers son grimoire.` : `📢 ${name} a pris l'objet [${item.name}] dans le coffre.`;
    await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const handleWeaponAttack = async (weapon: any) => {
    if (campaign?.in_combat && !isMyTurn) return alert("Attendez votre tour pour attaquer !");
    if (campaign?.in_combat && hasAttacked) return alert("Vous avez déjà fait une action d'attaque ce tour-ci !");

    const activeMap = getActiveMap(campaign?.map_state);
    const currentTokens = activeMap?.tokens || [];
    const myToken = currentTokens.find((t: any) => t.id === id);
    if (!myToken) return alert("Votre pion doit être placé sur la carte pour attaquer.");

    const rawDescription = weapon.data?.desc || weapon.desc || [];
    const descText = (Array.isArray(rawDescription) ? rawDescription.join(" ") : String(rawDescription)) + " " + (weapon.description || "");
    const weaponProfile = getWeaponAttackProfile(weapon);
    const maxRange = weaponProfile.longRangeCases;

    let targetsToHit: any[] = [];

    if (isAoEAttack(descText)) {
      const loweredDesc = descText.toLowerCase();
      let aoeType = 'circle';
      if (loweredDesc.includes('cone') || loweredDesc.includes('cône')) aoeType = 'cone';
      else if (loweredDesc.includes('cube') || loweredDesc.includes('square')) aoeType = 'cube';
      else if (loweredDesc.includes('line') || loweredDesc.includes('ligne')) aoeType = 'line';

      let aoeSize = 20;
      const sizeMatch = loweredDesc.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres|mètre|m)(?:\b|\s|\.|,)/i);
      if (sizeMatch) {
        aoeSize = parseInt(sizeMatch[1]);
        const unit = sizeMatch[2].toLowerCase();
        if (unit.startsWith('m')) aoeSize = Math.round(aoeSize * 3.28);
      }
      const sizeCases = Math.max(1, Math.ceil(aoeSize / 5));
      const caughtTokens = await requestAoETargets(aoeType, sizeCases, myToken, maxRange);
      targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t: any) => t.id === c.id));
    } else {
      const caughtTokens = await requestAoETargets(
        'single',
        1,
        myToken,
        maxRange,
        undefined,
        weaponProfile.normalRangeCases,
        `${weapon.name} — sélectionnez une cible.`
      );
      targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t: any) => t.id === c.id));
    }

    targetsToHit = targetsToHit.filter(t => t.id !== id);

    if (targetsToHit.length === 0) return;

    const ability = getWeaponAttackAbility(weaponProfile, stats.str, stats.dex);
    const statToUse = ability === 'dex' ? stats.dex : stats.str;
    const statName = ability;

    const attackType = weaponProfile.isRangedAttack ? `attack.ranged.${statName}` : `attack.melee.${statName}`;
    const damageType = weaponProfile.isRangedAttack ? `ranged.${statName}` : `melee.${statName}`;
    const currentRound = campaign?.combat_state?.round || 1;
    const activeConds = filterActiveConditions(useCharacterStore.getState().conditions || [], currentRound);

    const myCombatant = campaign?.combat_state?.combatants?.find((c: any) => c.id === id);
    const forcedCond = myCombatant?.forced_condition || 'normal';
    const engineCondition = checkAdvantage(activeConds, attackType);
    const targetToken = currentTokens.find((token: any) => token.id === targetsToHit[0].id);
    const targetDistance = calculateDistance(myToken, targetToken);
    
    let finalRollCondition = rollCondition;
    if (rollCondition === 'normal') {
      finalRollCondition = combineRollConditions(engineCondition, forcedCond);
    }
    if (weaponProfile.isRangedAttack && targetDistance !== null && targetDistance > weaponProfile.normalRangeCases) {
      finalRollCondition = combineRollConditions(finalRollCondition, 'desavantage');
    }

    const mod = calculateModifier(statToUse);
    const prof = calculateProficiencyBonus(level);
    const attackBonus = mod + prof;

    let baseRoll = 0;
    if (finalRollCondition === 'normal') {
      const { rawResults } = await roll3DDiceDetailed("1d20");
      baseRoll = rawResults[0]?.value || 0;
    } else {
      const { rawResults } = await roll3DDiceDetailed("2d20");
      const r1 = rawResults[0]?.value || 0;
      const r2 = rawResults[1]?.value || 0;
      baseRoll = finalRollCondition === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
    }
    
    setRollCondition('normal');

    const totalHit = baseRoll + attackBonus;

    let logMsg = `⚔️ ${name} attaque avec [${weapon.name}].`;
    let updatedCombatants = [...campaign.combat_state.combatants];
    let gainedXp = 0;
    let anyMonsterKilled = false;

    for (const tgt of targetsToHit) {
      const targetAC = tgt.ac || 10;
      let targetLog = `\n➤ Sur ${tgt.name}: `;

      if (baseRoll === 20 || totalHit >= targetAC) {
        let diceCount = 1, face = 6;
        const damageStr = weapon.data?.damage?.damage_dice || weapon.damage?.damage_dice || "";
        const dmgMatch = damageStr.match(/(\d+)d(\d+)/);
        if (dmgMatch) { diceCount = parseInt(dmgMatch[1]); face = parseInt(dmgMatch[2]); }
        
        const originalDiceCount = diceCount;
        if (baseRoll === 20) diceCount *= 2;

        const rawDamageRoll = await roll3DDice(`${diceCount}d${face}`);
        let damage = Math.max(0, rawDamageRoll + mod);

        const engineBonusDamage = getDamageBonus(activeConds, damageType);
        if (engineBonusDamage > 0) damage += engineBonusDamage;

        const rollFormula = `1d20 ${attackBonus >= 0 ? "+" : "-"} ${Math.abs(attackBonus)}`;
        const dmgFormula = `${diceCount}d${face} ${mod >= 0 ? "+" : "-"} ${Math.abs(mod + (engineBonusDamage || 0))}`;
        
        targetLog += `Jet d'attaque 🎲 ${rollFormula} -> ${totalHit} (vs CA ${targetAC}). `;
        targetLog += baseRoll === 20 
          ? `🎯 CRITIQUE (💥 ${dmgFormula} -> ${damage}) !` 
          : `🩸 Touché (💥 ${dmgFormula} -> ${damage}).`;

        updatedCombatants = updatedCombatants.map((c: any) => {
          if (c.id === tgt.id) {
            if (c.is_monster) {
              const currentHp = typeof c.hp === 'object' ? (c.hp.current || 0) : (c.hp || 0);
              const maxHp = typeof c.hp === 'object' ? (c.hp.max || currentHp) : (c.max_hp || currentHp);
              const newHp = Math.max(0, currentHp - damage);
              
              const monsterXp = c.data?.xp || c.xp || 0;
              if (newHp === 0) { anyMonsterKilled = true; gainedXp += monsterXp; targetLog += ` 💀 MEURT !`; }
              
              return { ...c, hp: { current: newHp, max: maxHp } };
            } else {
              return { ...c, hp: { ...c.hp, current: Math.max(0, (c.hp?.current || 0) - damage) } };
            }
          }
          return c;
        });

        if (!tgt.is_monster) {
          await supabase.from('characters').select('hp').eq('id', tgt.id).single().then(async ({ data }) => {
            if (data) {
              const curHp = typeof data.hp === 'object' ? (data.hp.current || 0) : (data.hp || 0);
              const maxHp = typeof data.hp === 'object' ? (data.hp.max || curHp) : (data.hp || curHp);
              await supabase.from('characters').update({ hp: { max: maxHp, current: Math.max(0, curHp - damage) } }).eq('id', tgt.id);
            }
          });
        }
      } else {
        const rollFormula = `1d20 ${attackBonus >= 0 ? "+" : "-"} ${Math.abs(attackBonus)}`;
        targetLog += `Jet d'attaque 🎲 ${rollFormula} -> ${totalHit} (vs CA ${targetAC}). 🛡️ Raté.`;
      }

      logMsg += targetLog;
    }

    if (anyMonsterKilled && gainedXp > 0) {
      logMsg += `\n🏆 +${gainedXp} XP gagné !`;
      const newXp = (xp || 0) + gainedXp;
      useCharacterStore.setState({ xp: newXp });
      await supabase.from('characters').update({ xp: newXp }).eq('id', id);
    }

    // Fin de combat : seulement si TOUS les monstres VISIBLES (non cachés) sont à 0 PV
    const aliveVisibleMonsters = updatedCombatants.filter((c: any) => {
      const hp = typeof c.hp === 'object' ? (c.hp.current || 0) : (c.hp || 0);
      return c.is_monster && !c.is_hidden && hp > 0;
    });

    // if (aliveVisibleMonsters.length === 0 && campaign?.in_combat) {
    //  logMsg += `\n🏆 Victoire ! FIN DU COMBAT.`;
    //  await supabase.from('campaigns').update({
    //    combat_state: { ...campaign.combat_state, turn_index: 0, round: 1, combatants: updatedCombatants },
    //    in_combat: false
    //  }).eq('id', campaign_id);
    //  addDiceLog(logMsg);
    //  setHasAttacked(true);
    //  return; 
    // }

    const finalUpdatedCombatants = [...updatedCombatants];
    const logsToAdd: string[] = [];

    const currentActor = finalUpdatedCombatants[campaign.combat_state.turn_index];
    if (currentActor && currentActor.id === id && currentActor.active_conditions?.length) {
      const { kept, logs: saveLogs } = rollAutomaticSaves(currentActor, currentActor.active_conditions);
      finalUpdatedCombatants[campaign.combat_state.turn_index] = { ...currentActor, active_conditions: kept };
      logsToAdd.push(...saveLogs);

      await supabase.from("characters").update({ 
        details: { ...useCharacterStore.getState().details, conditions: kept } 
      }).eq("id", id);
      useCharacterStore.setState({ conditions: kept });
    }

    let nextIndex = (campaign.combat_state.turn_index + 1) % finalUpdatedCombatants.length;
    let safetyCounter = 0;
    // On skippe les monstres morts ET les monstres cachés (exactement comme le DM)
    while (
      finalUpdatedCombatants[nextIndex]?.is_monster &&
      (
        (typeof finalUpdatedCombatants[nextIndex]?.hp === 'object' ? finalUpdatedCombatants[nextIndex]?.hp?.current <= 0 : finalUpdatedCombatants[nextIndex]?.hp <= 0) 
        || finalUpdatedCombatants[nextIndex]?.is_hidden
      ) &&
      safetyCounter < finalUpdatedCombatants.length
    ) {
      nextIndex = (nextIndex + 1) % finalUpdatedCombatants.length;
      safetyCounter++;
    }
    
    let nextRound = campaign.combat_state.round || 1;
    if (nextIndex <= campaign.combat_state.turn_index && safetyCounter < finalUpdatedCombatants.length) nextRound++;

    const newState = { 
      ...campaign.combat_state, 
      turn_index: nextIndex, 
      round: nextRound, 
      combatants: finalUpdatedCombatants 
    };
    
    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from('campaigns').update({ combat_state: newState }).eq('id', campaign_id);

    addDiceLog(logMsg);
    
    if (nextIndex === 0) {
      logsToAdd.push(`🔔 -- DÉBUT DU ROUND ${nextRound} -- C'est à ${finalUpdatedCombatants[nextIndex].name}.`);
    } else {
      logsToAdd.push(`🔔 Fin du tour de ${name}. C'est à ${finalUpdatedCombatants[nextIndex].name} !`);
    }

    for (const msg of logsToAdd) await supabase.from("campaign_logs").insert({ campaign_id, message: msg });
    
    setHasAttacked(true);
  };

  const handleAddItemFromCompendium = async (item: any) => {
    setIsActionPending(true);
    try {
      const itemData = item.data || {};
      let smartDesc = itemData.desc || itemData.description;
      if (!smartDesc || smartDesc.length === 0) {
        if (itemData.damage?.damage_dice) smartDesc = [`Arme : ${itemData.damage.damage_dice} dégâts`];
        else if (itemData.armor_class) smartDesc = [`Armure : CA ${itemData.armor_class.base}`];
        else smartDesc = ["Équipement standard."];
      }
      addItem({ id: item.id, name: item.name, weight: itemData.weight || 0, isEquipped: false, description: smartDesc, data: itemData } as any);
      setActiveTab('fiche'); setSelectedDetail(null);
    } catch (err) { console.error(err); }
    setIsActionPending(false);
  };

  const handleAddSpellFromGrimoire = (spell: any) => {
    const spellData = spell.data || {};
    addSpell({ id: spell.id, name: spell.name, level: spellData.level || 0, description: spellData.desc || [], range: spellData.range, casting_time: spellData.casting_time, data: spellData });
    setActiveTab('fiche'); setSelectedDetail(null);
  };

  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 flex flex-col md:flex-row h-screen overflow-hidden relative font-sans">
      <div className="md:hidden shrink-0 flex items-center justify-between p-4 bg-stone-900 border-b border-amber-900/30 gap-2">
        <a href="/dashboard" className="bg-stone-800 border border-stone-700 hover:bg-stone-700 text-stone-400 px-3 py-1.5 rounded text-sm font-bold shadow transition-colors">🏠</a>
        <h1 className="min-w-0 text-xl font-black font-serif text-amber-100 truncate flex-1 text-center">{name}</h1>
        <button
          type="button"
          onClick={() => setLogsOpen(true)}
          aria-label="Ouvrir le journal"
          aria-expanded={logsOpen}
          className="shrink-0 bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 px-3 py-2 rounded-lg font-black shadow uppercase text-xs tracking-widest"
        >
          Journal
        </button>
      </div>

      {!logsOpen && (
        <div className="fixed inset-y-0 right-0 w-6 z-40 hidden md:block cursor-ew-resize" onMouseEnter={handleLogsMouseEnter} />
      )}

      {pendingLevelUp && <LevelUpModal char={pendingLevelUp} onConfirm={handleConfirmLevelUp} onCancel={() => setPendingLevelUp(null)} />}
      {selectedDetail && <ItemDetailModal selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail} activeTab={activeTab} campaign_id={campaign_id} handleAddSpellFromGrimoire={handleAddSpellFromGrimoire} handleAddItemFromCompendium={handleAddItemFromCompendium} />}

      <section className="flex-1 p-4 md:p-8 flex flex-col gap-4 relative z-10 w-full h-full overflow-hidden">
        <header className="shrink-0 hidden md:flex justify-between items-center bg-stone-900/90 p-3 rounded-xl border border-stone-800 shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-4">
            <a href="/dashboard" className="bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-400 px-4 py-2 rounded-lg font-bold shadow text-sm transition-colors">🏠 Retour à l&apos;Auberge</a>
            <h1 className="text-xl font-black font-serif text-amber-100 truncate px-2 border-l border-stone-800 pl-4">{name}</h1>
          </div>
        </header>

        {campaign_id && campaign?.in_combat && campaign?.combat_state?.combatants && (
          <div className="shrink-0">
            <CombatTimeline campaign={campaign} id={id || ""} targetId={targetId} setTargetId={setTargetId} isMyTurn={isMyTurn} handleEndTurn={handleEndTurn} />
          </div>
        )}

        <nav className="shrink-0 flex gap-2 md:gap-3 bg-stone-900 p-2 md:p-3 rounded-xl shadow border border-stone-800 overflow-x-auto no-scrollbar-mobile">
          <button data-testid="btn-fiche" onClick={() => setActiveTab('fiche')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'fiche' ? 'bg-red-900 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)]' : 'text-stone-400 hover:bg-stone-800'}`}>📇 Fiche</button>
          {campaign_id && <button data-testid="btn-carte" onClick={() => setActiveTab('map')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'map' ? 'bg-red-900 text-amber-50' : 'text-stone-400 hover:bg-stone-800'}`}>Carte</button>}
          <button data-testid="btn-inventaire" onClick={() => setActiveTab('inventaire')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'inventaire' ? 'bg-stone-700 text-amber-50 shadow-inner' : 'text-stone-400 hover:bg-stone-800'}`}>🎒 Inventaire</button>
          <button data-testid="btn-competences" onClick={() => setActiveTab('competences')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'competences' ? 'bg-green-900 text-amber-50 shadow-[0_0_10px_rgba(20,83,45,0.3)]' : 'text-stone-400 hover:bg-stone-800'}`}>💪🏻 Compétences</button>
          <button data-testid="btn-compendium" onClick={() => setActiveTab('compendium')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'compendium' ? 'bg-stone-700 text-amber-50 shadow-inner' : 'text-stone-400 hover:bg-stone-800'}`}>🛡️ Armurerie</button>
          <button data-testid="btn-grimoire" onClick={() => setActiveTab('grimoire')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'grimoire' ? 'bg-red-900 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)]' : 'text-stone-400 hover:bg-stone-800'}`}>📖 Grimoire</button>
          {campaign_id && <button data-testid="btn-stash" onClick={() => setActiveTab('stash')} className={`px-4 py-2 rounded-lg font-bold text-sm whitespace-nowrap transition-colors ${activeTab === 'stash' ? 'bg-amber-700 text-amber-50 shadow-[0_0_10px_rgba(180,83,9,0.3)]' : 'text-stone-400 hover:bg-stone-800'}`}>📦 Coffre</button>}
        </nav>

        <div className="flex-1 overflow-y-auto pr-2 pb-4 custom-scrollbar">
          {activeTab === 'fiche' && <CharacterSheetTab campaign_id={campaign_id || ""} campaign={campaign} id={id || ""} targetId={targetId || ""} setSelectedDetail={setSelectedDetail} isMyTurn={isMyTurn} hasAttacked={hasAttacked} setHasAttacked={setHasAttacked} rollCondition={rollCondition} setRollCondition={setRollCondition} handleWeaponAttack={handleWeaponAttack} triggerLevelUpModal={() => setPendingLevelUp({ level, xp, nextLevel: level + 1, class: characterClass, stats: safeStats })} requestAoETargets={requestAoETargets} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} handleEndTurn={handleEndTurn} forcedCond={globalForcedCond} movementUsed={movementUsed} setMovementUsed={setMovementUsed} />}
          {activeTab === 'map' && campaign_id && (
            <div className="h-[min(70vh,700px)] min-h-[400px] min-w-0">
              <MapTab
                campaign={campaign}
                playerId={id || ""}
                aoeRequest={aoeRequest}
                setAoeRequest={setAoeRequest}
                movementUsed={movementUsed}
                setMovementUsed={setMovementUsed}
                isMyTurn={isMyTurn}
              />
            </div>
          )}
          {activeTab === 'inventaire' && <div className="mt-4"><SheetInventory characterStore={characterStore} campaign={campaign} isMyTurn={isMyTurn} hasAttacked={hasAttacked} condFlags={condFlags} handleWeaponAttack={handleWeaponAttack} setSelectedDetail={setSelectedDetail} addDiceLog={addDiceLog} filterEquipped="all" /></div>}
          {activeTab === 'competences' && <SkillsTab safeStats={safeStats} rollCondition={rollCondition} setRollCondition={setRollCondition} addDiceLog={addDiceLog} forcedCond={globalForcedCond} />}
          {activeTab === 'stash' && <StashTab campaign={campaign} setSelectedDetail={setSelectedDetail} handleTakeFromStash={handleTakeFromStash} />}
          {(activeTab === 'compendium' || activeTab === 'grimoire') && (
            <SearchTab activeTab={activeTab} characterClass={characterClass} handleSearch={handleSearch} searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching} spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter} searchResults={searchResults} setSelectedDetail={setSelectedDetail} handleAddSpellFromGrimoire={handleAddSpellFromGrimoire} />
          )}
        </div>
      </section>

      <div 
        className={`fixed md:relative inset-y-0 right-0 z-[70] h-full transition-[width,transform,opacity] duration-300 bg-stone-900 border-l border-stone-800 shadow-2xl flex flex-col shrink-0 ${logsOpen ? 'w-full md:w-80 translate-x-0 opacity-100' : 'w-full md:w-0 translate-x-full md:translate-x-0 md:opacity-0 md:border-none'}`}
        onMouseEnter={handleLogsMouseEnter}
        onMouseLeave={handleLogsMouseLeave}
      >
        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar flex flex-col h-full">
          <SidebarLogs campaign={campaign} campaign_id={campaign_id} campaignLogs={campaignLogs} diceLogs={useCharacterStore(s => s.diceLogs)} playerMessage={playerMessage} setPlayerMessage={setPlayerMessage} handleSendMessage={handleSendMessage} addDiceLog={addDiceLog} setLogsOpen={setLogsOpen} />
        </div>
      </div>

      {isActionPending && <div className="fixed inset-0 z-[100] bg-stone-950/40 backdrop-blur-sm flex items-center justify-center"><div className="bg-stone-900 text-amber-100 font-bold p-4 rounded-xl border border-red-900 animate-pulse">Action...</div></div>}
    </main>
  );
}

export default function Play() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-stone-950 flex items-center justify-center text-amber-600 font-black text-2xl font-serif animate-pulse">Chargement de la partie...</div>}>
      <DiceProvider>
        <PlayContent />
      </DiceProvider>
    </Suspense>
  );
}
