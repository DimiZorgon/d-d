"use client";

import { useEffect, useState } from "react";
import { useCharacterStore } from "../../lib/characterStore";
import { calculateModifier, RollCondition, rollD20Condition, calculateProficiencyBonus, calculateMaxSpellSlots } from "../../lib/dndMath";
import { supabase } from "../../lib/supabaseClient";

import { Tab, XP_THRESHOLDS } from "../components/play/constants";
import ItemDetailModal from "../components/play/ItemDetailModal";
import CombatTimeline from "../components/play/CombatTimeline";
import CharacterSheetTab from "../components/play/CharacterSheetTab";
import SkillsTab from "../components/play/SkillsTab";
import SearchTab from "../components/play/SearchTab";
import StashTab from "../components/play/StashTab";
import SidebarLogs from "../components/play/SidebarLogs";
import MapTab from "../components/play/MapTab";
import LevelUpModal from "../components/play/LevelUpModal"; 
import { checkAdvantage, getDamageBonus, filterActiveConditions } from "../../lib/conditionEngine";
import { useSearchParams } from "next/navigation";

const CLASS_MAP: Record<string, string> = {
  "Guerrier": "Fighter",
  "Mage": "Wizard",
  "Roublard": "Rogue",
  "Clerc": "Cleric",
  "Rôdeur": "Ranger",
  "Paladin": "Paladin",
  "Barde": "Bard",
  "Barbare": "Barbarian",
  "Druide": "Druid",
  "Sorcier": "Sorcerer",
  "Moine": "Monk",
  "Occultiste": "Warlock"
};

