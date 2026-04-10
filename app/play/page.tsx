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

export default function Play() {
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
    if (!id) return;
    const charChannel = supabase.channel(`char-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'characters', filter: `id=eq.${id}` }, (payload) => {
          loadCharacter({ hp: payload.new.hp, currency: payload.new.currency || { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 }, xp: payload.new.xp, inventory: payload.new.inventory || [], spells: payload.new.spells || [], hitDice: payload.new.hit_dice, spellSlots: payload.new.spell_slots });
      }).subscribe();
    return () => { supabase.removeChannel(charChannel); };
  }, [id, loadCharacter]);

  useEffect(() => {
    if (!campaign_id) return;
    supabase.from('campaigns').select('*').eq('id', campaign_id).single().then(({data}) => setCampaign(data));
    supabase.from('campaign_logs').select('*').eq('campaign_id', campaign_id).order('created_at', { ascending: false }).limit(30).then(({data}) => setCampaignLogs(data || []));

    const campChannel = supabase.channel(`camp-${campaign_id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaign_id}` }, (payload) => setCampaign(payload.new))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_logs', filter: `campaign_id=eq.${campaign_id}` }, (payload) => setCampaignLogs(prev => [payload.new, ...prev].slice(0, 30))).subscribe();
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

  const activeCombatant = campaign?.combat_state?.combatants?.[campaign?.combat_state?.turn_index];
  const isMyTurn = campaign?.in_combat && activeCombatant?.id === id;

  const handleConfirmLevelUp = async (hpIncrease: number) => {
    if (!pendingLevelUp || !id) return;
    const newLevel = pendingLevelUp.nextLevel;
    applyLevelUp(newLevel, hpIncrease);
    const newMaxSlots = calculateMaxSpellSlots(characterClass, newLevel);
    const dbSlots: any = {};
    Object.entries(newMaxSlots).forEach(([lvl, max]) => { dbSlots[Number(lvl)] = { max, current: max }; });
    await supabase.from('characters').update({ level: newLevel, hp: { current: hp.current + hpIncrease, max: hp.max + hpIncrease }, spell_slots: dbSlots }).eq('id', id);
    if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: `🎊 ${name} passe au Niveau ${newLevel} ! (+${hpIncrease} PV)` });
    setPendingLevelUp(null);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    let query = supabase.from(activeTab === 'compendium' ? 'items' : 'spells').select('*').ilike('name', `%${searchTerm}%`);
    if (activeTab === 'grimoire') {
      if (characterClass) query = query.contains('classes', JSON.stringify([characterClass]));
      if (spellLevelFilter !== "all") query = query.eq('level', parseInt(spellLevelFilter));
    }
    const { data } = await query.limit(30);
    if (data) setSearchResults(data);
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
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    const nextActor = newState.combatants[nextIndex];
    setCampaign({ ...campaign, combat_state: newState });
    const { error } = await supabase.from("campaigns").update({ combat_state: newState }).eq("id", campaign_id);
    if (error) alert("🚨 Erreur BDD : " + error.message);
    await supabase.from("campaign_logs").insert({ campaign_id, message: `🔔 Fin du tour de ${name}. C'est à ${nextActor.name} !` });
    setIsActionPending(false);
  };

  const handleTakeFromStash = async (item: any, idx: number) => {
    if (!campaign_id) return;
    setIsActionPending(true);
    const newStash = [...campaign.shared_inventory];
    newStash.splice(idx, 1);
    await addItem(item); 
    await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', campaign_id);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `📦 ${name} s'est équipé de [${item.name}] depuis le coffre.` });
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const handleWeaponAttack = async (weapon: any) => {
    // 🔴 SÉCURITÉ ANTI-TRICHE
    if (campaign?.in_combat && !isMyTurn) return alert("Attendez votre tour pour attaquer !");
    if (!targetId) return alert("Veuillez cibler un ennemi dans la timeline !");
    
    const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === targetId);
    if (!target) return alert("Cible introuvable.");

    const propsString = JSON.stringify(weapon.properties || []).toLowerCase();
    const isFinesse = propsString.includes("finesse");
    const isRanged = propsString.includes("range") || weapon.weapon_range === "Ranged";

    let statToUse = stats.str;
    if (isRanged && !isFinesse) statToUse = stats.dex;
    else if (isFinesse && stats.dex > stats.str) statToUse = stats.dex;

    const mod = calculateModifier(statToUse);
    const prof = calculateProficiencyBonus(level);
    const attackBonus = mod + prof;

    const { baseRoll } = rollD20Condition(rollCondition);
    setRollCondition('normal'); 

    const totalHit = baseRoll + attackBonus;
    const targetAC = target.ac || 10;
    let logMsg = `⚔️ ${name} attaque ${target.name} avec [${weapon.name}]. Jet: ${baseRoll}+${attackBonus}=${totalHit}. `;
    let updatedCombatants = [...campaign.combat_state.combatants];
    let monsterKilled = false;
    let gainedXp = 0;

    if (baseRoll === 20 || totalHit >= targetAC) {
      let diceCount = 1, face = 6;
      const dmgMatch = weapon.damage?.damage_dice?.match(/(\d+)d(\d+)/);
      if (dmgMatch) { diceCount = parseInt(dmgMatch[1]); face = parseInt(dmgMatch[2]); }
      if (baseRoll === 20) diceCount *= 2; 

      let damage = 0;
      for(let i=0; i < diceCount; i++) damage += Math.floor(Math.random() * face) + 1;
      damage = Math.max(0, damage + mod);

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

    // 🔴 MISE A JOUR XP ATOMIQUE
    if (monsterKilled) {
      updatedCombatants = updatedCombatants.filter((c: any) => !c.is_monster || c.hp > 0);
      logMsg += ` 💀 ${target.name} meurt ! ${name} gagne ${gainedXp} XP.`;
      
      const newXp = (xp || 0) + gainedXp;
      useCharacterStore.setState({ xp: newXp }); // MaJ locale instantanée
      await supabase.from('characters').update({ xp: newXp }).eq('id', id); // MaJ Base de données
    }

    const aliveMonsters = updatedCombatants.filter((c: any) => c.is_monster);
    if (aliveMonsters.length === 0) {
      logMsg += ` 🏆 Victoire ! FIN DU COMBAT.`;
      await supabase.from('campaigns').update({ combat_state: { ...campaign.combat_state, turn_index: 0, combatants: updatedCombatants }, in_combat: false }).eq('id', campaign_id);
    } else {
      const nextIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
      await supabase.from('campaigns').update({ combat_state: { ...campaign.combat_state, turn_index: nextIndex, combatants: updatedCombatants } }).eq('id', campaign_id);
      logMsg += ` 🔔 C'est à ${updatedCombatants[nextIndex].name}.`;
    }
    
    setHasAttacked(true);
    addDiceLog(logMsg);
  };

  const handleUseItem = async (item: any) => {
    // 🔴 SÉCURITÉS
    if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
    if (campaign?.in_combat && !isMyTurn) return alert("Ce n'est pas votre tour !");
    if (campaign?.in_combat && hasAttacked) return alert("Déjà agi !");

    let formula = "2d4+2"; 
    const descLower = item.description?.join(" ").toLowerCase() || "";

    if (item.properties?.healing_dice) formula = item.properties.healing_dice;
    else if (descLower.match(/(\d+)\s*d\s*(\d+)(\s*[\+\-]\s*\d+)?/)) formula = descLower.match(/(\d+)\s*d\s*(\d+)(\s*[\+\-]\s*\d+)?/)[0].replace(/\s+/g, '');

    const [countStr, rest] = formula.split('d');
    const count = parseInt(countStr) || 0;
    let face = 4, bonus = 0;
    if (rest) {
      if (rest.includes('+')) { const parts = rest.split('+'); face = parseInt(parts[0]); bonus = parseInt(parts[1]); } 
      else if (rest.includes('-')) { const parts = rest.split('-'); face = parseInt(parts[0]); bonus = -parseInt(parts[1]); } 
      else { face = parseInt(rest); }
    }

    let healAmount = bonus;
    for (let i = 0; i < count; i++) healAmount += Math.floor(Math.random() * face) + 1; 

    // 🔴 MISE A JOUR ATOMIQUE INVENTAIRE ET HP (Pour éviter la désync)
    const newHpValue = Math.min(hp?.max || 10, (hp?.current || 0) + healAmount);
    const newInventory = inventory.filter((i:any) => i.id !== item.id);

    // MaJ locale immédiate (stoppe les clignotements)
    useCharacterStore.setState({ 
      hp: { max: hp?.max || 10, current: newHpValue }, 
      inventory: newInventory 
    });

    // MaJ base de données unique
    if (id) {
      await supabase.from('characters').update({ 
        hp: { max: hp?.max || 10, current: newHpValue }, 
        inventory: newInventory 
      }).eq('id', id);
    }

    let logMsg = `🧪 ${name} boit [${item.name}] (+${healAmount} PV).`;
    if (campaign?.in_combat && campaign.combat_state) {
      const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
      const newCombatants = campaign.combat_state.combatants.map((c: any) => c.id === id ? { ...c, hp: newHpValue } : c);
      await supabase.from('campaigns').update({ combat_state: { turn_index: nextIndex, combatants: newCombatants } }).eq('id', campaign_id);
      
      const nextActor = campaign.combat_state.combatants[nextIndex];
      logMsg += ` 🔔 Fin du tour, c'est à ${nextActor.name}.`;
      setHasAttacked(true);
    }
    
    if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
    else addDiceLog(logMsg);
  };

  const handleAddItemFromCompendium = async (item: any) => {
    setIsActionPending(true);
    try {
      const res = await fetch(`https://www.dnd5eapi.co/api/equipment/${item.index}`);
      const d = await res.json();
      addItem({ id: item.id, name: item.name, weight: item.weight || 0, isEquipped: false, description: d.desc || item.description, damage: d.damage, properties: item.properties } as any);
      setActiveTab('fiche'); setSelectedDetail(null);
    } catch (err) {}
    setIsActionPending(false);
  };

  const handleAddSpellFromGrimoire = (spell: any) => {
    addSpell({ id: spell.id, name: spell.name, level: spell.level, description: spell.description, range: spell.range, casting_time: spell.casting_time, damage: spell.damage });
    setActiveTab('fiche'); setSelectedDetail(null);
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row h-screen overflow-hidden relative font-sans">
      <div className="md:hidden shrink-0 flex items-center justify-between p-4 bg-slate-900 border-b border-blue-900/30">
        <h1 className="text-xl font-black text-white truncate">{name}</h1>
        <button onClick={() => setLogsOpen(!logsOpen)} className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded text-sm font-bold shadow-lg">{logsOpen ? "Cacher" : "📜 Journal"}</button>
      </div>

      {pendingLevelUp && <LevelUpModal char={pendingLevelUp} onConfirm={handleConfirmLevelUp} />}
      {selectedDetail && <ItemDetailModal selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail} activeTab={activeTab} campaign_id={campaign_id} handleAddSpellFromGrimoire={handleAddSpellFromGrimoire} handleAddItemFromCompendium={handleAddItemFromCompendium} />}

      <section className="flex-1 p-4 md:p-8 flex flex-col gap-4 relative z-10 w-full h-full overflow-hidden">
        <header className="shrink-0 hidden md:flex justify-between items-center bg-slate-900/80 p-3 rounded-xl border border-slate-800 shadow-lg">
          <h1 className="text-xl font-black text-white truncate px-2">{name}</h1>
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg font-bold shadow-lg text-sm">📜 Journal & Dés</button>
        </header>

        {campaign_id && campaign?.in_combat && campaign?.combat_state?.combatants && (
          <div className="shrink-0">
            <CombatTimeline campaign={campaign} id={id} targetId={targetId} setTargetId={setTargetId} isMyTurn={isMyTurn} handleEndTurn={handleEndTurn} />
          </div>
        )}

        <nav className="shrink-0 flex gap-2 md:gap-3 bg-slate-900 p-2 md:p-3 rounded-xl shadow border border-slate-800 overflow-x-auto no-scrollbar-mobile">
          <button onClick={() => setActiveTab('fiche')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'fiche' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}>Fiche</button>
          <button onClick={() => setActiveTab('competences')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'competences' ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}>Compétences</button>
          <button onClick={() => setActiveTab('compendium')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'compendium' ? 'bg-amber-600 text-white' : 'text-slate-400'}`}>Armurerie</button>
          <button onClick={() => setActiveTab('grimoire')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'grimoire' ? 'bg-purple-600 text-white' : 'text-slate-400'}`}>Grimoire</button>
          {campaign_id && <button onClick={() => setActiveTab('stash')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'stash' ? 'bg-yellow-600 text-white' : 'text-slate-400'}`}>📦 Coffre</button>}
          {campaign_id && <button onClick={() => setActiveTab('map')} className={`px-4 py-2 rounded-lg font-bold text-sm ${activeTab === 'map' ? 'bg-red-600 text-white' : 'text-slate-400'}`}>🗺️ Carte</button>}
        </nav>

        <div className="flex-1 overflow-y-auto pr-2 pb-4 custom-scrollbar">
          {activeTab === 'fiche' && <CharacterSheetTab campaign_id={campaign_id} campaign={campaign} id={id} targetId={targetId} setSelectedDetail={setSelectedDetail} isMyTurn={isMyTurn} hasAttacked={hasAttacked} setHasAttacked={setHasAttacked} rollCondition={rollCondition} setRollCondition={setRollCondition} totalWeight={totalWeight} handleUseItem={handleUseItem} handleWeaponAttack={handleWeaponAttack} />}
          {activeTab === 'competences' && <SkillsTab safeStats={safeStats} rollCondition={rollCondition} setRollCondition={setRollCondition} addDiceLog={addDiceLog} />}
          {activeTab === 'stash' && <StashTab campaign={campaign} setSelectedDetail={setSelectedDetail} handleTakeFromStash={handleTakeFromStash} />}
          {(activeTab === 'compendium' || activeTab === 'grimoire') && <SearchTab activeTab={activeTab} handleSearch={handleSearch} searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching} spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter} searchResults={searchResults} setSelectedDetail={setSelectedDetail} />}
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