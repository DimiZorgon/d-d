/**
 * @file page.tsx (DM Dashboard)
 * L'organe de contrôle massif de la partie vue et contrôlée par le Maître du Jeu.
 */
"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import {
  CONDITIONS_DB, tickConditions, getConditionFlags, rollConditionOngoingDamage, checkAdvantage, combineRollConditions, applyResistances, ActiveCondition, rollAutomaticSaves
} from "../../../lib/conditionEngine";
import { migrateMapState, isMultiMapState, getActiveMap } from "../../../lib/mapStateUtils";

import DMSidebarNav from "../../../features/dm/components/DMSidebarNav";
import DMSidebarLogs from "../../../features/dm/components/DMSidebarLogs";
import DMItemDetailModal from "../../../features/dm/components/DMItemDetailModal";
import TabCampaign from "../../../features/dm/components/TabCampaign";
import TabBestiary from "../../../features/dm/components/TabBestiary";
import TabStash from "../../../features/dm/components/TabStash";
import TabGrimoireCompendium from "../../../features/dm/components/TabGrimoireCompendium";
import TabPlayer from "../../../features/dm/components/TabPlayer";
import PlayerLoadoutPanel from "../../../features/dm/components/PlayerLoadoutPanel";
import MapTab from "../../../features/dm/components/MapTab";
import TabNPC from "../../../features/dm/components/TabNPC";
import { DiceProvider, useDiceRoller } from "../../components/DiceProvider";

import { calculateArmorClass, extractRangeInCases, isAoEAttack } from "../../../lib/dndMath";

type DMTab = "campaign" | "compendium" | "grimoire" | "stash" | "monsters" | string;

/**
 * Centre de contrôle en direct gérant l'état du serveur Supabase, synchronisant le combat, les tokens et le chat.
 * Contient tout le code moteur pour la logique des tours de monstres et résolutions.
 *
 * @returns Le panneau complet en jeu MD.
 */
export default function DMDashboard() {
  return (
    <DiceProvider>
      <DMDashboardContent />
    </DiceProvider>
  );
}

