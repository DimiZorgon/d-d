/**
 * @file page.tsx (DM Dashboard)
 * L'organe de contrôle massif de la partie vue et contrôlée par le Maître du Jeu.
 */
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import {
  CONDITIONS_DB, tickConditions, getConditionFlags, rollConditionOngoingDamage, checkAdvantage, combineRollConditions, applyResistances, ActiveCondition, rollAutomaticSaves
} from "../../../lib/conditionEngine";

import DMSidebarNav from "../../components/dm/DMSidebarNav";
import DMSidebarLogs from "../../components/dm/DMSidebarLogs";
import DMItemDetailModal from "../../components/dm/DMItemDetailModal";
import TabCampaign from "../../components/dm/TabCampaign";
import TabBestiary from "../../components/dm/TabBestiary";
import TabStash from "../../components/dm/TabStash";
import TabGrimoireCompendium from "../../components/dm/TabGrimoireCompendium";
import TabPlayer from "../../components/dm/TabPlayer";
import MapTab from "../../components/dm/MapTab";

import { calculateArmorClass, extractRangeInCases, isAoEAttack } from "../../../lib/dndMath";

type DMTab = "campaign" | "compendium" | "grimoire" | "stash" | "monsters" | string;

/**
 * Centre de contrôle en direct gérant l'état du serveur Supabase, synchronisant le combat, les tokens et le chat.
 * Contient tout le code moteur pour la logique des tours de monstres et résolutions.
 *
 * @returns Le panneau complet en jeu MD.
 */
