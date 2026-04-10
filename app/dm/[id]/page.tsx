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

  useEffect(() => {
    if (window.innerWidth > 768) { setIsNavOpen(true); setLogsOpen(true); }
  }, []);

  useEffect(() => {
    const fetchCamp = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");
      const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).single();
      if (c && c.user_id !== user.id) { router.push("/dashboard"); return; }
      if (c) setCampaign(c);
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      if (chars) setCharacters(chars);
      const { data: lgs } = await supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(30);
      if (lgs) setLogs(lgs);
      setLoading(false);
    };
    fetchCamp();

    const campChannel = supabase.channel(`camp-${id}`).on("postgres_changes", { event: "*", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, (p: any) => { if (p.new) setCampaign(p.new); }).subscribe();
    const charChannel = supabase.channel(`chars-${id}`).on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, async () => {
        const { data } = await supabase.from("characters").select("*").eq("campaign_id", id);
        if (data) setCharacters(data);
    }).subscribe();
    const logChannel = supabase.channel(`logs-${id}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "campaign_logs", filter: `campaign_id=eq.${id}` }, (p: any) => { setLogs(prev => [p.new, ...prev].slice(0, 30)); }).subscribe();
    return () => { supabase.removeChannel(campChannel); supabase.removeChannel(charChannel); supabase.removeChannel(logChannel); };
  }, [id, router]);

  const toggleCombat = async () => {
    setIsActionPending(true);
    const inCombat = !campaign?.in_combat;
    let combatState = campaign?.combat_state || { combatants: [], turn_index: 0, round: 1 }; // 🔴 Init Round
    
    if (inCombat) {
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => ({ 
          id: c.id, name: c.name, initiative: Math.floor(Math.random() * 20) + 1 + Math.floor(((c.stats?.dex || 10) - 10) / 2), is_monster: false, 
          hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10 
      }));
      const allCombatants = [...playerCombatants, ...combatState.combatants.filter((c: any) => c.is_monster)].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0, round: 1 }; // 🔴 Round 1 au début
    } else {
      const survivingMonsters = combatState.combatants.filter((c: any) => c.is_monster && c.hp > 0);
      combatState = { combatants: survivingMonsters, turn_index: 0, round: 1 };
    }
    await supabase.from("campaigns").update({ in_combat: inCombat, combat_state: combatState }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a ${inCombat ? 'LANCÉ LE COMBAT (Round 1) ⚔️' : 'TERMINÉ LE COMBAT 🕊️'}` });
    setIsActionPending(false);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    let query = supabase.from(activeTab === "compendium" ? "items" : (activeTab === "grimoire" ? "spells" : "monsters")).select("*").ilike("name", `%${searchTerm}%`);
    if (activeTab === 'grimoire' && spellLevelFilter !== "all") query = query.eq('level', parseInt(spellLevelFilter));
    if (activeTab === 'grimoire' && spellClassFilter !== "all") query = query.contains('classes', JSON.stringify([spellClassFilter]));
    const { data } = await query.limit(30);
    if (data) setSearchResults(data);
    setIsSearching(false);
  };

  const handleSpawnMonster = async (monsterInfo: any) => {
    setIsActionPending(true);
    
    const mData = monsterInfo;
    
    // Calcul de l'initiative
    const dexScore = mData.stats?.dex || mData.dexterity || 10;
    const dexMod = Math.floor((dexScore - 10) / 2);
    
    const newMonster = { 
      ...mData,
      id: `monster-${Date.now()}`, 
      name: mData.name, 
      initiative: Math.floor(Math.random() * 20) + 1 + dexMod, 
      is_monster: true, 
      hp: mData.hit_points, 
      max_hp: mData.hit_points, 
      ac: Array.isArray(mData.armor_class) ? mData.armor_class[0]?.value : (mData.ac || 10), 
      actions: mData.actions, 
      stats: mData.stats 
    };
    
    const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
    await supabase.from('campaigns').update({ combat_state: { ...campaign?.combat_state, combatants: newCombatants } }).eq('id', id);
    
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const handleDistributeLoot = async (item: any) => {
    setIsActionPending(true);
    
    // Le trieur intelligent
    const isSpell = item.level !== undefined || item.school !== undefined;

    if (targetPlayerId === 'stash') {
      const newStash = [...(campaign?.shared_inventory || []), item];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `📦 Le MD a placé [${item.name}] dans le coffre de groupe.` });
    } else {
      const targetChar = characters.find(c => c.id === targetPlayerId);
      if (targetChar) {
        
        // Gestion de l'Or (Vente)
        if (transactionMode === 'sell') {
          const gold = targetChar.currency?.po || 0;
          if (gold < customPrice) { 
            alert(`${targetChar.name} n'a pas assez d'or !`); 
            return setIsActionPending(false); 
          }
          await supabase.from('characters').update({ currency: { ...targetChar.currency, po: gold - customPrice } }).eq('id', targetChar.id);
          await supabase.from('campaign_logs').insert({ campaign_id: id, message: `💰 ${targetChar.name} a acheté [${item.name}] pour ${customPrice} po.` });
        } else {
          // Gestion du Don simple
          await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🎁 Le MD a donné [${item.name}] à ${targetChar.name}.` });
        }

        // Routage automatique (Grimoire vs Inventaire)
        const listName = isSpell ? 'spells' : 'inventory';
        const newItem = isSpell ? item : { ...item, id: Date.now().toString() };
        
        await supabase.from('characters').update({ 
          [listName]: [...(targetChar[listName] || []), newItem] 
        }).eq('id', targetChar.id);
      }
    }
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const updateCharacterStat = async (charId: string, updates: any) => { await supabase.from('characters').update(updates).eq('id', charId); };
  const removePlayerItem = async (charId: string, idx: number, type: 'inventory' | 'spells') => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    const newList = [...char[type]]; newList.splice(idx, 1);
    await updateCharacterStat(charId, { [type]: newList });
  };

  const handleAddXP = async (charId: string, xp: number, name: string) => {
    const amt = parseInt(window.prompt(`XP à ajouter à ${name} ?`) || "0");
    if (amt) await updateCharacterStat(charId, { xp: (xp || 0) + amt });
  };

  const handleAddCurrency = async (charId: string, cur: any, name: string, coin: string) => {
    const amt = parseInt(window.prompt(`Nombre de ${coin.toUpperCase()} ?`) || "0");
    if (amt) await updateCharacterStat(charId, { currency: { ...cur, [coin]: (cur[coin] || 0) + amt } });
  };

  const togglePlayerAbsence = async (charId: string, currentStatus: boolean) => {
    await updateCharacterStat(charId, { is_absent: !currentStatus });
  };

  const removePlayer = async (charId: string) => {
    if (!window.confirm("Expulser ce joueur ?")) return;
    await supabase.from('characters').update({ campaign_id: null }).eq('id', charId);
  };

  const nextTurn = async () => {
    if (!campaign?.combat_state?.combatants?.length) return;
    const combatants = campaign.combat_state.combatants;
    const nextIdx = (campaign.combat_state.turn_index + 1) % combatants.length;
    
    let currentRound = campaign.combat_state.round || 1;
    if (nextIdx === 0) currentRound++;

    await supabase.from("campaigns").update({ 
      combat_state: { ...campaign.combat_state, turn_index: nextIdx, round: currentRound } 
    }).eq("id", id);
    
    if (nextIdx === 0) {
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🔔 -- DÉBUT DU ROUND ${currentRound} --` });
    }
  };

  const handleSendLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmMessage.trim()) return;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD : ${dmMessage}` });
    setDmMessage("");
  };

  const updateMonsterHp = async (mid: string, d: number) => {
    let newCombats = campaign.combat_state.combatants.map((c: any) => c.id === mid ? { ...c, hp: Math.max(0, Math.min(c.max_hp, c.hp + d)) } : c);
    newCombats = newCombats.filter((c: any) => !c.is_monster || c.hp > 0);
    const alive = newCombats.filter((c: any) => c.is_monster && c.hp > 0).length;
    await supabase.from("campaigns").update({ in_combat: alive > 0, combat_state: { ...campaign.combat_state, combatants: newCombats, turn_index: alive > 0 ? campaign.combat_state.turn_index : 0 } }).eq("id", id);
  };

  const removeMonster = async (mid: string) => {
    const newCombats = campaign.combat_state.combatants.filter((c: any) => c.id !== mid);
    const alive = newCombats.filter((c: any) => c.is_monster && c.hp > 0).length;
    await supabase.from("campaigns").update({ in_combat: alive > 0, combat_state: { ...campaign.combat_state, combatants: newCombats, turn_index: alive > 0 ? campaign.combat_state.turn_index : 0 } }).eq("id", id);
  };

  const handleMonsterAttack = async (action: any, monster: any) => {
    if (!dmTargetId) return alert("Ciblez un joueur !");
    
    // 🔴 SÉCURITÉ : Vérification du tour pour le MD
    if (campaign?.in_combat && campaign.combat_state) {
      const currentActor = campaign.combat_state.combatants[campaign.combat_state.turn_index];
      if (currentActor?.id !== monster.id) {
        if (!window.confirm(`⚠️ Ce n'est pas le tour de ${monster.name} ! Voulez-vous vraiment attaquer hors-tour ?`)) return;
      }
    }

    const target = characters.find(c => c.id === dmTargetId) || campaign.combat_state.combatants.find((c:any) => c.id === dmTargetId);
    if (!target) return;
    const roll = Math.floor(Math.random() * 20) + 1;
    const total = roll + (action.attack_bonus || 0);
    const targetAC = target.armorClass || target.ac || 10;
    
    let updatedCombatants = [...campaign.combat_state.combatants];
    let logMsg = `👹 ${monster.name} attaque ${target.name} avec [${action.name}]. Jet: ${roll}+${action.attack_bonus || 0}=${total}. `;
    
    if (roll === 20 || total >= targetAC) {
      const dmg = Math.floor(Math.random() * 8) + 4;
      logMsg += `🩸 Touché ! Dégâts: ${dmg}. `;
      if (target.is_monster) { 
        updatedCombatants = updatedCombatants.map((c:any) => c.id === target.id ? { ...c, hp: Math.max(0, c.hp - dmg) } : c); 
      } else { 
        const newHp = Math.max(0, (target.hp?.current || 0) - dmg);
        await supabase.from('characters').update({ hp: { ...target.hp, current: newHp } }).eq('id', target.id);
        updatedCombatants = updatedCombatants.map((c:any) => c.id === target.id ? { ...c, hp: newHp } : c);
      }
    } else { logMsg += `🛡️ Raté ! (CA: ${targetAC}).`; }

    updatedCombatants = updatedCombatants.filter((c: any) => !c.is_monster || c.hp > 0);
    const alive = updatedCombatants.filter((c:any) => c.is_monster).length;
    
    const nextIdx = (campaign.combat_state.turn_index + 1) % (updatedCombatants.length || 1);
    await supabase.from('campaigns').update({ in_combat: alive > 0, combat_state: { turn_index: alive > 0 ? nextIdx : 0, combatants: updatedCombatants } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: logMsg });
  };

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Chargement...</div>;
  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex h-screen overflow-hidden font-sans relative">
      <div className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ${isNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <DMSidebarNav campaign={campaign} activeTab={activeTab} setActiveTab={setActiveTab} characters={characters} setSearchResults={setSearchResults} />
      </div>

      <section className={`flex-1 p-4 md:p-8 overflow-y-auto flex flex-col h-full transition-all ${isNavOpen ? 'md:ml-64' : ''} ${logsOpen ? 'md:mr-80' : ''}`}>
        <header className="flex justify-between items-center mb-6 bg-slate-900/50 p-2 rounded-xl border border-slate-800">
          <button onClick={() => setIsNavOpen(!isNavOpen)} className="bg-slate-800 text-slate-300 px-4 py-2 rounded-lg font-bold">☰ Menu</button>
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-purple-900/50 text-purple-300 px-4 py-2 rounded-lg font-bold">📜 Journal</button>
        </header>

        {campaign?.in_combat && <DMTimeline campaign={campaign} dmTargetId={dmTargetId} setDmTargetId={setDmTargetId} nextTurn={nextTurn} updateMonsterHp={updateMonsterHp} removeMonster={removeMonster} handleMonsterAttack={handleMonsterAttack} openMonsterDetail={setSelectedDetail} />}
        
        <DMItemDetailModal selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail} handleSpawnMonster={handleSpawnMonster} handleDistributeLoot={handleDistributeLoot} transactionMode={transactionMode} setTransactionMode={setTransactionMode} customPrice={customPrice} setCustomPrice={setCustomPrice} targetPlayerId={targetPlayerId} setTargetPlayerId={setTargetPlayerId} characters={characters} handleMonsterAttack={handleMonsterAttack} />

        {activeTab === 'campaign' && <TabCampaign campaign={campaign} toggleCombat={toggleCombat} characters={characters} removeMonster={removeMonster} />}
        
        {activeTab === 'monsters' && <TabBestiary handleSearch={handleSearch} searchTerm={searchTerm} setSearchTerm={setSearchTerm} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} />}
        {activeTab === 'stash' && <TabStash campaign={campaign} setSelectedDetail={setSelectedDetail} />}
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
                  <TabGrimoireCompendium 
                    activeTab={activeTab} 
                    handleSearch={handleSearch} 
                    searchTerm={searchTerm} 
                    setSearchTerm={setSearchTerm} 
                    isSearching={isSearching}
                    searchResults={searchResults} 
                    setSelectedDetail={setSelectedDetail} 
                    spellLevelFilter={spellLevelFilter}
                    setSpellLevelFilter={setSpellLevelFilter}
                    spellClassFilter={spellClassFilter}
                    setSpellClassFilter={setSpellClassFilter}
                    
                    // Sécurité anti-crash pour le bouton "Créer un objet" si tu ne l'as pas encore codé côté MD :
                    showItemCreator={false}
                    setShowItemCreator={() => { alert("La création d'objet personnalisé arrive bientôt !"); }}
                    handleCreateCustomItem={(e: any) => e.preventDefault()}
                    newItem={{}}
                    setNewItem={() => {}}
                  />
                )}        
        {activeChar && <TabPlayer activeChar={activeChar} togglePlayerAbsence={togglePlayerAbsence} removePlayer={removePlayer} handleAddXP={handleAddXP} handleAddCurrency={handleAddCurrency} updateCharacterStat={updateCharacterStat} removePlayerItem={removePlayerItem} />}
        {activeTab === 'map' && <MapTab campaign={campaign} id={id} />}
      </section>

      <div className={`fixed inset-y-0 right-0 z-50 h-full transition-transform w-full md:w-80 ${logsOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <DMSidebarLogs logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog} />
      </div>
    </main>
  );
}