function DMDashboardContent() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  
  // Utilise le contexte du lanceur
  const { roll3DDice, roll3DDiceDetailed } = useDiceRoller();

  const [campaign, setCampaign] = useState<any>(null);
  const [characters, setCharacters] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<DMTab>("campaign");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [isNavOpen, setIsNavOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  const navCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const logsCloseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleNavMouseLeave = () => {
    navCloseTimeoutRef.current = setTimeout(() => setIsNavOpen(false), 400);
  };
  const handleNavMouseEnter = () => {
    if (navCloseTimeoutRef.current) clearTimeout(navCloseTimeoutRef.current);
    setIsNavOpen(true);
  };

  const handleLogsMouseLeave = () => {
    logsCloseTimeoutRef.current = setTimeout(() => setLogsOpen(false), 400);
  };
  const handleLogsMouseEnter = () => {
    if (logsCloseTimeoutRef.current) clearTimeout(logsCloseTimeoutRef.current);
    setLogsOpen(true);
  };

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

  const requestAoETargets = (type: string, sizeCases: number, sourceToken?: any, maxRangeCases?: number, color?: string) => {
    return new Promise<any[]>((resolve) => {
      setAoeRequest({ type, sizeCases, resolve, source: sourceToken, maxRange: maxRangeCases, color });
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

  const handleTabChange = (tab: string) => {
    if (characters.some((character) => character.id === tab)) setSelectedPlayerId(tab);
    setActiveTab(tab);
  };

  useEffect(() => {
    if (!id) return;
    const fetchAll = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");
      const { data: camp } = await supabase.from("campaigns").select("*").eq("id", id).single();
      if (!camp || camp.user_id !== user.id) return router.push("/dashboard");
      // Auto-migration du format de carte
      if (camp.map_state && !isMultiMapState(camp.map_state)) {
        const migrated = migrateMapState(camp.map_state);
        await supabase.from('campaigns').update({ map_state: migrated }).eq('id', id);
        camp.map_state = migrated;
      }
      setCampaign(camp);
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      if (chars) setCharacters(chars);
      const { data: logData } = await supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(100);
      if (logData) setLogs(logData);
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
            map_state: newMap ? (isMultiMapState(newMap) ? newMap : migrateMapState(newMap)) : prev.map_state,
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
        setLogs(prev => [p.new, ...prev].slice(0, 100)); 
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

    // Lire les monstres depuis le MapSlot actif
    const currentMapState = migrateMapState(campaign?.map_state);
    const activeMap = currentMapState.active_map_id ? currentMapState.maps.find(m => m.id === currentMapState.active_map_id) : null;
    const mapMonsters = activeMap?.combatants || [];

    if (inCombat) {
      // Log initial du combat
      await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a LANCÉ LE COMBAT (Round 1) ⚔️` });
      
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => ({
        id: c.id, name: c.name,
        initiative: Math.floor(Math.random() * 20) + 1 + Math.floor(((c.stats?.dex || 10) - 10) / 2),
        is_monster: false, 
        hp: { current: c.hp?.current || 0, max: c.hp?.max || 0 },
        ac: calculateArmorClass(c.stats?.dex || 10, c.inventory?.filter((i:any) => i.isEquipped) || []),
        stats: c.stats, active_conditions: c.details?.conditions || [], 
      }));
      // Utiliser les monstres du slot de la carte active
      const allCombatants = [...playerCombatants, ...mapMonsters].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0, round: 1 };
    } else {
      // Sauvegarder les monstres survivants dans le MapSlot actif
      const survivingMonsters = combatState.combatants.filter((c: any) => c.is_monster);
      if (activeMap && currentMapState.active_map_id) {
        const updatedMaps = currentMapState.maps.map(m => 
          m.id === currentMapState.active_map_id ? { ...m, combatants: survivingMonsters } : m
        );
        await supabase.from("campaigns").update({ 
          in_combat: false, 
          combat_state: { combatants: survivingMonsters, turn_index: 0, round: 1 },
          map_state: { ...currentMapState, maps: updatedMaps }
        }).eq("id", id);
        await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a TERMINÉ LE COMBAT 🕊️` });
        setIsActionPending(false);
        return;
      }
      combatState = { combatants: survivingMonsters, turn_index: 0, round: 1 };
    }
    await supabase.from("campaigns").update({ in_combat: inCombat, combat_state: combatState }).eq("id", id);
    setIsActionPending(false);
  };

  const handleSpawnMonster = async (monsterInfo: any, targetMapId?: string) => {
    setIsActionPending(true);
    const monsterData = monsterInfo.data || monsterInfo; 
    const dexMod = Math.floor(((monsterData.dexterity || 10) - 10) / 2);
    const newMonster = {
      ...monsterInfo,
      id: `monster-${Date.now()}`, initiative: Math.floor(Math.random() * 20) + 1 + dexMod,
      is_monster: true, 
      hp: { current: monsterData.hit_points, max: monsterData.hit_points }, 
      ac: Array.isArray(monsterData.armor_class) ? monsterData.armor_class[0]?.value : (monsterData.ac || 10),
      active_conditions: [],
    };

    // Ajouter au MapSlot ciblé (ou actif par défaut)
    const currentMapState = migrateMapState(campaign?.map_state);
    const mapId = targetMapId || currentMapState.active_map_id;
    if (mapId) {
      const updatedMaps = currentMapState.maps.map(m => {
        if (m.id !== mapId) return m;
        return { ...m, combatants: [...(m.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative) };
      });
      const updates: any = { map_state: { ...currentMapState, maps: updatedMaps } };
      // Si combat en cours ET qu'on ajoute sur la carte active, aussi mettre à jour combat_state
      if (campaign?.in_combat && mapId === currentMapState.active_map_id) {
        const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
        updates.combat_state = { ...campaign?.combat_state, combatants: newCombatants };
      }
      await supabase.from("campaigns").update(updates).eq("id", id);
    } else {
      // Fallback : pas de carte, ajouter directement au combat_state
      const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
      await supabase.from("campaigns").update({ combat_state: { ...campaign?.combat_state, combatants: newCombatants } }).eq("id", id);
    }
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const updateMonsterHp = async (combatantId: string, delta: number) => {
    if (!campaign?.combat_state) return;
    let playerToSync = null;
    let newHpVal = 0;

    const updated = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      const currentHp = typeof c.hp === 'object' ? (c.hp.current || 0) : (c.hp || 0);
      const maxHp = typeof c.hp === 'object' ? (c.hp.max || currentHp) : (c.max_hp || currentHp);
      newHpVal = Math.max(0, currentHp + delta);
      
      if (!c.is_monster) playerToSync = c;

      return { ...c, hp: { current: newHpVal, max: maxHp } }; 
    });
    
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updated } });
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated } }).eq("id", id);

    if (playerToSync) {
      const char = characters.find(ch => ch.id === combatantId);
      if (char) {
        const charMax = typeof char.hp === 'object' ? (char.hp.max || newHpVal) : newHpVal;
        await supabase.from("characters").update({ hp: { max: charMax, current: newHpVal } }).eq("id", combatantId);
      }
    }
  };

  const setCombatantHp = async (combatantId: string, newHp: number) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      const maxHp = typeof c.hp === 'object' ? (c.hp.max || newHp) : (c.max_hp || newHp);
      return { ...c, hp: { current: Math.max(0, newHp), max: maxHp } }; // 🐛 FIX
    });
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updated } });
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated } }).eq("id", id);
    
    const combatant = campaign.combat_state.combatants.find((c: any) => c.id === combatantId);
    if (combatant && !combatant.is_monster) {
         const char = characters.find(c => c.id === combatantId);
         if (char) {
             const maxHp = typeof char.hp === 'object' ? (char.hp.max || newHp) : newHp;
             await supabase.from("characters").update({ hp: { max: maxHp, current: Math.max(0, newHp) } }).eq("id", combatantId);
         }
    }
  };

  const removePlayer = async (charId: string) => { 
       const { error } = await supabase.rpc("remove_character_from_campaign", { char_id: charId });
       if (error) {
         console.error("Erreur lors de l'expulsion :", error);
         alert("Veuillez créer la fonction SQL 'remove_character_from_campaign' dans Supabase.");
       } else {
         setCharacters(prev => prev.filter(c => c.id !== charId));
         setActiveTab("campaign");
       }
  };

  const removeMonster = async (combatantId: string) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.filter((c: any) => c.id !== combatantId);
    let newIndex = campaign.combat_state.turn_index;
    if (newIndex >= updated.length) newIndex = 0;
    // Aussi retirer du MapSlot actif
    const currentMapState = migrateMapState(campaign?.map_state);
    const activeMapId = currentMapState.active_map_id;
    const updates: any = { combat_state: { ...campaign.combat_state, combatants: updated, turn_index: newIndex } };
    if (activeMapId) {
      const updatedMaps = currentMapState.maps.map(m => {
        if (m.id !== activeMapId) return m;
        return { ...m, combatants: (m.combatants || []).filter((c: any) => c.id !== combatantId) };
      });
      updates.map_state = { ...currentMapState, maps: updatedMaps };
    }
    await supabase.from("campaigns").update(updates).eq("id", id);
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

  const handleMonsterStatCheck = async (monster: any, statName: string) => {
    const data = monster.data || monster;
    const statKeyMap: any = { 
      'Strength': 'strength', 'Dexterity': 'dexterity', 'Constitution': 'constitution', 
      'Intelligence': 'intelligence', 'Wisdom': 'wisdom', 'Charisma': 'charisma',
      'FOR': 'strength', 'DEX': 'dexterity', 'CON': 'constitution', 
      'INT': 'intelligence', 'SAG': 'wisdom', 'CHA': 'charisma'
    };
    const internalKey = statKeyMap[statName] || statName.toLowerCase();
    const score = data[internalKey] || monster.stats?.[statName.toLowerCase().substring(0,3)] || 10;
    const mod = Math.floor((score - 10) / 2);
    
    const { rawResults } = await roll3DDiceDetailed("1d20");
    const d20 = rawResults[0]?.value;
    const total = d20 + mod;
    
    const msg = `🎲 **${monster.name}** fait un jet de **${statName}** : 1d20(${d20}) ${mod >= 0 ? '+' : ''}${mod} = **${total}**`;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: msg });
  };

  const handleToggleAdvantage = async (combatantId: string, state: 'avantage' | 'desavantage' | 'normal') => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.map((c: any) => {
      if (c.id !== combatantId) return c;
      const newState = c.forced_condition === state ? 'normal' : state;
      return { ...c, forced_condition: newState };
    });
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updated } });
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: updated } }).eq("id", id);
  };

  const nextTurn = async (providedCombatants?: any[]) => {
    if (!campaign?.combat_state?.combatants?.length) return;
    const combatants: any[] = Array.isArray(providedCombatants) ? providedCombatants : [...campaign.combat_state.combatants];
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
    
    // On enjambe les monstres morts ET les monstres cachés (ils jouent en coulisses, pas en public)
    while (
      combatants[nextIdx]?.is_monster &&
      ( (typeof combatants[nextIdx]?.hp === 'object' ? combatants[nextIdx]?.hp.current : combatants[nextIdx]?.hp) <= 0 || combatants[nextIdx]?.is_hidden) &&
      safetyCounter < combatants.length
    ) {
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
        const maxHp = typeof c.hp === 'object' ? (c.hp.max || currentHp) : (c.max_hp || currentHp);
        return { ...c, hp: { current: Math.max(0, currentHp - totalDmg), max: maxHp } };
      });
      if (!nextCombatant.is_monster) {
        const { data: charData } = await supabase.from("characters").select("hp").eq("id", nextCombatant.id).single();
        if (charData) {
          const curHp = typeof charData.hp === 'object' ? (charData.hp.current || 0) : (charData.hp || 0);
          const maxHp = typeof charData.hp === 'object' ? (charData.hp.max || curHp) : (charData.hp || curHp);
          await supabase.from("characters").update({ hp: { max: maxHp, current: Math.max(0, curHp - totalDmg) } }).eq("id", nextCombatant.id);
        }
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

  const executeAutoSave = async (desc: string, tgt: any, damage: number, isHit: boolean, d20_save?: number, d20_con?: number, attackerId?: string) => {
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
      
      const targetScore = tgt.details?.stats?.[stat] || tgt.stats?.[stat] || 10;
      const saveMod = Math.floor((targetScore - 10) / 2);
      let d20 = d20_save ?? 10;
      if (d20_save === undefined) {
         const { rawResults } = await roll3DDiceDetailed("1d20");
         d20 = rawResults[0]?.value || 10;
      }
      const saveTotal = d20 + saveMod;
      const saved = saveTotal >= dc;

      if (saved) {
        currentLog += ` 🛡️ JS ${stat.toUpperCase()} réussi (Jet: 1d20 ${saveMod>=0?'+':'-'} ${Math.abs(saveMod)} -> ${saveTotal} vs DD ${dc}).`;
        if (!isHit) finalDamage = Math.floor(finalDamage / 2); 
      } else {
        currentLog += ` 💥 JS ${stat.toUpperCase()} raté (Jet: 1d20 ${saveMod>=0?'+':'-'} ${Math.abs(saveMod)} -> ${saveTotal} vs DD ${dc}).`;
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
      const conScore = tgt.details?.stats?.con || tgt.stats?.con || 10;
      const conMod = Math.floor((conScore - 10) / 2);
      const dc = Math.max(10, Math.floor(finalDamage / 2));
      let rollCon = d20_con ?? 10;
      if (d20_con === undefined) {
         const { rawResults } = await roll3DDiceDetailed("1d20");
         rollCon = rawResults[0]?.value || 10;
      }
      if (rollCon + conMod < dc) {
        concentrationLost = true;
        currentLog += ` 🧠 Perte de concentration (Jet: 1d20 ${conMod >= 0 ? '+' : '-'} ${Math.abs(conMod)} -> ${rollCon + conMod} vs DD ${dc}) !`;
      } else {
        currentLog += ` 🧠 Concentration maintenue (Jet: 1d20 ${conMod >= 0 ? '+' : '-'} ${Math.abs(conMod)} -> ${rollCon + conMod} vs DD ${dc}).`;
      }
    }

    return { finalDamage, currentLog, concentrationLost, updatedTgt: tgt };
  };

  const handleMonsterAttack = async (monster: any, action: any) => {
    // 1. Fermer la fiche pour voir la carte
    setSelectedDetail(null);

    // 2. Trouver le pion du monstre sur la grille (indispensable pour les cases jaunes)
    const activeMapForAttack = getActiveMap(campaign?.map_state);
    const monsterToken = (activeMapForAttack?.tokens || []).find(
      (t: any) => t.id === monster.id || t.id === monster.monster_id
    );

    if (!monsterToken) {
      console.error("Impossible de localiser le monstre sur la carte.");
      return;
    }

    // 3. Calcul de la portée et détection AoE
    const descText = action.desc || "";
    const isAoE = isAoEAttack(descText);
    let rangeCases = 999; // On initialise haut pour trouver le minimum

    // --- LOGIQUE MULTI-ATTAQUE : PORTÉE LA PLUS COURTE ---
    if (action.name === "Multiattack" && action.actions) {
      action.actions.forEach((sub: any) => {
        const subDef = (monster.data?.actions || monster.actions || []).find(
          (a: any) => a.name === sub.action_name
        );
        if (subDef) {
          const subRange = extractRangeInCases(subDef.desc || "");
          if (subRange < rangeCases) rangeCases = subRange;
        }
      });
      // Si aucune portée n'a été trouvée dans les sous-actions, défaut à 1 case
      if (rangeCases === 999) rangeCases = 1;
    } else {
      // Attaque simple
      rangeCases = extractRangeInCases(descText);
    }

    let caughtTokens: any[] = [];

    // 4. Déclenchement du ciblage visuel (Jaune = Portée, Rouge = Cible/Zone)
    if (isAoE) {
      const desc = descText.toLowerCase();
      let aoeType = 'circle';
      if (desc.includes('cone') || desc.includes('cône')) aoeType = 'cone';
      else if (desc.includes('line') || desc.includes('ligne')) aoeType = 'line';
      else if (desc.includes('cube') || desc.includes('square')) aoeType = 'cube';

      // Calcul de la taille de l'AoE (ex: "15-foot cone")
      const sizeMatch = desc.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres|m)/);
      const sizeCases = sizeMatch ? Math.ceil(parseInt(sizeMatch[1]) / 5) : 3;

      // requestAoETargets(forme_rouge, taille_rouge, token_source, rayon_jaune)
      caughtTokens = await requestAoETargets(aoeType, sizeCases, monsterToken, rangeCases);
    } else {
      // Attaque ciblée classique (Jaune = Portée, Rouge = 1 case cible)
      caughtTokens = await requestAoETargets('single', 1, monsterToken, rangeCases);
    }

    if (!caughtTokens || caughtTokens.length === 0) return;

    try {
      // 5. Résolution de l'attaque sur les cibles sélectionnées
      const targets = characters.filter(c => caughtTokens.some((t: any) => t.id === c.id));
      let logMsg = `⚔️ **${monster.name}** lance **${action.name}**.\n`;
      let updatedCombatants = [...(campaign?.combat_state?.combatants || [])];

      // PRE-ROLL GROUPÉ POUR LES SAUVEGARDES (Point 2) ---
    let groupedSaves: number[] = [];
    const saveMatch = (action.desc || "").match(/(?:DC|DD)\s*(\d+)/i);
    if (saveMatch && targets.length > 1) {
       const { rawResults } = await roll3DDiceDetailed(`${targets.length}d20`);
       groupedSaves = rawResults.map(r => r.value);
    }
    const rollDice = async (diceStr: string, isCrit: boolean = false) => {
      const match = diceStr.match(/(\d+)d(\d+)(?:\s*([+\-])\s*(\d+))?/);
      if (!match) return { value: parseInt(diceStr) || 0, formula: diceStr, breakdown: diceStr };
      
      let count = parseInt(match[1]);
      const faces = parseInt(match[2]);
      const op = match[3] || "+";
      const bonus = match[4] ? parseInt(match[4]) : 0;
      
      const originalCount = count;
      if (isCrit) count *= 2;
      
      const formula = `${count}d${faces}${bonus !== 0 ? ` ${op} ${bonus}` : ""}`;
      
      // Lance physiquement les dés
      const rolledTotal = await roll3DDice(`${count}d${faces}`);
      const finalValue = op === "+" ? rolledTotal + bonus : rolledTotal - bonus;
      
      return { 
        value: finalValue, 
        formula, 
        breakdown: `${formula} -> ${finalValue}` 
      };
    };

    for (const target of targets) {
      const targetAC = calculateArmorClass(
        target.details?.stats?.dex || target.stats?.dex || 10, 
        target.details?.inventory || target.inventory || []
      );
      let totalDmg = 0;
      const damageBreakdowns: string[] = [];
      let subLog = `\n➤ **${target.name}** : `;

      const execAttack = async (atk: any) => {
        const bonus = atk.attack_bonus || 0;
        
        const monsterCombatant = campaign?.combat_state?.combatants?.find((c: any) => c.id === monster.id || c.id === monster.monster_id);
        const forcedCond = monsterCombatant?.forced_condition || 'normal';
        
        const targetConds = target.active_conditions || target.details?.conditions || [];
        const targetFlags = getConditionFlags(targetConds);
        
        let engineCond: 'normal' | 'avantage' | 'desavantage' = 'normal';
        if (targetFlags.attackersHaveAdvantage && targetFlags.attackersHaveDisadvantage) engineCond = 'normal';
        else if (targetFlags.attackersHaveAdvantage) engineCond = 'avantage';
        else if (targetFlags.attackersHaveDisadvantage) engineCond = 'desavantage';
        
        const finalCond = combineRollConditions(forcedCond as any, engineCond);
        
        let d20 = 10;
        if (finalCond === 'normal') {
          d20 = await roll3DDice("1d20");
        } else {
          const { rawResults } = await roll3DDiceDetailed("2d20");
          const r1 = rawResults[0]?.value || 0;
          const r2 = rawResults[1]?.value || 0;
          d20 = finalCond === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
        }

        const totalHit = d20 + bonus;
        
        const hit = isAoE || d20 === 20 || totalHit >= targetAC;
        const rollInfo = `🎲 1d20 ${bonus >= 0 ? "+" : "-"} ${Math.abs(bonus)} -> ${totalHit} (vs CA ${targetAC})`;

        if (hit) {
          let dmg = 0;
          for (const d of (atk.damage || [])) {
            if(d.damage_dice) {
              const res = await rollDice(d.damage_dice, d20 === 20 && !isAoE);
              const dmgType = d.damage_type?.name || d.damage_type?.index || d.type || "slashing";
              const finalDmg = applyResistances(res.value, dmgType, target);
              dmg += finalDmg;
              damageBreakdowns.push(`${res.breakdown}${finalDmg < res.value ? ' (🛡️ Résistant)' : finalDmg > res.value ? ' (🔥 Vulnérable)' : ''}`);
            }
          }
          totalDmg += dmg;
          return `${isAoE ? '🎯 Zone touchée' : rollInfo} -> **Touché** (💥 ${damageBreakdowns.join(" + ")})`;
        }
        return `🛡️ ${rollInfo} -> **Raté**`;
      };

      if (action.name === "Multiattack" && action.actions) {
        for (const s of action.actions) {
          const subDef = (monster.data?.actions || monster.actions || []).find((a: any) => a.name === s.action_name);
          if (subDef) {
            for (let i = 0; i < (s.count || 1); i++) {
              const result = await execAttack(subDef);
              subLog += `\n  - ${result}`;
            }
          }
        }
      } else {
        subLog += await execAttack(action);
      }

      logMsg += subLog;

      // --- NOUVEAU : GESTION AUTO-SAVE & CONCENTRATION ---
      const d20_save = groupedSaves.length > 0 ? groupedSaves.shift() : undefined;
      const { finalDamage, currentLog, updatedTgt } = await executeAutoSave(action.desc || "", target, totalDmg, isAoE, d20_save, undefined, monster.id);
      totalDmg = finalDamage;
      logMsg += currentLog;

      // Lecture des HP depuis la table characters : format { max, current }
      const { data: charHpData } = await supabase.from("characters").select("hp").eq("id", updatedTgt.id).single();
      const storedHp = charHpData?.hp;
      const curHp = typeof storedHp === 'object' && storedHp !== null ? (storedHp.current ?? 0) : (storedHp ?? 0);
      const maxHp = typeof storedHp === 'object' && storedHp !== null ? (storedHp.max ?? curHp) : curHp;
      const newHp = Math.max(0, curHp - totalDmg);
      const hpToSave = { max: maxHp, current: newHp };

      if (totalDmg > 0) {
        logMsg += `\n❤️ **${updatedTgt.name}** : ${curHp} → **${newHp}** PV (${curHp}/${maxHp} - ${totalDmg} dégâts)`;
      }

      const { error } = await supabase
        .from("characters")
        .update({ 
          hp: hpToSave,
          details: { ...updatedTgt.details, conditions: updatedTgt.active_conditions }
        })
        .eq("id", updatedTgt.id);

      if (error) {
        console.error(`❌ Erreur BDD lors de la mise à jour des PV de ${updatedTgt.name} :`, error);
      }
      
      updatedCombatants = updatedCombatants.map(c => c.id === updatedTgt.id ? { ...c, hp: hpToSave, active_conditions: updatedTgt.active_conditions } : c);
    }

      // 6. Envoi du log de combat et passage au tour suivant
      await supabase.from("campaign_logs").insert({ campaign_id: id, message: logMsg.trim() });
      await nextTurn(updatedCombatants); 
    } catch (err: any) {
      console.error("❌ ERREUR LORS DE L'ATTAQUE :", err);
      await supabase.from("campaign_logs").insert({ campaign_id: id, message: `❌ Erreur système lors de l'attaque de ${monster.name} : ${err.message}` });
    }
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

  const handleSendLog = async (speakerName: string = "MD") => {
    if (!dmMessage.trim()) return;
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🎭 ${speakerName}: ${dmMessage}` });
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
      
      // ⚠️ IMPORTANT : Toujours récupérer l'état frais du joueur pour ne pas écraser son inventaire !
      const { data: latestChar } = await supabase.from("characters").select("inventory, spells, currency").eq("id", targetPlayerId).single();
      if (!latestChar) return;

      if (transactionMode === "sell") {
        if ((latestChar.currency?.po || 0) < customPrice) return alert(`${char.name} n'a pas assez d'or !`);
        await supabase.from("characters").update({ 
          currency: { ...latestChar.currency, po: latestChar.currency.po - customPrice }, 
          inventory: [...(latestChar.inventory || []), { ...clonedItem, id: `item-${Date.now()}` }] 
        }).eq("id", targetPlayerId);
        await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🛒 ${char.name} a acheté [${item.name}] pour ${customPrice} po.` });
      } else {
        const isSpell = item.type === "Spells"; 
        if (isSpell) {
          await supabase.from("characters").update({ spells: [...(latestChar.spells || []), { ...clonedItem, id: `spell-${Date.now()}` }] }).eq("id", targetPlayerId);
          await supabase.from("campaign_logs").insert({ campaign_id: id, message: `📖 ${char.name} a appris le sort [${item.name}].` });
        } else {
          await supabase.from("characters").update({ inventory: [...(latestChar.inventory || []), { ...clonedItem, id: `item-${Date.now()}` }] }).eq("id", targetPlayerId);
          await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🎁 Le MD a donné [${item.name}] à ${char.name}.` });
        }
      }
    }
    setSelectedDetail(null);
  };

  const togglePlayerAbsence = async (charId: string, currentStatus: boolean) => { await supabase.from("characters").update({ is_absent: !currentStatus }).eq("id", charId); };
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
  const removePlayerItem = async (charId: string, itemId: string, collection: "inventory" | "spells") => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    const items: { id: string }[] = char[collection] || [];
    if (!items.some(item => item.id === itemId)) return;

    const updatedItems = items.filter(item => item.id !== itemId);
    const { error } = await supabase.from("characters").update({ [collection]: updatedItems }).eq("id", charId);
    if (error) {
      console.error(`Erreur lors du retrait de l'élément du ${collection} :`, error);
      alert("Impossible de retirer cet élément. Veuillez réessayer.");
      return;
    }

    setCharacters(prev => prev.map(character =>
      character.id === charId ? { ...character, [collection]: updatedItems } : character
    ));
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
    // alert(`⚒️ "${newItem.name}" forgé !`);
    setNewItem({ name: "", type: "Weapon", rarity: "Common", price: 0, weight: 0, damage: "", damageType: "Slashing", healing: "", attackType: "single", aoeSize: 20, range: "", armorClass: 0, description: "", isConsumable: false });
    setShowItemCreator(false);
  }
};

  if (loading) return <div className="min-h-screen bg-stone-950 flex items-center justify-center text-red-700 font-black font-serif text-2xl animate-pulse uppercase tracking-[0.2em]">Chargement du Donjon...</div>;
  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="h-screen min-h-0 bg-stone-950 text-stone-300 flex overflow-hidden font-sans selection:bg-red-900/40 relative">
      <div 
        className={`fixed inset-y-0 left-0 z-50 h-full w-64 bg-stone-900 shadow-2xl border-r border-stone-800 transform transition-transform duration-300 ease-in-out ${isNavOpen ? "translate-x-0" : "-translate-x-full"}`}
        onMouseEnter={handleNavMouseEnter}
        onMouseLeave={handleNavMouseLeave}
      >
        <DMSidebarNav campaign={campaign} activeTab={activeTab} setActiveTab={handleTabChange} setSearchResults={setSearchResults} characters={characters} isNavOpen={isNavOpen} setIsNavOpen={setIsNavOpen} />
      </div>

      {!isNavOpen && (
        <>
          <div className="fixed inset-y-0 left-0 w-6 z-40 hidden lg:block cursor-ew-resize" onMouseEnter={handleNavMouseEnter} />
          <button data-testid="btn-page-1" 
            onClick={() => setIsNavOpen(true)} 
            className="fixed top-4 left-4 z-40 bg-stone-800 border border-stone-700 text-stone-300 px-4 py-2 rounded-lg font-bold shadow-2xl transition-all hover:bg-stone-700 lg:hidden"
          >
            ☰ Menu
          </button>
        </>
      )}

      {!logsOpen && (
        <>
          <div className="fixed inset-y-0 right-0 w-6 z-40 hidden lg:block cursor-ew-resize" onMouseEnter={handleLogsMouseEnter} />
          <button data-testid="btn-page-2" 
            onClick={() => setLogsOpen(true)} 
            className="fixed top-4 right-4 z-40 bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 px-4 py-2 rounded-lg font-black shadow-2xl uppercase text-xs tracking-widest lg:hidden"
          >
            📜 Journal
          </button>
        </>
      )}

      <section className={`min-h-0 flex-1 p-4 pt-20 md:p-8 overflow-y-auto flex flex-col h-full w-full transition-all duration-300 ${isNavOpen ? "md:ml-64" : ""} ${logsOpen ? "md:mr-80" : ""}`}>

        {activeTab === "campaign" && (
          <TabCampaign 
            campaign={campaign} 
            characters={characters} 
            toggleCombat={toggleCombat} 
            isActionPending={isActionPending} 
            dmTargetId={dmTargetId} 
            setDmTargetId={setDmTargetId} 
            nextTurn={nextTurn} 
            updateMonsterHp={updateMonsterHp} 
            setCombatantHp={setCombatantHp} 
            removeMonster={removeMonster} 
            toggleMonsterVisibility={toggleMonsterVisibility} 
            handleMonsterAttack={handleMonsterAttack} 
            openMonsterDetail={openMonsterDetail} 
            aoeRequest={aoeRequest} 
            setAoeRequest={setAoeRequest}
            handleToggleAdvantage={handleToggleAdvantage}
          />
        )}
        {activeTab === "monsters" && <TabBestiary searchTerm={searchTerm} setSearchTerm={setSearchTerm} handleSearch={(e: any) => handleSearch(e, "monsters")} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} />}
        {activeTab === "stash" && <TabStash campaign={campaign} campaign_id={id} setCampaign={setCampaign} characters={characters} />}
        {activeTab === "npc" && <TabNPC campaign={campaign} setCampaign={setCampaign} id={id} />}
        {(activeTab === "compendium" || activeTab === "grimoire") && (
          <div className="flex min-w-0 flex-col gap-6 lg:flex-row">
            <div className="min-w-0 flex-1">
              <TabGrimoireCompendium activeTab={activeTab} searchTerm={searchTerm} setSearchTerm={setSearchTerm} handleSearch={(e: any) => handleSearch(e, activeTab === "grimoire" ? "spells" : "items")} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter} spellClassFilter={spellClassFilter} setSpellClassFilter={setSpellClassFilter} showItemCreator={showItemCreator} setShowItemCreator={setShowItemCreator} handleCreateCustomItem={handleCreateCustomItem} newItem={newItem} setNewItem={setNewItem} />
            </div>
            <PlayerLoadoutPanel
              characters={characters}
              selectedPlayerId={selectedPlayerId}
              onSelectPlayer={setSelectedPlayerId}
            />
          </div>
        )}
        {activeChar && <TabPlayer activeChar={activeChar} togglePlayerAbsence={togglePlayerAbsence} removePlayer={removePlayer} handleAddXP={handleAddXP} handleAddCurrency={handleAddCurrency} updateCharacterStat={updateCharacterStat} removePlayerItem={removePlayerItem} />}
        {activeTab === "map" && <MapTab campaign={campaign} id={id} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />}
      </section>

      <div 
        className={`fixed inset-y-0 right-0 z-50 h-full transition-transform w-full md:w-80 ${logsOpen ? "translate-x-0" : "translate-x-full"}`}
        onMouseEnter={handleLogsMouseEnter}
        onMouseLeave={handleLogsMouseLeave}
      >
        <DMSidebarLogs campaign={campaign} logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog} npcs={campaign?.npcs || []} setLogsOpen={setLogsOpen} />
      </div>

      <DMItemDetailModal 
              campaign={campaign}
              dmTargetId={dmTargetId}
              handleMonsterDash={async (monster: any) => {
                if (campaign?.in_combat) {
                  const currentActor = campaign.combat_state.combatants[campaign.combat_state.turn_index];
                  if (currentActor?.id !== monster.id) return alert(`Ce n'est pas le tour de ${monster.name} !`);
                }
                const newCond = { id: "dashing", name: "Fonçant", startRound: campaign.combat_state.round || 1, durationRounds: 1 };
                const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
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
              handleMonsterStatCheck={handleMonsterStatCheck}
            />    
    </main>
  );
}