export default function Play() {
  const searchParams = useSearchParams();
  const urlCharId = searchParams ? searchParams.get("id") : null;

  const { 
    id, campaign_id, name, level, hp, stats, inventory, xp, 
    class: characterClass, heal, addDiceLog, applyLevelUp, addItem, removeItem, addSpell, loadCharacter
  } = useCharacterStore();
  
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

  const [logsOpen, setLogsOpen] = useState(false);
  const [hasAttacked, setHasAttacked] = useState(false);
  const [pendingLevelUp, setPendingLevelUp] = useState<any>(null);

  const totalWeight = inventory.reduce((sum: any, item: any) => sum + (item.weight || 0), 0);
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  useEffect(() => { if (window.innerWidth > 768) setLogsOpen(true); }, []);
  useEffect(() => { setHasAttacked(false); }, [campaign?.combat_state?.turn_index]);

  useEffect(() => {
    const initFetch = async () => {
       const { data: { user } } = await supabase.auth.getUser();
       if (!user) return;

       if (urlCharId) {
         const { data: char } = await supabase.from('characters')
           .select('*')
           .eq('id', urlCharId)
           .eq('user_id', user.id) // Sécurité
           .single();

         if (char) loadCharacter(char);
       } else {
         const { data: char } = await supabase.from('characters')
           .select('*')
           .eq('user_id', user.id)
           .order('created_at', { ascending: false })
           .limit(1)
           .single();

         if (char) loadCharacter(char);
       }
    };
    initFetch();
  }, [loadCharacter, urlCharId]);

  useEffect(() => {
    if (!campaign_id) return;
    supabase.from('campaigns').select('*').eq('id', campaign_id).single().then(({data}) => setCampaign(data));
    supabase.from('campaign_logs').select('*').eq('campaign_id', campaign_id).order('created_at', { ascending: false }).limit(30).then(({data}) => setCampaignLogs(data || []));

    const campChannel = supabase.channel(`camp-${campaign_id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaign_id}` }, (p) => {
        setCampaign((prev: any) => {
          if (!prev) return p.new;
          
          const parseJSON = (val: any) => typeof val === 'string' ? JSON.parse(val) : val;
          
          const newCombat = p.new.combat_state ? parseJSON(p.new.combat_state) : null;
          const newMap = p.new.map_state ? parseJSON(p.new.map_state) : null;
          const newInv = p.new.shared_inventory ? parseJSON(p.new.shared_inventory) : null;

          const isCombatValid = newCombat && Array.isArray(newCombat.combatants);
          const isMapValid = newMap && Array.isArray(newMap.tokens);
          const isInvValid = newInv && Array.isArray(newInv);

          return {
            ...prev,
            ...p.new,
            combat_state: isCombatValid ? newCombat : prev.combat_state,
            map_state: isMapValid ? newMap : prev.map_state,
            shared_inventory: isInvValid ? newInv : prev.shared_inventory
          };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_logs', filter: `campaign_id=eq.${campaign_id}` }, (payload) => setCampaignLogs(prev => [payload.new, ...prev].slice(0, 30)))
      .subscribe();

    return () => { supabase.removeChannel(campChannel); };
  }, [campaign_id]);

  useEffect(() => {
    if (!id || xp === undefined || level === undefined) return;
    let expectedLevel = 1;
    for (let i = XP_THRESHOLDS.length - 1; i >= 0; i--) {
      if (xp >= XP_THRESHOLDS[i]) { expectedLevel = i + 1; break; }
    }
    if (expectedLevel > level && !pendingLevelUp) setPendingLevelUp({ nextLevel: expectedLevel, class: characterClass, stats: safeStats });
  }, [xp, level, id, pendingLevelUp, characterClass, safeStats]);

  useEffect(() => {
    if (!id) return; 

    const characterChannel = supabase.channel(`character-updates-${id}`)
      .on(
        'postgres_changes', 
        { 
          event: 'UPDATE', 
          schema: 'public', 
          table: 'characters', 
          filter: `id=eq.${id}` 
        }, 
        (payload) => {
          loadCharacter(payload.new);
        }
      )
      .subscribe();

    return () => { 
      supabase.removeChannel(characterChannel); 
    };
  }, [id, loadCharacter]);

  const activeCombatant = campaign?.combat_state?.combatants?.[campaign?.combat_state?.turn_index];
  const isMyTurn = campaign?.in_combat && activeCombatant?.id === id;

  const handleConfirmLevelUp = async (hpIncrease: number) => {
    if (!pendingLevelUp || !id) return;
    const newLevel = pendingLevelUp.nextLevel;
    
    await applyLevelUp(newLevel, hpIncrease);
    
    if (campaign_id) {
      await supabase.from('campaign_logs').insert({ 
        campaign_id, 
        message: `🎊 ${name} passe au Niveau ${newLevel} ! (+${hpIncrease} PV MAX)` 
      });
    }
    setPendingLevelUp(null);
  };

  const triggerLevelUpModal = () => {
    setPendingLevelUp({ nextLevel: level + 1, class: characterClass, stats: safeStats });
  };

  // ── LA NOUVELLE RECHERCHE DANS LE COMPENDIUM ─────────────────────────────
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);

    let typesToSearch = activeTab === 'compendium' ? ['Equipment', 'Magic-Items'] : ['Spells'];
    
    let query = supabase.from('srd_compendium').select('*').in('type', typesToSearch).ilike('name', `%${searchTerm}%`);
    
    // Pour le niveau du sort, on utilise le filtre JSON natif de Supabase
    if (activeTab === 'grimoire' && spellLevelFilter !== "all") {
      query = query.filter("data->>level", "eq", spellLevelFilter);
    }
    
    const { data } = await query.limit(30);
    let finalData = data || [];

    // Filtrage Javascript post-requête pour la classe des sorts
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
    await supabase.from('campaign_logs').insert({ campaign_id: campaign_id, message: `🗣️ ${name} : ${playerMessage}` });
    setPlayerMessage("");
    setIsActionPending(false);
  };

  const handleEndTurn = async () => {
    if (!campaign?.combat_state || !campaign_id) return;
    setIsActionPending(true);
    const combatants = campaign.combat_state.combatants;
    const nextIndex = (campaign.combat_state.turn_index + 1) % combatants.length;
    
    let currentRound = campaign.combat_state.round || 1;
    if (nextIndex === 0) currentRound++;

    const newState = { ...campaign.combat_state, turn_index: nextIndex, round: currentRound };
    const nextActor = newState.combatants[nextIndex];
    setCampaign({ ...campaign, combat_state: newState });
    
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", campaign_id);
    
    if (nextIndex === 0) {
      await supabase.from("campaign_logs").insert({ campaign_id, message: `🔔 -- DÉBUT DU ROUND ${currentRound} -- C'est à ${nextActor.name}.` });
    } else {
      await supabase.from("campaign_logs").insert({ campaign_id, message: `🔔 Fin du tour de ${name}. C'est à ${nextActor.name} !` });
    }
    setIsActionPending(false);
  };

  const handleTakeFromStash = async (item: any, idx: number) => {
    if (!campaign_id) return;
    setIsActionPending(true);
    
    // Le trieur intelligent : est-ce un sort ou un objet ? (Nouvelle base de données)
    const isSpell = item.type === "Spells";
    
    const newStash = [...campaign.shared_inventory];
    newStash.splice(idx, 1);
    
    if (isSpell) {
      await addSpell(item);
    } else {
      await addItem(item); 
    }
    
    await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', campaign_id);
    
    const logMsg = isSpell 
      ? `📖 ${name} a recopié le sort [${item.name}] depuis le coffre vers son grimoire.` 
      : `📦 ${name} a pris l'objet [${item.name}] dans le coffre.`;
      
    await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
    
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const handleWeaponAttack = async (weapon: any) => {
    if (campaign?.in_combat && !isMyTurn) return alert("Attendez votre tour pour attaquer !");
    if (campaign?.in_combat && hasAttacked) return alert("Vous avez déjà fait une action d'attaque ce tour-ci !");
    if (!targetId) return alert("Veuillez cibler un ennemi dans la timeline !");
    
    const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === targetId);
    if (!target) return alert("Cible introuvable.");

    // Adapté pour la nouvelle structure JSON des armes
    const propertiesArray = weapon.data?.properties || weapon.properties || [];
    const propsString = JSON.stringify(propertiesArray).toLowerCase();
    
    const isFinesse = propsString.includes("finesse");
    const isRanged = propsString.includes("range") || weapon.data?.weapon_range === "Ranged" || weapon.weapon_range === "Ranged";

    let statToUse = stats.str;
    let statName = "str"; 
    if (isRanged && !isFinesse) { statToUse = stats.dex; statName = "dex"; }
    else if (isFinesse && stats.dex > stats.str) { statToUse = stats.dex; statName = "dex"; }

    const attackType = isRanged ? `attack.ranged.${statName}` : `attack.melee.${statName}`;
    const damageType = isRanged ? `ranged.${statName}` : `melee.${statName}`;
    
    const currentRound = campaign?.combat_state?.round || 1;
    const activeConds = filterActiveConditions(useCharacterStore.getState().conditions || [], currentRound);

    const engineCondition = checkAdvantage(activeConds, attackType);
    let finalRollCondition = rollCondition;
    if (rollCondition === 'normal' && engineCondition !== 'normal') finalRollCondition = engineCondition;

    const mod = calculateModifier(statToUse);
    const prof = calculateProficiencyBonus(level);
    const attackBonus = mod + prof;

    const { baseRoll } = rollD20Condition(finalRollCondition);
    setRollCondition('normal'); 

    const totalHit = baseRoll + attackBonus;
    const targetAC = target.ac || 10;
    let logMsg = `⚔️ ${name} attaque ${target.name} avec [${weapon.name}]. Jet: ${baseRoll}+${attackBonus}=${totalHit}. `;
    
    let updatedCombatants = [...campaign.combat_state.combatants];
    let monsterKilled = false;
    let gainedXp = 0;

    if (baseRoll === 20 || totalHit >= targetAC) {
      let diceCount = 1, face = 6;
      
      // Adapté pour la nouvelle structure JSON des dégâts
      const damageStr = weapon.data?.damage?.damage_dice || weapon.damage?.damage_dice || "";
      const dmgMatch = damageStr.match(/(\d+)d(\d+)/);
      if (dmgMatch) { diceCount = parseInt(dmgMatch[1]); face = parseInt(dmgMatch[2]); }
      if (baseRoll === 20) diceCount *= 2; 

      let damage = 0;
      for(let i=0; i < diceCount; i++) damage += Math.floor(Math.random() * face) + 1;
      
      damage = Math.max(0, damage + mod);

      const engineBonusDamage = getDamageBonus(activeConds, damageType);
      if (engineBonusDamage > 0) {
        damage += engineBonusDamage;
        logMsg += `(+${engineBonusDamage} bonus) `;
      }

      logMsg += baseRoll === 20 ? `🎯 CRITIQUE ! Dégâts : ${damage} 🩸.` : `🩸 Touché ! Dégâts : ${damage}.`;

      updatedCombatants = updatedCombatants.map((c: any) => {
        if (c.id === targetId) {
          if (c.is_monster) {
             const newHp = Math.max(0, c.hp - damage);
             if (newHp === 0) { monsterKilled = true; gainedXp = c.xp || 0; }
             return { ...c, hp: newHp };
          } else {
             return { ...c, hp: { ...c.hp, current: Math.max(0, (c.hp?.current || 0) - damage) } };
          }
        }
        return c;
      });

      if (!target.is_monster) {
         await supabase.from('characters').select('hp').eq('id', targetId).single().then(async ({data}) => {
           if (data) await supabase.from('characters').update({ hp: { ...data.hp, current: Math.max(0, data.hp.current - damage) } }).eq('id', targetId);
         });
      }
    } else {
      logMsg += `🛡️ Raté ! (CA: ${targetAC}).`;
    }

    if (monsterKilled) {
      updatedCombatants = updatedCombatants.filter((c: any) => !c.is_monster || c.hp > 0);
      logMsg += ` 💀 ${target.name} meurt ! ${name} gagne ${gainedXp} XP.`;
      const newXp = (xp || 0) + gainedXp;
      useCharacterStore.setState({ xp: newXp });
      await supabase.from('characters').update({ xp: newXp }).eq('id', id);
    }

    const aliveMonsters = updatedCombatants.filter((c: any) => c.is_monster);
    if (aliveMonsters.length === 0) {
      logMsg += ` 🏆 Victoire ! FIN DU COMBAT.`;
      await supabase.from('campaigns').update({ 
        combat_state: { ...campaign.combat_state, turn_index: 0, round: 1, combatants: updatedCombatants }, 
        in_combat: false 
      }).eq('id', campaign_id);
    } else {
      const nextIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
      let currentRound = campaign.combat_state.round || 1;
      if (nextIndex === 0) currentRound++;
      
      await supabase.from('campaigns').update({ 
        combat_state: { ...campaign.combat_state, turn_index: nextIndex, round: currentRound, combatants: updatedCombatants } 
      }).eq('id', campaign_id);
      
      logMsg += ` 🔔 C'est à ${updatedCombatants[nextIndex].name}.`;
    }
    
    setHasAttacked(true);
    addDiceLog(logMsg);
  };

  // ── AJOUTER DEPUIS LE COMPENDIUM SANS FETCH EXTERNE ─────────────────────
  const handleAddItemFromCompendium = async (item: any) => {
    setIsActionPending(true);
    try {
      const itemData = item.data || {};
      
      // Générateur de description intelligent pour la base de données
      let smartDesc = itemData.desc || itemData.description;
      if (!smartDesc || smartDesc.length === 0) {
         if (itemData.damage?.damage_dice) smartDesc = [`Arme : ${itemData.damage.damage_dice} dégâts`];
         else if (itemData.armor_class) smartDesc = [`Armure : CA ${itemData.armor_class.base}`];
         else smartDesc = ["Équipement standard."];
      }

      addItem({ 
        id: item.id, 
        name: item.name, 
        weight: itemData.weight || 0, 
        isEquipped: false, 
        description: smartDesc, 
        data: itemData 
      } as any);
      setActiveTab('fiche'); setSelectedDetail(null);
    } catch (err) {
      console.error(err);
    }
    setIsActionPending(false);
  };

  const handleAddSpellFromGrimoire = (spell: any) => {
    const spellData = spell.data || {};
    addSpell({ 
      id: spell.id, 
      name: spell.name, 
      level: spellData.level || 0, 
      description: spellData.desc || [], 
      range: spellData.range, 
      casting_time: spellData.casting_time, 
      data: spellData // On stocke la mécanique
    });
    setActiveTab('fiche'); setSelectedDetail(null);
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row h-screen overflow-hidden relative font-sans">
      
      <div className="md:hidden shrink-0 flex items-center justify-between p-4 bg-slate-900 border-b border-blue-900/30 gap-2">
        <a href="/dashboard" className="bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded text-sm font-bold shadow transition-colors">🏠</a>
        <h1 className="text-xl font-black text-white truncate flex-1 text-center">{name}</h1>
        <button onClick={() => setLogsOpen(!logsOpen)} className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded text-sm font-bold shadow-lg">{logsOpen ? "Cacher" : "📜 Journal"}</button>
      </div>

{pendingLevelUp && (
  <LevelUpModal 
    char={pendingLevelUp} 
    onConfirm={handleConfirmLevelUp} 
    onCancel={() => setPendingLevelUp(null)} 
  />
)}      {selectedDetail && <ItemDetailModal selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail} activeTab={activeTab} campaign_id={campaign_id} handleAddSpellFromGrimoire={handleAddSpellFromGrimoire} handleAddItemFromCompendium={handleAddItemFromCompendium} />}

      <section className="flex-1 p-4 md:p-8 flex flex-col gap-4 relative z-10 w-full h-full overflow-hidden">
        <header className="shrink-0 hidden md:flex justify-between items-center bg-slate-900/80 p-3 rounded-xl border border-slate-800 shadow-lg">
          <div className="flex items-center gap-4">
            <a href="/dashboard" className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-4 py-2 rounded-lg font-bold shadow text-sm transition-colors">🏠 Retour à l'Auberge</a>
            <h1 className="text-xl font-black text-white truncate px-2 border-l border-slate-700 pl-4">{name}</h1>
          </div>
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg font-bold shadow-lg text-sm">📜 Journal & Dés</button>
        </header>

        {campaign_id && campaign?.in_combat && campaign?.combat_state?.combatants && (
          <div className="shrink-0">
            <CombatTimeline campaign={campaign} id={id} targetId={targetId} setTargetId={setTargetId} isMyTurn={isMyTurn} handleEndTurn={handleEndTurn} />
          </div>
        )}

        <nav className="shrink-0 flex gap-2 md:gap-3 bg-slate-900 p-2 md:p-3 rounded-xl shadow border border-slate-800 overflow-x-auto no-scrollbar-mobile">
          <button onClick={() => setActiveTab('fiche')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'fiche' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}>📇 Fiche</button>
          <button onClick={() => setActiveTab('competences')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'competences' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>💪🏻 Compétences</button>
          <button onClick={() => setActiveTab('compendium')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'compendium' ? 'bg-amber-600 text-white' : 'text-slate-400'}`}>🛡️ Armurerie</button>
          <button onClick={() => setActiveTab('grimoire')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'grimoire' ? 'bg-purple-600 text-white' : 'text-slate-400'}`}>📖 Grimoire</button>
          {campaign_id && <button onClick={() => setActiveTab('stash')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'stash' ? 'bg-yellow-600 text-white' : 'text-slate-400'}`}>📦 Coffre</button>}
          {campaign_id && <button onClick={() => setActiveTab('map')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'map' ? 'bg-red-600 text-white' : 'text-slate-400'}`}>🗺️ Carte</button>}
        </nav>

        <div className="flex-1 overflow-y-auto pr-2 pb-4 custom-scrollbar">
          {activeTab === 'fiche' && <CharacterSheetTab campaign_id={campaign_id} campaign={campaign} id={id} targetId={targetId} setSelectedDetail={setSelectedDetail} isMyTurn={isMyTurn} hasAttacked={hasAttacked} setHasAttacked={setHasAttacked} rollCondition={rollCondition} setRollCondition={setRollCondition} totalWeight={totalWeight} handleWeaponAttack={handleWeaponAttack} />}
          {activeTab === 'competences' && <SkillsTab safeStats={safeStats} rollCondition={rollCondition} setRollCondition={setRollCondition} addDiceLog={addDiceLog} />}
          {activeTab === 'stash' && <StashTab campaign={campaign} setSelectedDetail={setSelectedDetail} handleTakeFromStash={handleTakeFromStash} />}
          {(activeTab === 'compendium' || activeTab === 'grimoire') && (
              <SearchTab 
                activeTab={activeTab} 
                characterClass={characterClass}
                handleSearch={handleSearch} 
                searchTerm={searchTerm} 
                setSearchTerm={setSearchTerm} 
                isSearching={isSearching} 
                spellLevelFilter={spellLevelFilter} 
                setSpellLevelFilter={setSpellLevelFilter} 
                searchResults={searchResults} 
                setSelectedDetail={setSelectedDetail} 
              />
            )}          
            {activeTab === 'map' && <MapTab campaign={campaign} playerId={id || ""} />}
        </div>
      </section>

      <div className={`fixed inset-y-0 right-0 z-50 h-full transition-transform w-full md:w-80 bg-slate-900 border-l border-slate-700 md:relative md:transform-none ${logsOpen ? 'translate-x-0 flex flex-col' : 'translate-x-full hidden'}`}>
        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar">
          <SidebarLogs campaign_id={campaign_id} campaignLogs={campaignLogs} diceLogs={useCharacterStore(s => s.diceLogs)} playerMessage={playerMessage} setPlayerMessage={setPlayerMessage} handleSendMessage={handleSendMessage} addDiceLog={addDiceLog} />
        </div>
        <button onClick={() => setLogsOpen(false)} className="md:hidden absolute top-4 left-4 text-white bg-slate-800 p-2 rounded">×</button>
      </div>

      {isActionPending && <div className="fixed inset-0 z-[100] bg-black/20 flex items-center justify-center"><div className="bg-slate-900 text-white font-bold p-4 rounded-xl border border-blue-500 animate-pulse">Action...</div></div>}
    </main>
  );
}