"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

import DMTimeline from "../../components/dm/DMTimeline";
import DMSidebarNav from "../../components/dm/DMSidebarNav";
import DMSidebarLogs from "../../components/dm/DMSidebarLogs";
import DMItemDetailModal from "../../components/dm/DMItemDetailModal";
import TabCampaign from "../../components/dm/TabCampaign";
import TabBestiary from "../../components/dm/TabBestiary";
import TabStash from "../../components/dm/TabStash";
import TabGrimoireCompendium from "../../components/dm/TabGrimoireCompendium";
import TabPlayer from "../../components/dm/TabPlayer";
import MapTab from "../../components/dm/MapTab";

type DMTab = "campaign" | "compendium" | "grimoire" | "stash" | "monsters" | string;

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

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [targetPlayerId, setTargetPlayerId] = useState<string>("stash");
  const [dmTargetId, setDmTargetId] = useState<string | null>(null);
  const [spellLevelFilter, setSpellLevelFilter] = useState("all");
  const [spellClassFilter, setSpellClassFilter] = useState("all");
  const [transactionMode, setTransactionMode] = useState<'give' | 'sell'>('give');
  const [customPrice, setCustomPrice] = useState<number>(0);
  const [isActionPending, setIsActionPending] = useState(false);
  const [selectedMonster, setSelectedMonster] = useState<any>(null);

  useEffect(() => {
    if (window.innerWidth > 768) {
      setIsNavOpen(true);
      setLogsOpen(true);
    }
  }, []);

  useEffect(() => {
    const fetchCamp = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");

      const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).single();
      
      if (c && c.user_id !== user.id) {
        alert("🛑 Accès refusé : Vous n'êtes pas le Maître du Donjon de cette table !");
        router.push("/dashboard");
        return;
      }

      if (c) setCampaign(c);
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      if (chars) setCharacters(chars);
      const { data: lgs } = await supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(30);
      if (lgs) setLogs(lgs);
      setLoading(false);
    };

    fetchCamp();

    const campChannel = supabase.channel(`camp-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, (payload: any) => {
        if (payload.new) setCampaign(payload.new);
      }).subscribe();

    const charChannel = supabase.channel(`chars-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, async () => {
        const { data } = await supabase.from("characters").select("*").eq("campaign_id", id);
        if (data) setCharacters(data);
      }).subscribe();

    const logChannel = supabase.channel(`logs-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "campaign_logs", filter: `campaign_id=eq.${id}` }, (payload: any) => {
        setLogs(prev => [payload.new, ...prev].slice(0, 30));
      }).subscribe();

    return () => {
      supabase.removeChannel(campChannel);
      supabase.removeChannel(charChannel);
      supabase.removeChannel(logChannel);
    };
  }, [id, router]);

  const toggleCombat = async () => {
    setIsActionPending(true);
    const inCombat = !campaign?.in_combat;
    let combatState = campaign?.combat_state || { combatants: [], turn_index: 0 };
    
    if (inCombat) {
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => {
        const dexMod = Math.floor(((c.stats?.dex || 10) - 10) / 2);
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { id: c.id, name: c.name, initiative: init, is_monster: false, hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10 };
      });
      const allCombatants = [...playerCombatants, ...combatState.combatants.filter((c: any) => c.is_monster)].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0 };
    } else {
      const survivingMonsters = combatState.combatants.filter((c: any) => c.is_monster && c.hp > 0);
      combatState = { combatants: survivingMonsters, turn_index: 0 };
    }

    await supabase.from("campaigns").update({ in_combat: inCombat, combat_state: combatState }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a ${inCombat ? 'LANCÉ LE COMBAT ⚔️' : 'TERMINÉ LE COMBAT 🕊️'}` });
    setIsActionPending(false);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    
    let query = supabase.from(activeTab === "compendium" ? "items" : (activeTab === "grimoire" ? "spells" : "monsters"))
      .select("*").ilike("name", `%${searchTerm}%`);
    
    if (activeTab === 'grimoire' && spellLevelFilter !== "all") query = query.eq('level', parseInt(spellLevelFilter));
    if (activeTab === 'grimoire' && spellClassFilter !== "all") query = query.contains('classes', JSON.stringify([spellClassFilter]));
    
    const { data } = await query.limit(30);
    if (data) setSearchResults(data);
    setIsSearching(false);
  };

  const handleSpawnMonster = async (monsterInfo: any) => {
    setIsActionPending(true);
    const { data: mData } = await supabase.from('monsters').select('*').eq('index', monsterInfo.index).single();
    if (!mData) { setIsActionPending(false); return; }

    const dexMod = Math.floor(((mData.stats?.dex || 10) - 10) / 2);
    const init = Math.floor(Math.random() * 20) + 1 + dexMod;
    
    const newMonster = {
      id: `monster-${Date.now()}`,
      name: mData.name,
      initiative: init,
      is_monster: true,
      hp: mData.hit_points,
      max_hp: mData.hit_points,
      ac: mData.armor_class?.[0]?.value || 10,
      size: mData.size || 'Moyen',
      actions: mData.actions
    };

    const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
    await supabase.from('campaigns').update({ combat_state: { ...campaign?.combat_state, combatants: newCombatants } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👹 Le MD a préparé [${newMonster.name}].` });
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const handleDistributeLoot = async (item: any) => {
    setIsActionPending(true);
    const isSpell = item.level !== undefined;

    if (targetPlayerId === 'stash') {
      const newStash = [...(campaign?.shared_inventory || []), item];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `📦 Le MD a placé [${item.name}] dans le Coffre de Groupe.` });
    } else {
      const targetChar = characters.find(c => c.id === targetPlayerId);
      if (targetChar) {
        if (transactionMode === 'sell') {
          if ((targetChar.currency?.po || 0) < customPrice) {
            alert(`${targetChar.name} n'a pas assez de pièces d'or !`);
            setIsActionPending(false);
            return;
          }
          const newCurrency = { ...targetChar.currency, po: targetChar.currency.po - customPrice };
          await supabase.from('characters').update({ currency: newCurrency }).eq('id', targetChar.id);
        }

        if (isSpell) {
          const newSpells = [...(targetChar.spells || []), item];
          await supabase.from('characters').update({ spells: newSpells }).eq('id', targetChar.id);
        } else {
          try {
            const res = await fetch(`https://www.dnd5eapi.co/api/equipment/${item.index}`);
            const details = await res.json();
            const fullItem = {
              id: `item-${Date.now()}`, name: item.name, weight: item.weight || 0, isEquipped: false,
              equipmentCategory: details.equipment_category?.index, armorCategory: details.armor_category,
              armorClass: details.armor_class, description: details.desc || item.description, damage: details.damage, properties: item.properties
            };
            const newInventory = [...(targetChar.inventory || []), fullItem];
            await supabase.from('characters').update({ inventory: newInventory }).eq('id', targetChar.id);
          } catch (e) {
            const basicItem = { id: `item-${Date.now()}`, name: item.name, weight: item.weight || 0, isEquipped: false, description: item.description };
            const newInventory = [...(targetChar.inventory || []), basicItem];
            await supabase.from('characters').update({ inventory: newInventory }).eq('id', targetChar.id);
          }
        }
        await supabase.from('campaign_logs').insert({ campaign_id: id, message: transactionMode === 'sell' ? `💰 ${targetChar.name} a acheté [${item.name}] pour ${customPrice} po.` : `🎁 Le MD a donné [${item.name}] à ${targetChar.name}.` });
      }
    }
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const updateCharacterStat = async (charId: string, updates: any) => {
    setIsActionPending(true);
    await supabase.from('characters').update(updates).eq('id', charId);
    setCharacters(prev => prev.map(c => c.id === charId ? { ...c, ...updates } : c));
    setIsActionPending(false);
  };

  const removePlayerItem = async (charId: string, itemIdx: number, type: 'inventory' | 'spells') => {
    const char = characters.find(c => c.id === charId);
    if (!char || !window.confirm("Supprimer cet élément ?")) return;
    setIsActionPending(true);
    const newList = [...(char[type] || [])];
    const removedItem = newList.splice(itemIdx, 1)[0];
    await updateCharacterStat(charId, { [type]: newList });
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🗑️ Le MD a retiré [${removedItem.name}] de ${char.name}.` });
    setIsActionPending(false);
  };

  const handleAddXP = async (charId: string, currentXp: number, name: string) => {
    const amt = parseInt(window.prompt("Combien d'XP ajouter (ou retirer avec -) ?") || "0");
    if (!amt || isNaN(amt)) return;
    await updateCharacterStat(charId, { xp: Math.max(0, currentXp + amt) });
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `✨ Le MD a ${amt > 0 ? 'accordé' : 'retiré'} ${Math.abs(amt)} XP à ${name}.` });
  };

  // Distribuer de l'Or
  const handleAddCurrency = async (charId: string, currentCurrency: any, name: string, type: 'pc' | 'pa' | 'pe' | 'po' | 'pp') => {
    const amt = parseInt(window.prompt(`Combien de pièces (${type.toUpperCase()}) donner (ou retirer avec -) à ${name} ?`) || "0");
    if (!amt || isNaN(amt)) return;
    
    const safeCurrency = currentCurrency || { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 };
    const newValue = Math.max(0, (safeCurrency[type] || 0) + amt);
    
    await updateCharacterStat(charId, { currency: { ...safeCurrency, [type]: newValue } });
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `💰 Le MD a ${amt > 0 ? 'donné' : 'retiré'} ${Math.abs(amt)} ${type.toUpperCase()} à ${name}.` });
  };

  const togglePlayerAbsence = async (charId: string, currentStatus: boolean) => {
    await updateCharacterStat(charId, { is_absent: !currentStatus });
    const charName = characters.find(c => c.id === charId)?.name;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD a marqué ${charName} comme ${!currentStatus ? 'ABSENT 💤' : 'PRÉSENT ⚔️'}.` });
  };

  const removePlayer = async (charId: string) => {
    const charName = characters.find(c => c.id === charId)?.name;
    const confirmDelete = window.confirm(`Voulez-vous vraiment expulser ${charName} de la campagne ? Cette action est irréversible.`);
    if (!confirmDelete) return;

    await supabase.from('characters').update({ campaign_id: null }).eq('id', charId);
    setCharacters(prev => prev.filter(c => c.id !== charId));
    setActiveTab("campaign");
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD a expulsé ${charName} de la campagne.` });
  };

  const handleSendLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmMessage.trim()) return;
    setIsActionPending(true);
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD : ${dmMessage}` });
    setDmMessage("");
    setIsActionPending(false);
  };

  const nextTurn = async () => {
    if (!campaign?.combat_state || campaign.combat_state.combatants.length === 0) return;
    setIsActionPending(true);
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const nextActor = campaign.combat_state.combatants[nextIndex];
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🔔 Au tour de ${nextActor.name}.` });
    setIsActionPending(false);
  };

  const updateMonsterHp = async (monsterId: string, delta: number) => {
    if (!campaign?.combat_state) return;
    const newCombatants = campaign.combat_state.combatants.map((c: any) => 
      c.id === monsterId ? { ...c, hp: Math.max(0, Math.min(c.max_hp, c.hp + delta)) } : c
    );
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: newCombatants } }).eq("id", id);
  };

  const removeMonster = async (monsterId: string) => {
    if (!campaign?.combat_state) return;
    const newCombatants = campaign.combat_state.combatants.filter((c: any) => c.id !== monsterId);
    await supabase.from("campaigns").update({ combat_state: { ...campaign.combat_state, combatants: newCombatants } }).eq("id", id);
  };

  const handleMonsterAttack = async (action: any, monster: any) => {
    if (!dmTargetId) return alert("Veuillez cibler un joueur dans la timeline (en cliquant dessus) d'abord !");
    
    const target = characters.find(c => c.id === dmTargetId);
    if (!target) return alert("Cible introuvable.");

    setIsActionPending(true);
    
    const attackBonus = action.attack_bonus || 0;
    const attackRoll = Math.floor(Math.random() * 20) + 1;
    const totalHit = attackRoll + attackBonus;
    const targetAC = target.armorClass || 10;

    let logMsg = `👹 ${monster.name} attaque ${target.name} avec [${action.name}] (Jet: ${attackRoll} + ${attackBonus} = ${totalHit}). `;
    
    const combatants = [...campaign.combat_state.combatants];
    
    if (attackRoll === 20 || totalHit >= targetAC) {
      let dmgString = "1d6";
      
      if (action.damage && action.damage.length > 0 && action.damage[0].damage_dice) {
          dmgString = action.damage[0].damage_dice;
      } else if (action.desc) {
          const match = action.desc.match(/(\d+)d(\d+)(\s*[\+\-]\s*\d+)?/);
          if (match) dmgString = match[0].replace(/\s+/g, '');
      }

      let damage = 0;
      const [countStr, rest] = dmgString.split('d');
      const count = parseInt(countStr) || 1;
      let face = 6, bonus = 0;
      
      if (rest) {
        if (rest.includes('+')) {
          const parts = rest.split('+');
          face = parseInt(parts[0]) || 6;
          bonus = parseInt(parts[1]) || 0;
        } else if (rest.includes('-')) {
          const parts = rest.split('-');
          face = parseInt(parts[0]) || 6;
          bonus = -(parseInt(parts[1]) || 0);
        } else {
          face = parseInt(rest) || 6;
        }
      }

      const diceCount = attackRoll === 20 ? count * 2 : count;
      for(let i=0; i<diceCount; i++) damage += Math.floor(Math.random() * face) + 1;
      damage = Math.max(0, damage + bonus);

      logMsg += attackRoll === 20 ? `🎯 CRITIQUE ! Dégâts: ${damage} 🩸.` : `🩸 Touché ! Dégâts: ${damage}.`;

      const currentHp = target.hp?.current || 0;
      const newHp = Math.max(0, currentHp - damage);
      
      await supabase.from('characters').update({ hp: { ...target.hp, current: newHp } }).eq('id', target.id);
      setCharacters(prev => prev.map(c => c.id === target.id ? { ...c, hp: { ...c.hp, current: newHp } } : c));
      
      const targetIndex = combatants.findIndex((c: any) => c.id === target.id);
      if (targetIndex !== -1) combatants[targetIndex].hp = newHp;
      
    } else {
      logMsg += `🛡️ Raté ! (CA de ${target.name} : ${targetAC}).`;
    }

    const nextIndex = (campaign.combat_state.turn_index + 1) % combatants.length;
    const nextActor = combatants[nextIndex];
    const newState = { turn_index: nextIndex, combatants: combatants };
    
    logMsg += ` 🔔 Fin du tour, c'est à ${nextActor.name}.`;

    await supabase.from('campaigns').update({ combat_state: newState }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: logMsg });
    
    setIsActionPending(false);
  };

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-black text-2xl">Chargement de la campagne...</div>;

  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex h-screen overflow-hidden font-sans relative">
      
      <div className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ${isNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <DMSidebarNav
          campaign={campaign} activeTab={activeTab} setActiveTab={setActiveTab}
          setSearchResults={setSearchResults} characters={characters}
        />
      </div>

      <section className={`flex-1 p-4 md:p-8 overflow-y-auto flex flex-col h-full relative transition-all duration-300 ${isNavOpen ? 'md:ml-64 ml-0' : 'ml-0'} ${logsOpen ? 'md:mr-80 mr-0' : 'mr-0'}`}>
        
        <header className="flex justify-between items-center mb-6 bg-slate-900/50 p-2 rounded-xl backdrop-blur-sm border border-slate-800 shadow-lg">
          <button onClick={() => setIsNavOpen(!isNavOpen)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-4 py-2 rounded-lg font-bold transition-colors flex items-center gap-2">
            ☰ {isNavOpen ? "Cacher Menu" : "Afficher Menu"}
          </button>
          
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-purple-900/50 hover:bg-purple-800 text-purple-300 hover:text-white px-4 py-2 rounded-lg font-bold border border-purple-900/50 transition-colors flex items-center gap-2">
            {logsOpen ? "Cacher Journal" : "📜 Afficher Journal"}
          </button>
        </header>

        {campaign?.in_combat && (
          <DMTimeline 
            campaign={campaign} 
            dmTargetId={dmTargetId} 
            setDmTargetId={setDmTargetId} 
            nextTurn={nextTurn}
            updateMonsterHp={updateMonsterHp}
            removeMonster={removeMonster}
            handleMonsterAttack={handleMonsterAttack}
            openMonsterDetail={setSelectedMonster}
          />
        )}

        <DMItemDetailModal
          selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail}
          handleSpawnMonster={handleSpawnMonster} handleDistributeLoot={handleDistributeLoot}
          transactionMode={transactionMode} setTransactionMode={setTransactionMode}
          customPrice={customPrice} setCustomPrice={setCustomPrice}
          targetPlayerId={targetPlayerId} setTargetPlayerId={setTargetPlayerId} characters={characters}
        />

        {activeTab === 'campaign' && (
          <TabCampaign campaign={campaign} toggleCombat={toggleCombat} characters={characters} />
        )}

        {activeTab === 'monsters' && (
          <TabBestiary
            activeTab={activeTab} handleSearch={handleSearch}
            searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching}
            searchResults={searchResults} setSelectedDetail={setSelectedDetail}
          />
        )}

        {activeTab === 'stash' && (
          <TabStash campaign={campaign} id={id} />
        )}

        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          <TabGrimoireCompendium
            activeTab={activeTab} handleSearch={handleSearch}
            searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching}
            spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter}
            spellClassFilter={spellClassFilter} setSpellClassFilter={setSpellClassFilter}
            searchResults={searchResults} setSelectedDetail={setSelectedDetail}
          />
        )}

        {activeChar && (
          <TabPlayer
            activeChar={activeChar} 
            togglePlayerAbsence={togglePlayerAbsence}
            removePlayer={removePlayer} 
            handleAddXP={handleAddXP}
            handleAddCurrency={handleAddCurrency}
            updateCharacterStat={updateCharacterStat} 
            removePlayerItem={removePlayerItem}
          />
        )}

        {activeTab === 'map' && (
          <MapTab campaign={campaign} id={id} />
        )}
      </section>

      <div className={`fixed inset-y-0 right-0 z-50 h-full transform transition-transform duration-300 w-full md:w-80 ${logsOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <DMSidebarLogs
          logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog}
        />
      </div>

      {isActionPending && (
        <div className="fixed inset-0 z-[100] bg-black/20 flex items-center justify-center pointer-events-none">
          <div className="bg-slate-900/90 text-white font-bold p-4 rounded-xl border border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.5)] flex items-center gap-3">
            <div className="w-5 h-5 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
            Traitement en cours...
          </div>
        </div>
      )}
      {/* MODALE DE FICHE MONSTRE POUR LE MD */}
      {selectedMonster && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedMonster(null)}>
          <div className="bg-slate-900 border-2 border-red-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedMonster(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
            
            <h2 className="text-3xl font-black mb-1 text-red-500">{selectedMonster.name}</h2>
            <p className="text-slate-400 text-sm mb-4">Taille {selectedMonster.size} • CA : <span className="text-white font-bold">{selectedMonster.ac}</span> • PV : <span className="text-white font-bold">{selectedMonster.hp}/{selectedMonster.max_hp}</span></p>

            <div className="grid grid-cols-6 gap-2 bg-slate-950 p-3 rounded-lg border border-slate-800 mb-6 text-center">
               {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((stat, i) => {
                 const statVal = selectedMonster.stats?.[stat.toLowerCase()] || 10;
                 const mod = Math.floor((statVal - 10) / 2);
                 return (
                   <div key={stat} className="flex flex-col">
                     <span className="text-[10px] text-slate-500 font-bold">{stat}</span>
                     <span className="text-white font-black">{statVal}</span>
                     <button onClick={() => {
                        const roll = Math.floor(Math.random() * 20) + 1;
                        supabase.from('campaign_logs').insert({ campaign_id: id, message: `🎲 [MD] ${selectedMonster.name} fait un jet de ${stat}: ${roll} ${mod >= 0 ? '+' : ''}${mod} = ${roll+mod}` });
                     }} className="text-xs text-blue-400 hover:text-blue-300 font-mono mt-1 cursor-pointer">{mod >= 0 ? `+${mod}` : mod}</button>
                   </div>
                 )
               })}
            </div>

            <h3 className="text-xl font-bold text-amber-500 border-b border-slate-700 pb-1 mb-3">Actions</h3>
            <div className="space-y-3 mb-6">
              {selectedMonster.actions?.map((act: any, idx: number) => (
                <div key={idx} className="bg-slate-800 p-3 rounded border border-slate-700">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-bold text-red-400 text-sm">{act.name}</span>
                    <button onClick={() => handleMonsterAttack(act, selectedMonster)} className="bg-red-700 hover:bg-red-600 text-white text-[10px] px-2 py-1 rounded font-black shadow transition-colors">
                      ATTAQUER LA CIBLE
                    </button>
                  </div>
                  <p className="text-xs text-slate-300">{act.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}