export default function DMDashboard() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();

  const [campaign, setCampaign] = useState<any>(null);
  const [characters, setCharacters] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<DMTab>("campaign");
  const [loading, setLoading] = useState(true);

  const [isNavOpen, setIsNavOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const [logs, setLogs] = useState<any[]>([]);
  const [dmMessage, setDmMessage] = useState("");

  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [spellLevelFilter, setSpellLevelFilter] = useState<string>("");
  const [spellClassFilter, setSpellClassFilter] = useState<string>("");

  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [dmTargetId, setDmTargetId] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);
  const [aoeRequest, setAoeRequest] = useState<any>(null);

  const requestAoETargets = (type: string, sizeCases: number, sourceToken?: any, maxRangeCases?: number) => {
    return new Promise<any[]>((resolve) => {
      setAoeRequest({ type, sizeCases, resolve, source: sourceToken, maxRange: maxRangeCases });
    });
  };

  const [transactionMode, setTransactionMode] = useState<"give" | "sell">("give");
  const [customPrice, setCustomPrice] = useState(0);
  const [targetPlayerId, setTargetPlayerId] = useState<string>("stash");
  const [showItemCreator, setShowItemCreator] = useState(false);
  const [newItem, setNewItem] = useState({ 
  name: "", type: "Weapon", rarity: "Common", price: 0, weight: 0, 
  damage: "", damageType: "Slashing", healing: "",
  attackType: "single", aoeSize: 20, range: "", armorClass: 0, 
  description: "", isConsumable: false 
});
  useEffect(() => {
    if (!id) return;
    const fetchAll = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");
      const { data: camp } = await supabase.from("campaigns").select("*").eq("id", id).single();
      if (!camp || camp.user_id !== user.id) return router.push("/dashboard");
      setCampaign(camp);
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      if (chars) setCharacters(chars);
      const { data: logData } = await supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(100);
      if (logData) setLogs(logData.reverse());
      setLoading(false);
    };
    fetchAll();

    const campSub = supabase.channel(`camp_${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, p => {
        setCampaign((prev: any) => {
          if (!prev) return p.new;
          const parseJSON = (val: any) => typeof val === 'string' ? JSON.parse(val) : val;
          const newCombat = p.new.combat_state ? parseJSON(p.new.combat_state) : null;
          const newMap = p.new.map_state ? parseJSON(p.new.map_state) : null;
          const newInv = p.new.shared_inventory ? parseJSON(p.new.shared_inventory) : null;
          return {
            ...prev, ...p.new,
            combat_state: (newCombat && Array.isArray(newCombat.combatants)) ? newCombat : prev.combat_state,
            map_state: (newMap && Array.isArray(newMap.tokens)) ? newMap : prev.map_state,
            shared_inventory: (newInv && Array.isArray(newInv)) ? newInv : prev.shared_inventory
          };
        });
      }).subscribe();

    const charSub = supabase.channel(`chars_${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, async () => {
        const { data } = await supabase.from("characters").select("*").eq("campaign_id", id);
        if (data) setCharacters(data);
      }).subscribe();
      
    const logSub = supabase.channel(`logs_${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "campaign_logs", filter: `campaign_id=eq.${id}` }, p => {
        setLogs(prev => [...prev, p.new].slice(-100)); 
      }).subscribe();

    return () => { supabase.removeChannel(campSub); supabase.removeChannel(charSub); supabase.removeChannel(logSub); };
  }, [id, router]);

  useEffect(() => {
    if (activeTab !== "grimoire") return;
    handleSearch({ preventDefault: () => {} } as React.FormEvent, "spells");
  }, [spellLevelFilter, spellClassFilter]);

  const toggleCombat = async () => {
    setIsActionPending(true);
    const inCombat = !campaign?.in_combat;
    let combatState = campaign?.combat_state || { combatants: [], turn_index: 0, round: 1 };

    if (inCombat) {
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => ({
        id: c.id, name: c.name,
        initiative: Math.floor(Math.random() * 20) + 1 + Math.floor(((c.stats?.dex || 10) - 10) / 2),
        is_monster: false, hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, 
        ac: calculateArmorClass(c.stats?.dex || 10, c.inventory?.filter((i:any) => i.isEquipped) || []),
        stats: c.stats, active_conditions: c.details?.conditions || [], 
      }));
      const allCombatants = [...playerCombatants, ...combatState.combatants.filter((c: any) => c.is_monster)].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0, round: 1 };
    } else {
      combatState = { combatants: combatState.combatants.filter((c: any) => c.is_monster), turn_index: 0, round: 1 };
    }
    await supabase.from("campaigns").update({ in_combat: inCombat, combat_state: combatState }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: ` 👑 Le MD a ${inCombat ? "LANCÉ LE COMBAT (Round 1) ⚔️" : "TERMINÉ LE COMBAT 🕊️"}` });
    setIsActionPending(false);
  };

  const handleSpawnMonster = async (monsterInfo: any) => {
    setIsActionPending(true);
    const monsterData = monsterInfo.data || monsterInfo; 
    const dexMod = Math.floor(((monsterData.dexterity || 10) - 10) / 2);
    const newMonster = {
      ...monsterInfo,
      id: `monster-${Date.now()}`, initiative: Math.floor(Math.random() * 20) + 1 + dexMod,
      is_monster: true, hp: monsterData.hit_points, max_hp: monsterData.hit_points,
      ac: Array.isArray(monsterData.armor_class) ? monsterData.armor_class[0]?.value : (monsterData.ac || 10),
      active_conditions: [],
    };
    const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
    await supabase.from("campaigns").update({ combat_state: { ...campaign?.combat_state, combatants: newCombatants } }).eq("id", id);
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const updateMonsterHp = async (combatantId: string, delta: number) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      const currentHp = typeof c.hp === 'object' ? (c.hp.current || 0) : (c.hp || 0);
      return { ...c, hp: Math.max(0, currentHp + delta) };
    });
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updated } });
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated } }).eq("id", id);
  };

  const removeMonster = async (combatantId: string) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.filter((c: any) => c.id !== combatantId);
    let newIndex = campaign.combat_state.turn_index;
    if (newIndex >= updated.length) newIndex = 0;
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated, turn_index: newIndex } }).eq("id", id);
  };

  const toggleMonsterVisibility = async (combatantId: string) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      return { ...c, is_hidden: !c.is_hidden };
    });
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updated } });
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated } }).eq("id", id);
  };

  const nextTurn = async () => {
    if (!campaign?.combat_state?.combatants?.length) return;
    const combatants: any[] = [...campaign.combat_state.combatants];
    const currentIdx = campaign.combat_state.turn_index;
    const currentCombatant = combatants[currentIdx];
    let currentRound = campaign.combat_state.round || 1;
    const allLogs: string[] = [];

    if (currentCombatant && currentCombatant.active_conditions?.length) {
      const { kept, logs: saveLogs } = rollAutomaticSaves(currentCombatant, currentCombatant.active_conditions);
      combatants[currentIdx] = { ...currentCombatant, active_conditions: kept };
      allLogs.push(...saveLogs);

      if (!currentCombatant.is_monster) {
        const { data: charData } = await supabase.from("characters").select("details").eq("id", currentCombatant.id).single();
        if (charData) await supabase.from("characters").update({ details: { ...charData.details, conditions: kept } }).eq("id", currentCombatant.id);
      }
    }

    let nextIdx = (currentIdx + 1) % combatants.length;
    let safetyCounter = 0;
    
    // On enjambe les monstres morts
    while (combatants[nextIdx]?.is_monster && combatants[nextIdx]?.hp <= 0 && safetyCounter < combatants.length) {
      nextIdx = (nextIdx + 1) % combatants.length;
      safetyCounter++;
    }
    if (nextIdx <= currentIdx && safetyCounter < combatants.length) currentRound++;

    const expiryLogs: string[] = [];
    let updatedCombatants = combatants.map((c: any) => {
      const conds = (c.active_conditions || []) as ActiveCondition[];
      if (!conds.length) return c;
      const { active, expired } = tickConditions(conds, currentRound);
      expired.forEach((e: any) => expiryLogs.push(`✨ ${c.name} : [${e.name}] a expiré.`));
      return { ...c, active_conditions: active };
    });

    for (const c of updatedCombatants) {
      if (c.is_monster || !(c.active_conditions || []).length) continue;
      const { data: charData } = await supabase.from("characters").select("details").eq("id", c.id).single();
      if (charData) await supabase.from("characters").update({ details: { ...charData.details, conditions: c.active_conditions } }).eq("id", c.id);
    }

    const nextCombatant = updatedCombatants[nextIdx];
    const nextConds = (nextCombatant.active_conditions || []) as ActiveCondition[];
    const ongoingLogs: string[] = [];
    let totalDmg = 0;

    nextConds.forEach((cond: ActiveCondition) => {
      const result = rollConditionOngoingDamage(cond);
      if (result) { totalDmg += result.damage; ongoingLogs.push(result.log); }
    });

    if (totalDmg > 0) {
      updatedCombatants = updatedCombatants.map((c: any) => {
        if (c.id !== nextCombatant.id) return c;
        const currentHp = typeof c.hp === 'object' ? (c.hp.current || 0) : (c.hp || 0);
        return { ...c, hp: Math.max(0, currentHp - totalDmg) };
      });
      if (!nextCombatant.is_monster) {
        const { data: charData } = await supabase.from("characters").select("hp").eq("id", nextCombatant.id).single();
        if (charData) await supabase.from("characters").update({ hp: { ...charData.hp, current: Math.max(0, charData.hp.current - totalDmg) } }).eq("id", nextCombatant.id);
      }
    }

    const newCombatState = { ...campaign.combat_state, turn_index: nextIdx, round: currentRound, combatants: updatedCombatants };
    await supabase.from("campaigns").update({ combat_state: newCombatState }).eq("id", id);
    setCampaign({ ...campaign, combat_state: newCombatState });

    if (nextIdx === 0) allLogs.push(`🔔 -- DÉBUT DU ROUND ${currentRound} --`);
    allLogs.push(...expiryLogs);
    if (ongoingLogs.length > 0) allLogs.push(`⚡ [${nextCombatant.name}] subit ${totalDmg} dégâts : ${ongoingLogs.join(" | ")}`);

    for (const msg of allLogs) await supabase.from("campaign_logs").insert({ campaign_id: id, message: msg });
  };

  const executeAutoSave = async (desc: string, tgt: any, damage: number, isHit: boolean, attackerId?: string) => {
    let currentLog = "";
    let finalDamage = damage;
    let concentrationLost = false;

    const saveMatch = desc.match(/(?:DC|DD)\s*(\d+)\s*(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma|Force|Dext[ée]rit[ée]|Constitution|Intelligence|Sagesse|Charisme)/i);
    const condMatch = desc.match(/(poisoned|paralyzed|blinded|deafened|frightened|stunned|restrained|prone|unconscious|petrified|diseased|disease|maladie|empoisonn[ée]|paralys[ée]|aveugl[ée]|assourdi|effray[ée]|étourdi|entrav[ée]|à terre|inconscient|p[é]trifi[ée])/i);

    if (saveMatch && !tgt.is_monster) {
      const dc = parseInt(saveMatch[1]);
      const rawStat = saveMatch[2].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const statMap: any = { strength: 'str', force: 'str', dexterity: 'dex', dexterite: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', sagesse: 'wis', charisma: 'cha', charisme: 'cha' };
      const stat = statMap[rawStat] || 'con';
      
      const targetScore = tgt.stats?.[stat] || 10;
      const saveMod = Math.floor((targetScore - 10) / 2);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const saveTotal = d20 + saveMod;
      const saved = saveTotal >= dc;

      if (saved) {
        currentLog += ` 🛡️ JS ${stat.toUpperCase()} réussi (${d20}${saveMod>=0?'+':''}${saveMod}=${saveTotal} vs DD ${dc}).`;
        if (!isHit) finalDamage = Math.floor(finalDamage / 2); 
      } else {
        currentLog += ` 💥 JS ${stat.toUpperCase()} raté (${d20}${saveMod>=0?'+':''}${saveMod}=${saveTotal} vs DD ${dc}).`;
        if (condMatch) {
          const rawCond = condMatch[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const condMap: Record<string, string> = { 
            poisoned: 'poisoned', empoisonne: 'poisoned', empoisonnee: 'poisoned',
            paralyzed: 'paralyzed', paralyse: 'paralyzed', paralysee: 'paralyzed',
            blinded: 'blinded', aveugle: 'blinded', aveuglee: 'blinded',
            deafened: 'deafened', assourdi: 'deafened',
            frightened: 'frightened', effraye: 'frightened', effrayee: 'frightened',
            stunned: 'stunned', etourdi: 'stunned', etourdie: 'stunned',
            restrained: 'restrained', entrave: 'restrained', entravee: 'restrained',
            prone: 'prone', 'a terre': 'prone',
            unconscious: 'unconscious', inconscient: 'unconscious',
            petrified: 'petrified', petrifie: 'petrified', petrifiee: 'petrified',
            diseased: 'diseased', disease: 'diseased', maladie: 'diseased'
          };
          const condId = condMap[rawCond];
          if (condId && CONDITIONS_DB[condId]) {
            const def = CONDITIONS_DB[condId];
            const newCond: ActiveCondition = { id: def.id, name: def.name, startRound: campaign?.combat_state?.round || 1, durationRounds: def.duration };
            if (attackerId) newCond.source = attackerId;
            tgt.active_conditions = [...(tgt.active_conditions || []), newCond];
            currentLog += ` [État: ${def.name}]`;
          }
        }
      }
    }

    if (finalDamage > 0 && (tgt.active_conditions || []).some((c:any) => c.id === "concentration")) {
      const conScore = tgt.stats?.con || 10;
      const conMod = Math.floor((conScore - 10) / 2);
      const dc = Math.max(10, Math.floor(finalDamage / 2));
      const rollCon = Math.floor(Math.random() * 20) + 1;
      if (rollCon + conMod < dc) {
        concentrationLost = true;
        currentLog += ` 🧠 Perte de concentration (Jet: ${rollCon}+${conMod}=${rollCon+conMod} vs DD ${dc}) !`;
      } else {
        currentLog += ` 🧠 Concentration maintenue (Jet: ${rollCon}+${conMod}=${rollCon+conMod} vs DD ${dc}).`;
      }
    }

    return { finalDamage, currentLog, concentrationLost, updatedTgt: tgt };
  };

  const handleMonsterAttack = async (action: any, monster: any) => {
    if (campaign?.in_combat) {
      const currentActor = campaign.combat_state.combatants[campaign.combat_state.turn_index];
      if (currentActor?.id !== monster.id) return alert(`Ce n'est pas le tour de ${monster.name} !`);
    }

    const attackerConds = (monster.active_conditions || []) as ActiveCondition[];
    const attackerFlags = getConditionFlags(attackerConds);
    if (!attackerFlags.canAct) return alert(`❌ Impossible ! ${monster.name} est incapable d'agir.`);

    const currentTokens = campaign?.map_state?.tokens || [];
    const monsterToken = currentTokens.find((t: any) => t.id === monster.id);

    const descText = action.desc || "";
    const normalRange = action.data?.range?.normal || action.range?.normal;
    const maxRange = normalRange ? Math.max(1, Math.ceil(normalRange / 5)) : extractRangeInCases(descText);

    let targetsToHit: any[] = [];
    const loweredDesc = descText.toLowerCase();
    const aoeMatch = loweredDesc.match(/(sphere|cone|cylinder|line|radius|cube|zone|cercle|rayon|ligne|chaque créature)/i);

    if (aoeMatch) {
       let aoeType = 'circle';
       if (loweredDesc.includes('cone') || loweredDesc.includes('cône')) aoeType = 'cone';
       else if (loweredDesc.includes('cube') || loweredDesc.includes('square')) aoeType = 'cube';
       else if (loweredDesc.includes('line') || loweredDesc.includes('ligne')) aoeType = 'line';
       
       let aoeSize = 20; 
       const sizeMatch = loweredDesc.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres|mètre|m)(?:\b|\s|\.|,)/i);
       if (sizeMatch) {
          aoeSize = parseInt(sizeMatch[1]);
          const unit = sizeMatch[2].toLowerCase();
          if (unit.startsWith('m')) {
             aoeSize = Math.round(aoeSize * 3.28); 
          }
       }
       const sizeCases = Math.max(1, Math.ceil(aoeSize / 5));

       alert(`🔥 CIBLAGE ZONE ACTIVÉ :\nCliquez sur la carte pour placer l'attaque (${aoeSize} ft).`);
       const caughtTokens = await requestAoETargets(aoeType, sizeCases, monsterToken, maxRange);
       targetsToHit = campaign.combat_state?.combatants?.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id)) || [];
    } else {
       alert(`🎯 CIBLAGE ACTIVÉ :\nCliquez sur un jeton sur la carte (Portée max: ${maxRange * 5} ft).`);
       const caughtTokens = await requestAoETargets('single', 1, monsterToken, maxRange);
       targetsToHit = campaign.combat_state?.combatants?.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id)) || [];
    }

    targetsToHit = targetsToHit.filter(t => t.id !== monster.id);
    if (targetsToHit.length === 0) return;

    let logMsg = `⚔️ ${monster.name} utilise [${action.name}].\n`;
    let updatedCombatants = [...(campaign?.combat_state?.combatants || [])];

    const attackMatch = action.desc.match(/([+-]\d+)\s+to\s+hit/i);
    const isPureSave = !attackMatch && descText.match(/(?:DC|DD)\s*\d+/i);

    if (attackMatch || isPureSave) {
      for (let tgt of targetsToHit) {
        let roll = 0;
        let total = 0;
        
        if (attackMatch) {
          const bonus = parseInt(attackMatch[1]);
          const targetConds = (tgt.active_conditions || []) as ActiveCondition[];
          const targetFlags = getConditionFlags(targetConds);
          
          const targetIncomingAdv = targetFlags.attackersHaveAdvantage ? "avantage" : "normal";
          const attackerAdv = checkAdvantage(attackerConds, "attack"); 
          const finalAdv = combineRollConditions(targetIncomingAdv, attackerAdv) as "normal" | "avantage" | "desavantage";

          if (finalAdv === "avantage") {
            const r1 = Math.floor(Math.random() * 20) + 1; const r2 = Math.floor(Math.random() * 20) + 1; roll = Math.max(r1, r2);
            logMsg += `[Sur ${tgt.name}] (Avantage ↑ ${r1},${r2}→${roll}) `;
          } else if (finalAdv === "desavantage") {
            const r1 = Math.floor(Math.random() * 20) + 1; const r2 = Math.floor(Math.random() * 20) + 1; roll = Math.min(r1, r2);
            logMsg += `[Sur ${tgt.name}] (Désavantage ↓ ${r1},${r2}→${roll}) `;
          } else {
            roll = Math.floor(Math.random() * 20) + 1;
          }

          total = roll + bonus;
          logMsg += `Jet: ${roll}${bonus >= 0 ? "+" : ""}${bonus} = ${total}.\n`;
        } else {
          logMsg += `[Sur ${tgt.name}] (Capacité direct/Sauvegarde)\n`;
        }
        const autoCrit = getConditionFlags(tgt.active_conditions || []).critVulnerability;
        const isHit = attackMatch ? (roll === 20 || total >= (tgt.ac || 10)) : true;
        const isCrit = attackMatch && (roll === 20 || (autoCrit && isHit));

        if (isHit) {
          const dmgMatch = action.desc.match(/\(([\d]+)d([\d]+)\s*([+-]\s*[\d]+)?\)/i);
          let rawDamage = 0;
          if (dmgMatch) {
            const diceCount = parseInt(dmgMatch[1]) * (isCrit ? 2 : 1);
            const face = parseInt(dmgMatch[2]);
            const mod = dmgMatch[3] ? parseInt(dmgMatch[3].replace(/\s+/g, "")) : 0;
            for (let i = 0; i < diceCount; i++) rawDamage += Math.floor(Math.random() * face) + 1;
            rawDamage = Math.max(0, rawDamage + mod);
          } else {
            const flat = action.desc.match(/Hit:\s*(\d+)/i) || action.desc.match(/(?:takes|subit)\s*(\d+)/i);
            rawDamage = flat ? parseInt(flat[1]) * (isCrit ? 2 : 1) : 0;
          }

          const { finalDamage, currentLog, concentrationLost, updatedTgt } = await executeAutoSave(action.desc, tgt, rawDamage, !!attackMatch, monster.id);
          tgt = updatedTgt;

          const damageTypeMatch = action.desc.match(/(\w+)\s+damage/i);
          const damageType = damageTypeMatch ? damageTypeMatch[1].toLowerCase() : "bludgeoning";

          const actualDamage = applyResistances(finalDamage, damageType, tgt);
          
          if (actualDamage === 0) logMsg += ` 🛡️ ${tgt.name} est Immunisé ! (0 dégât) `;
          else if (actualDamage < rawDamage) logMsg += ` 🩸 ${tgt.name} (Résistance) : ${actualDamage} dmg. `;
          else if (actualDamage > rawDamage) logMsg += ` 🩸 ${tgt.name} (Vulnérabilité) : ${actualDamage} dmg ! `;
          else logMsg += isCrit ? `🎯 CRITIQUE sur ${tgt.name} : ${actualDamage} dmg. ` : `🩸 ${tgt.name} Touché : ${actualDamage} dmg. `;

          logMsg += currentLog; 

          updatedCombatants = updatedCombatants.map((c: any) => {
            if (c.id !== tgt.id) return c;
            let newConds = tgt.active_conditions || [];
            if (concentrationLost) newConds = newConds.filter((cond:any) => cond.id !== "concentration");
            return { ...c, hp: Math.max(0, c.hp - actualDamage), active_conditions: newConds }; 
          });

          if (!tgt.is_monster) {
            const { data: charData } = await supabase.from("characters").select("hp, details").eq("id", tgt.id).single();
            if (charData) {
              let newDetailsConds = charData.details?.conditions || [];
              if (concentrationLost) newDetailsConds = newDetailsConds.filter((cond:any) => cond.id !== "concentration");
              
              await supabase.from("characters").update({ 
                hp: { ...charData.hp, current: Math.max(0, charData.hp.current - actualDamage) },
                details: { ...charData.details, conditions: newDetailsConds }
              }).eq("id", tgt.id);
            }
          }
        } else {
          logMsg += `🛡️ Raté sur ${tgt.name} (CA: ${tgt.ac || 10}). `;
        }
      }
    } else {
      logMsg += `⚡ Capacité spéciale sur ${targetsToHit.map((t:any) => t.name).join(", ")}.`;
    }

    let newTurnIndex = campaign.combat_state.turn_index;
    let currentRound = campaign.combat_state.round || 1;
    if (campaign?.in_combat && updatedCombatants.length > 0) {
      newTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
      let safetyCounter = 0;
      
      // On enjambe les monstres morts
      while (updatedCombatants[newTurnIndex]?.is_monster && updatedCombatants[newTurnIndex]?.hp <= 0 && safetyCounter < updatedCombatants.length) {
        newTurnIndex = (newTurnIndex + 1) % updatedCombatants.length;
        safetyCounter++;
      }
      
      if (newTurnIndex <= campaign.combat_state.turn_index && safetyCounter < updatedCombatants.length) currentRound++;
      logMsg += `\n🔔 C'est à ${updatedCombatants[newTurnIndex].name}.`;
    }

    await supabase.from("campaigns").update({
      combat_state: { ...campaign.combat_state, combatants: updatedCombatants, turn_index: newTurnIndex, round: currentRound },
    }).eq("id", id);
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updatedCombatants, turn_index: newTurnIndex, round: currentRound } });
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: logMsg });
  };

  const handleAddConditionToCombatant = async (combatantId: string, conditionId: string) => {
    const def = CONDITIONS_DB[conditionId];
    if (!def || !campaign?.combat_state) return;
    const currentRound = campaign.combat_state.round || 1;
    const newCondition: ActiveCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };

    const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      const existing: ActiveCondition[] = c.active_conditions || [];
      if (existing.some((e:any) => e.id === def.id)) return c;
      return { ...c, active_conditions: [...existing, newCondition] };
    });

    const newCombatState = { ...campaign.combat_state, combatants: updatedCombatants };
    setCampaign({ ...campaign, combat_state: newCombatState });
    await supabase.from("campaigns").update({ combat_state: newCombatState }).eq("id", id);

    const combatant = campaign.combat_state.combatants.find((c: any) => c.id === combatantId);
    if (combatant && !combatant.is_monster) {
      const { data: charData } = await supabase.from("characters").select("details").eq("id", combatantId).single();
      if (charData) {
        const existing: ActiveCondition[] = charData.details?.conditions || [];
        await supabase.from("characters").update({ details: { ...charData.details, conditions: [...existing.filter((e:any) => e.id !== def.id), newCondition] } }).eq("id", combatantId);
      }
    }
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `⚠️ ${def.icon} MD applique [${def.name}] à ${combatant?.name || combatantId}.${def.duration ? ` (${def.duration} rounds)` : ""}` });
  };

  const handleRemoveConditionFromCombatant = async (combatantId: string, conditionIndex: number) => {
    if (!campaign?.combat_state) return;
    const combatant = campaign.combat_state.combatants.find((c: any) => c.id === combatantId);
    const removedCond: ActiveCondition | undefined = combatant?.active_conditions?.[conditionIndex];

    const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      return { ...c, active_conditions: (c.active_conditions || []).filter((_: any, i: number) => i !== conditionIndex) };
    });
    const newCombatState = { ...campaign.combat_state, combatants: updatedCombatants };
    setCampaign({ ...campaign, combat_state: newCombatState });
    await supabase.from("campaigns").update({ combat_state: newCombatState }).eq("id", id);

    if (combatant && !combatant.is_monster && removedCond) {
      const { data: charData } = await supabase.from("characters").select("details").eq("id", combatantId).single();
      if (charData) {
        const updated = (charData.details?.conditions || []).filter((c: ActiveCondition) => c.id !== removedCond.id);
        await supabase.from("characters").update({ details: { ...charData.details, conditions: updated } }).eq("id", combatantId);
      }
    }
  };

  const handleSendLog = async () => {
    if (!dmMessage.trim()) return;
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🎭 MD: ${dmMessage}` });
    setDmMessage("");
  };

  const openMonsterDetail = (combatant: any) => setSelectedDetail(combatant);

  const handleSearch = async (e: React.FormEvent, category: string) => {
    e.preventDefault();
    const hasSearchText = searchTerm.trim() !== "";
    const hasLevelFilter = spellLevelFilter !== "" && spellLevelFilter !== "all";
    const hasClassFilter = spellClassFilter !== "" && spellClassFilter !== "all";
    
    if (!hasSearchText && !hasLevelFilter && !hasClassFilter) return;
    setIsSearching(true);
    
    let typesToSearch = ["Equipment"];
    if (category === "monsters") typesToSearch = ["Monsters"];
    if (category === "spells") typesToSearch = ["Spells"];
    if (category === "items") typesToSearch = ["Equipment", "Magic-Items"]; 

    let query = supabase.from("srd_compendium").select("*").in("type", typesToSearch);

    if (hasSearchText) query = query.ilike("name", `%${searchTerm}%`);
    if (category === "spells" && hasLevelFilter) query = query.filter("data->>level", "eq", spellLevelFilter);

    const { data } = await query.limit(100);
    let finalData = data || [];

    if (category === "spells" && hasClassFilter) {
      finalData = finalData.filter((item: any) => {
        const classes = item.data?.classes || [];
        return classes.some((c: any) => c.index === spellClassFilter || c.name === spellClassFilter);
      });
    }

    setSearchResults(finalData);
    setIsSearching(false);
  };

  const handleDistributeLoot = async (item: any) => {
    const itemData = item.data || {};
    let smartDesc = itemData.desc || itemData.description;
    if (!smartDesc || smartDesc.length === 0) {
       if (itemData.damage?.damage_dice) smartDesc = [`Arme : ${itemData.damage.damage_dice} dégâts`];
       else if (itemData.armor_class) smartDesc = [`Armure : CA ${itemData.armor_class.base}`];
       else smartDesc = ["Équipement standard."];
    }
    
    const clonedItem = { ...item, description: smartDesc }; 

    if (targetPlayerId === "stash") {
      const newStash = [...(campaign.shared_inventory || []), { ...clonedItem, id: `stash-${Date.now()}` }];
      await supabase.from("campaigns").update({ shared_inventory: newStash }).eq("id", id);
      await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a ajouté [${item.name}] au coffre de groupe.` });
    } else {
      const char = characters.find(c => c.id === targetPlayerId);
      if (!char) return;
      if (transactionMode === "sell") {
        if ((char.currency?.po || 0) < customPrice) return alert(`${char.name} n'a pas assez d'or !`);
        await supabase.from("characters").update({ currency: { ...char.currency, po: char.currency.po - customPrice }, inventory: [...(char.inventory || []), { ...clonedItem, id: `item-${Date.now()}` }] }).eq("id", targetPlayerId);
        await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🛒 ${char.name} a acheté [${item.name}] pour ${customPrice} po.` });
      } else {
        const isSpell = item.type === "Spells"; 
        if (isSpell) {
          await supabase.from("characters").update({ spells: [...(char.spells || []), { ...clonedItem, id: `spell-${Date.now()}` }] }).eq("id", targetPlayerId);
          await supabase.from("campaign_logs").insert({ campaign_id: id, message: `📖 ${char.name} a appris le sort [${item.name}].` });
        } else {
          await supabase.from("characters").update({ inventory: [...(char.inventory || []), { ...clonedItem, id: `item-${Date.now()}` }] }).eq("id", targetPlayerId);
          await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🎁 Le MD a donné [${item.name}] à ${char.name}.` });
        }
      }
    }
    setSelectedDetail(null);
  };

  const togglePlayerAbsence = async (charId: string, currentStatus: boolean) => { await supabase.from("characters").update({ is_absent: !currentStatus }).eq("id", charId); };
  const removePlayer = async (charId: string) => { if (window.confirm("Bannir ce joueur de la campagne ?")) await supabase.from("characters").update({ campaign_id: null }).eq("id", charId); };
  const handleAddXP = async (charId: string, amount: number) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    const newXp = (char.xp || 0) + amount;
    await supabase.from("characters").update({ xp: newXp }).eq("id", charId);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `✨ ${char.name} reçoit ${amount} XP.` });
  };
  const handleAddCurrency = async (charId: string, coinType: string, amount: number) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    await supabase.from("characters").update({ currency: { ...char.currency, [coinType]: (char.currency[coinType] || 0) + amount } }).eq("id", charId);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `💰 ${char.name} reçoit ${amount} ${coinType.toUpperCase()}.` });
  };
  const updateCharacterStat = async (charId: string, field: string, value: any) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    if (field.includes(".")) {
      const [parent, child] = field.split(".");
      await supabase.from("characters").update({ [parent]: { ...char[parent], [child]: value } }).eq("id", charId);
    } else {
      await supabase.from("characters").update({ [field]: value }).eq("id", charId);
    }
  };
  const removePlayerItem = async (charId: string, itemId: string) => {
    const char = characters.find(c => c.id === charId);
    if (char?.inventory) await supabase.from("characters").update({ inventory: char.inventory.filter((i: any) => i.id !== itemId) }).eq("id", charId);
  };

  const handleCreateCustomItem = async (e: React.FormEvent) => {
  e.preventDefault();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return alert("Connectez-vous pour forger.");

  // Construction de la description AoE pour le moteur de combat
  let systemDesc = newItem.description;
  if (newItem.attackType !== 'single') {
    const aoeKeyword = newItem.attackType === 'circle' ? 'sphere' : newItem.attackType;
    systemDesc += ` (Zone: ${aoeKeyword} de ${newItem.aoeSize} ft)`;
  }

  const customData: any = {
    index: `custom-${Date.now()}`,
    name: newItem.name,
    weight: newItem.weight || 0,
    cost: newItem.price ? { quantity: newItem.price, unit: "gp" } : null,
    equipment_category: { name: newItem.type },
    rarity: { name: newItem.rarity },
    desc: [systemDesc],
    // Stockage hybride
    damage: newItem.damage ? { damage_dice: newItem.damage, damage_type: { name: newItem.damageType } } : null,
    healing: newItem.healing || null
  };

  if (newItem.type === "Weapon") {
    customData.weapon_range = newItem.range ? "Ranged" : "Melee";
    if (newItem.range) {
      const parts = newItem.range.split('/');
      customData.range = { normal: parseInt(parts[0]) || 20, long: parts[1] ? parseInt(parts[1]) : null };
    }
  }

  const { error } = await supabase.from("srd_compendium").insert({ 
    type: newItem.type === "Magic Item" || newItem.type === "Potion" ? "Magic-Items" : "Equipment", 
    name: newItem.name, data: customData, is_custom: true, user_id: user.id
  });
  
  if (!error) {
    alert(`⚒️ "${newItem.name}" forgé !`);
    setNewItem({ name: "", type: "Weapon", rarity: "Common", price: 0, weight: 0, damage: "", damageType: "Slashing", healing: "", attackType: "single", aoeSize: 20, range: "", armorClass: 0, description: "", isConsumable: false });
    setShowItemCreator(false);
  }
};

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-purple-500 font-black text-2xl animate-pulse">Chargement du Donjon...</div>;
  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex overflow-hidden font-sans selection:bg-purple-500/30 relative">
      <div className={`fixed inset-y-0 left-0 z-50 h-full w-64 bg-slate-900 shadow-2xl border-r border-slate-800 transform transition-transform duration-300 ease-in-out ${isNavOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <DMSidebarNav campaign={campaign} activeTab={activeTab} setActiveTab={setActiveTab} setSearchResults={setSearchResults} characters={characters} />
      </div>

      <section className={`flex-1 p-4 md:p-8 overflow-y-auto flex flex-col h-full w-full transition-all duration-300 ${isNavOpen ? "md:ml-64" : ""} ${logsOpen ? "md:mr-80" : ""}`}>
        <header className="flex justify-between items-center mb-6 bg-slate-900/50 p-2 rounded-xl border border-slate-800 shrink-0">
          <div className="flex gap-2">
            <button onClick={() => setIsNavOpen(!isNavOpen)} className="bg-slate-800 text-slate-300 px-4 py-2 rounded-lg font-bold">☰ {isNavOpen ? "Fermer" : "Menu"}</button>
            <a href="/dashboard" className="md:hidden bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-lg font-bold transition-colors">🏠 Auberge</a>
          </div>
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-purple-900/50 text-purple-300 px-4 py-2 rounded-lg font-bold">📜 Journal</button>
        </header>

        {activeTab === "campaign" && <TabCampaign campaign={campaign} characters={characters} toggleCombat={toggleCombat} isActionPending={isActionPending} dmTargetId={dmTargetId} setDmTargetId={setDmTargetId} nextTurn={nextTurn} updateMonsterHp={updateMonsterHp} removeMonster={removeMonster} toggleMonsterVisibility={toggleMonsterVisibility} handleMonsterAttack={handleMonsterAttack} openMonsterDetail={openMonsterDetail} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />}
        {activeTab === "monsters" && <TabBestiary searchTerm={searchTerm} setSearchTerm={setSearchTerm} handleSearch={(e: any) => handleSearch(e, "monsters")} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} />}
        {activeTab === "stash" && <TabStash campaign={campaign} campaign_id={id} setCampaign={setCampaign} characters={characters} />}
        {(activeTab === "compendium" || activeTab === "grimoire") && <TabGrimoireCompendium activeTab={activeTab} searchTerm={searchTerm} setSearchTerm={setSearchTerm} handleSearch={(e: any) => handleSearch(e, activeTab === "grimoire" ? "spells" : "items")} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter} spellClassFilter={spellClassFilter} setSpellClassFilter={setSpellClassFilter} showItemCreator={showItemCreator} setShowItemCreator={setShowItemCreator} handleCreateCustomItem={handleCreateCustomItem} newItem={newItem} setNewItem={setNewItem} />}
        {activeChar && <TabPlayer activeChar={activeChar} togglePlayerAbsence={togglePlayerAbsence} removePlayer={removePlayer} handleAddXP={handleAddXP} handleAddCurrency={handleAddCurrency} updateCharacterStat={updateCharacterStat} removePlayerItem={removePlayerItem} />}
        {activeTab === "map" && <MapTab campaign={campaign} id={id} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />}
      </section>

      <div className={`fixed inset-y-0 right-0 z-50 h-full transition-transform w-full md:w-80 ${logsOpen ? "translate-x-0" : "translate-x-full"}`}>
        <DMSidebarLogs logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog} />
      </div>

      <DMItemDetailModal 
              campaign={campaign}
              dmTargetId={dmTargetId}
              handleMonsterDash={async (monster: any) => {
                if (campaign?.in_combat) {
                  const currentActor = campaign.combat_state.combatants[campaign.combat_state.turn_index];
                  if (currentActor?.id !== monster.id) return alert(`Ce n'est pas le tour de ${monster.name} !`);
                }
                const newCond = { id: "dash", name: "Dash (Vitesse x2)", startRound: campaign.combat_state.round || 1, durationRounds: 1 };
                let updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
                  if (c.id !== monster.id) return c;
                  return { ...c, active_conditions: [...(c.active_conditions || []), newCond] };
                });
                let newTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
                let safetyCounter = 0;
                while (updatedCombatants[newTurnIndex]?.is_monster && updatedCombatants[newTurnIndex]?.hp <= 0 && safetyCounter < updatedCombatants.length) {
                  newTurnIndex = (newTurnIndex + 1) % updatedCombatants.length;
                  safetyCounter++;
                }
                let currentRound = campaign.combat_state.round || 1;
                if (newTurnIndex <= campaign.combat_state.turn_index && safetyCounter < updatedCombatants.length) currentRound++;
                
                await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updatedCombatants, turn_index: newTurnIndex, round: currentRound } }).eq("id", id);
                await supabase.from("campaign_logs").insert({ campaign_id: id, message: `💨 ${monster.name} utilise l'action Se Précipiter (Dash) ! Sa vitesse est doublée.` });
                setSelectedDetail(null);
              }}
              selectedDetail={selectedDetail} 
              setSelectedDetail={setSelectedDetail} 
              handleSpawnMonster={handleSpawnMonster} 
              handleDistributeLoot={handleDistributeLoot} 
              transactionMode={transactionMode} 
              setTransactionMode={setTransactionMode} 
              customPrice={customPrice} 
              setCustomPrice={setCustomPrice} 
              targetPlayerId={targetPlayerId} 
              setTargetPlayerId={setTargetPlayerId} 
              characters={characters} 
              handleMonsterAttack={handleMonsterAttack} 
              handleAddConditionToCombatant={handleAddConditionToCombatant} 
              handleRemoveConditionFromCombatant={handleRemoveConditionFromCombatant} 
            />    
    </main>
  );
}