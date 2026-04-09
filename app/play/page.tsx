"use client";

import { useEffect, useState } from "react";
import { useCharacterStore } from "../../lib/characterStore";
import { calculateModifier, RollCondition, rollD20Condition } from "../../lib/dndMath";
import { supabase } from "../../lib/supabaseClient";

import { Tab, XP_THRESHOLDS } from "../components/play/constants";
import ItemDetailModal from "../components/play/ItemDetailModal";
import CombatTimeline from "../components/play/CombatTimeline";
import CharacterSheetTab from "../components/play/CharacterSheetTab";
import SkillsTab from "../components/play/SkillsTab";
import SearchTab from "../components/play/SearchTab";
import StashTab from "../components/play/StashTab";
import SidebarLogs from "../components/play/SidebarLogs";

export default function Play() {
  const { 
    id, campaign_id, name, level, hp, stats, inventory, xp, 
    class: characterClass,
    heal, addDiceLog, setLevel,
    addItem, removeItem, addSpell, loadCharacter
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
  const [spellLevelFilter, setSpellLevelFilter] = useState("all");
  
  const [targetId, setTargetId] = useState<string | null>(null);
  const [hasAttacked, setHasAttacked] = useState(false);
  const [isActionPending, setIsActionPending] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  useEffect(() => {
    setHasAttacked(false);
  }, [campaign?.combat_state?.turn_index]);

  useEffect(() => {
    if (!id) return;
    const charChannel = supabase.channel(`char-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'characters', filter: `id=eq.${id}` },
        (payload) => {
          loadCharacter({
            hp: payload.new.hp, currency: payload.new.currency || { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
            xp: payload.new.xp, inventory: payload.new.inventory || [], spells: payload.new.spells || [],
          });
        }
      ).subscribe();
    return () => { supabase.removeChannel(charChannel); };
  }, [id, loadCharacter]);

  useEffect(() => {
    if (!campaign_id) return;
    supabase.from('campaigns').select('*').eq('id', campaign_id).single().then(({data}) => setCampaign(data));
    supabase.from('campaign_logs').select('*').eq('campaign_id', campaign_id).order('created_at', { ascending: false }).limit(30)
      .then(({data}) => setCampaignLogs(data || []));

    const campChannel = supabase.channel(`camp-${campaign_id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaign_id}` },
        (payload) => setCampaign(payload.new)
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_logs', filter: `campaign_id=eq.${campaign_id}` },
        (payload) => setCampaignLogs(prev => [payload.new, ...prev].slice(0, 30))
      ).subscribe();
    return () => { supabase.removeChannel(campChannel); };
  }, [campaign_id]);

  useEffect(() => {
    if (!id || xp === undefined || level === undefined) return;
    
    let expectedLevel = 1;
    for (let i = XP_THRESHOLDS.length - 1; i >= 0; i--) {
      if (xp >= XP_THRESHOLDS[i]) {
        expectedLevel = i + 1;
        break;
      }
    }

    if (expectedLevel > level) {
      alert(`🎉 FÉLICITATIONS ! Vous avez atteint le Niveau ${expectedLevel} !`);
      setLevel(expectedLevel);
      supabase.from('characters').update({ level: expectedLevel }).eq('id', id).then();
      
      if (campaign_id) {
        supabase.from('campaign_logs').insert({ 
          campaign_id, 
          message: `🎊 INCROYABLE ! ${name} vient de passer au Niveau ${expectedLevel} !` 
        }).then();
      }
    }
  }, [xp, level, id, campaign_id, name, setLevel]);

  const totalWeight = inventory.reduce((sum: any, item: any) => sum + (item.weight || 0), 0);
  const proficiencyBonus = typeof level === 'number' ? Math.ceil(level / 4) + 1 : 2;
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  const activeCombatant = campaign?.combat_state?.combatants?.[campaign?.combat_state?.turn_index];
  const isMyTurn = campaign?.in_combat && activeCombatant?.id === id;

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

  const handleAddItemFromCompendium = async (item: any) => {
    try {
      const res = await fetch(`https://www.dnd5eapi.co/api/equipment/${item.index}`);
      const details = await res.json();
      addItem({ 
        id: item.id, name: item.name, weight: item.weight || 0, isEquipped: false,
        equipmentCategory: details.equipment_category?.index, armorCategory: details.armor_category,
        armorClass: details.armor_class, description: details.desc || item.description, damage: details.damage
      });
      addDiceLog(`🎒 ${item.name} ajouté.`);
      setActiveTab('fiche'); setSearchResults([]); setSearchTerm(""); setSelectedDetail(null);
    } catch (err) {}
  };

  const handleAddSpellFromGrimoire = (spell: any) => {
    addSpell({ id: spell.id, name: spell.name, level: spell.level, description: spell.description, range: spell.range, casting_time: spell.casting_time, damage: spell.damage });
    addDiceLog(`✨ Sort appris : ${spell.name}`);
    setActiveTab('fiche'); setSearchResults([]); setSearchTerm(""); setSelectedDetail(null);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerMessage.trim() || !campaign_id) return;
    await supabase.from('campaign_logs').insert({ campaign_id: campaign_id, message: `🗣️ ${name} : ${playerMessage}` });
    setPlayerMessage("");
  };

  const handleEndTurn = async () => {
    if (!campaign?.combat_state || !campaign_id || isActionPending) return;
    setIsActionPending(true);
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    const nextActor = newState.combatants[nextIndex];

    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", campaign_id);
    await supabase.from("campaign_logs").insert({ campaign_id, message: `🔔 Fin du tour de ${name}. C'est au tour de ${nextActor.name} !` });
    setIsActionPending(false);
  };

  const handleWeaponAttack = async (weapon: any) => {
    if (hp?.current <= 0) return alert("💀 Vous êtes inconscient et ne pouvez pas agir !");
    if (!isMyTurn) return alert("Ce n'est pas votre tour !");
    if (hasAttacked) return alert("Vous avez déjà attaqué ce tour ! Appuyez sur FIN DE TOUR.");
    if (!targetId) return alert("Veuillez cibler un ennemi dans la file d'initiative en haut !");
    if (isActionPending) return;

    setIsActionPending(true);
    const target = campaign.combat_state.combatants.find((c: any) => c.id === targetId);
    if (!target) { setIsActionPending(false); return alert("Cible introuvable."); }

    const isFinesseOrRanged = weapon.name.toLowerCase().match(/arc|arbalète|dague|rapière|finesse/);
    const statToUse = isFinesseOrRanged ? Math.max(safeStats.str, safeStats.dex) : safeStats.str;
    const mod = calculateModifier(statToUse);

    const { baseRoll, logDetail } = rollD20Condition(rollCondition);
    setRollCondition('normal');
    const totalHit = baseRoll + mod + proficiencyBonus;

    let logMsg = `⚔️ ${name} attaque ${target.name} avec ${weapon.name} : Jet(${logDetail}) + ${mod} + ${proficiencyBonus} = ${totalHit}. `;
    let damage = 0;

    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const nextActor = campaign.combat_state.combatants[nextIndex];
    const newCombatants = [...campaign.combat_state.combatants];

    if (baseRoll === 20 || totalHit >= target.ac) {
      const dmgString = weapon.damage?.damage_dice || "1d4";
      const [count, face] = dmgString.split('d').map(Number);
      
      let dmgRoll = 0;
      const diceCount = baseRoll === 20 ? count * 2 : count;
      for(let i=0; i<diceCount; i++) dmgRoll += Math.floor(Math.random() * face) + 1;
      
      damage = Math.max(1, dmgRoll + mod);
      logMsg += baseRoll === 20 ? `🎯 CRITIQUE ! Dégâts: ${damage} 🩸` : `🩸 Touché ! Dégâts: ${damage}.`;

      if (target.is_monster) {
        const targetIndex = newCombatants.findIndex((c: any) => c.id === targetId);
        newCombatants[targetIndex] = { ...target, hp: Math.max(0, target.hp - damage) };
      }
    } else {
      logMsg += `🛡️ Raté ! (CA de la cible: ${target.ac})`;
    }

    logMsg += ` 🔔 Fin du tour, c'est à ${nextActor.name}.`;

    const newState = { turn_index: nextIndex, combatants: newCombatants };
    await supabase.from('campaigns').update({ combat_state: newState }).eq('id', campaign_id);
    await supabase.from('campaign_logs').insert({ campaign_id: campaign_id, message: logMsg });
    
    setHasAttacked(true);
    setIsActionPending(false);
  };

  const handleUseItem = async (item: any) => {
    if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
    if (campaign?.in_combat && !isMyTurn) return alert("Ce n'est pas votre tour !");
    if (campaign?.in_combat && hasAttacked) return alert("Vous avez déjà agi ce tour !");
    if (isActionPending) return;

    setIsActionPending(true);
    const healingDice = item.properties?.healing_dice || "1d4+1";
    const [countStr, rest] = healingDice.split('d');
    const [faceStr, bonusStr] = rest.split('+');
    const count = parseInt(countStr) || 1;
    const face = parseInt(faceStr) || 4;
    const bonus = parseInt(bonusStr) || 0;

    let healAmount = bonus;
    for (let i = 0; i < count; i++) healAmount += Math.floor(Math.random() * face) + 1;

    const newHp = Math.min(hp?.max || 10, (hp?.current || 0) + healAmount);
    
    heal(healAmount);
    removeItem(item.id);
    const newInventory = inventory.filter((i: any) => i.id !== item.id);

    if (id) {
      await supabase.from('characters').update({ hp: { max: hp?.max || 10, current: newHp }, inventory: newInventory }).eq('id', id);
    }

    let logMsg = `🧪 ${name} utilise [${item.name}] et récupère ${healAmount} PV !`;

    if (campaign?.in_combat && campaign.combat_state) {
      const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
      const nextActor = campaign.combat_state.combatants[nextIndex];
      const newCombatants = campaign.combat_state.combatants.map((c: any) => c.id === id ? { ...c, hp: newHp } : c);
      
      await supabase.from('campaigns').update({ combat_state: { turn_index: nextIndex, combatants: newCombatants } }).eq('id', campaign_id);
      logMsg += ` 🔔 Fin du tour, c'est à ${nextActor.name}.`;
      setHasAttacked(true);
    }

    if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
    else addDiceLog(logMsg);
    
    setIsActionPending(false);
  };

  return (
    <main className="min-h-screen bg-slate-900 text-slate-200 p-4 md:p-8 flex flex-col md:flex-row gap-8 relative overflow-x-hidden w-full max-w-[100vw]">
      
      {/* BOUTONS FLOTTANTS MOBILE */}
      <button 
        onClick={() => setLogsOpen(true)} 
        className="md:hidden fixed bottom-6 right-6 z-40 bg-blue-600 text-white p-4 rounded-full shadow-[0_0_20px_rgba(37,99,235,0.6)]"
      >
        💬
      </button>

      {/* OVERLAY MOBILE POUR LOGS */}
      {logsOpen && (
        <div className="md:hidden fixed inset-0 bg-black/60 z-40" onClick={() => setLogsOpen(false)} />
      )}
      
      <ItemDetailModal 
        selectedDetail={selectedDetail} 
        setSelectedDetail={setSelectedDetail} 
        activeTab={activeTab} 
        campaign_id={campaign_id} 
        handleAddSpellFromGrimoire={handleAddSpellFromGrimoire} 
        handleAddItemFromCompendium={handleAddItemFromCompendium} 
      />

      <div className="flex-1 max-w-4xl flex flex-col gap-4">
        
        <CombatTimeline 
          campaign_id={campaign_id} 
          campaign={campaign} 
          id={id} 
          targetId={targetId} 
          setTargetId={setTargetId} 
          isMyTurn={isMyTurn} 
          handleEndTurn={handleEndTurn} 
        />

        <nav className="flex gap-2 bg-slate-800 p-2 rounded-xl shadow border border-slate-700 overflow-x-auto custom-scrollbar">
          <button onClick={() => {setActiveTab('fiche'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'fiche' ? 'bg-blue-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>📇 Fiche</button>
          <button onClick={() => {setActiveTab('competences'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'competences' ? 'bg-emerald-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>💪🏻 Compétences</button>
          <button onClick={() => {setActiveTab('compendium'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'compendium' ? 'bg-amber-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>🛡️ Armurerie</button>
          <button onClick={() => {setActiveTab('grimoire'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'grimoire' ? 'bg-purple-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>📖 Grimoire</button>
          {campaign_id && <button onClick={() => {setActiveTab('stash'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'stash' ? 'bg-yellow-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>📦 Coffre</button>}
        </nav>

        {activeTab === 'fiche' && (
          <CharacterSheetTab 
            campaign_id={campaign_id}
            campaign={campaign}
            id={id}
            setSelectedDetail={setSelectedDetail}
            targetId={targetId}
            isMyTurn={isMyTurn}
            hasAttacked={hasAttacked}
            setHasAttacked={setHasAttacked}
            rollCondition={rollCondition}
            setRollCondition={setRollCondition}
            totalWeight={totalWeight}
            handleUseItem={handleUseItem}
            handleWeaponAttack={handleWeaponAttack}
          />
        )}

        {activeTab === 'competences' && (
          <SkillsTab safeStats={safeStats} rollCondition={rollCondition} setRollCondition={setRollCondition} addDiceLog={addDiceLog} />
        )}

        {activeTab === 'stash' && (
          <StashTab campaign={campaign} setSelectedDetail={setSelectedDetail} />
        )}

        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          <SearchTab 
            activeTab={activeTab} characterClass={characterClass} handleSearch={handleSearch} 
            searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching} 
            spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter} 
            searchResults={searchResults} setSelectedDetail={setSelectedDetail} 
          />
        )}
      </div>

      <div className={`fixed inset-y-0 right-0 z-50 transform transition-transform duration-300 md:relative md:transform-none md:flex ${logsOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}>
        <SidebarLogs 
          campaign_id={campaign_id} campaignLogs={campaignLogs} diceLogs={useCharacterStore(s => s.diceLogs)}
          playerMessage={playerMessage} setPlayerMessage={setPlayerMessage} 
          handleSendMessage={handleSendMessage} addDiceLog={addDiceLog} 
        />
        <button onClick={() => setLogsOpen(false)} className="md:hidden absolute top-4 left-4 text-white text-xl ml-[-40px] bg-slate-800 p-2 rounded-l-lg border-y border-l border-purple-900/50">
          ×
        </button>
      </div>

      {isActionPending && (
        <div className="fixed inset-0 z-[100] bg-black/20 flex items-center justify-center pointer-events-none">
          <div className="bg-slate-900/90 text-white font-bold p-4 rounded-xl border border-slate-700 animate-pulse">
            Action en cours...
          </div>
        </div>
      )}
    </main>
  );
}