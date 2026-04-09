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

  // État d'ouverture des menus latéraux (Fermés sur mobile, ouverts sur PC)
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
    // Sur grand écran, on ouvre les menus par défaut
    if (window.innerWidth > 768) {
      setIsNavOpen(true);
      setLogsOpen(true);
    }
  }, []);

  useEffect(() => {
    const fetchCamp = async () => {
      const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).single();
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
  }, [id]);

  const toggleCombat = async () => {
    setIsActionPending(true);
    const inCombat = !campaign?.in_combat;
    let combatState = campaign?.combat_state || { combatants: [], turn_index: 0 };
    
    if (inCombat) {
      // Lancement du combat : On prend les monstres préparés + les joueurs
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => {
        const dexMod = Math.floor(((c.stats?.dex || 10) - 10) / 2);
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { id: c.id, name: c.name, initiative: init, is_monster: false, hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10 };
      });
      const allCombatants = [...playerCombatants, ...combatState.combatants.filter((c: any) => c.is_monster)].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0 };
    } else {
      // Fin du combat : On retire les joueurs mais on garde les monstres survivants en "préparés"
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
      actions: mData.actions // Important pour la timeline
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
    const amt = parseInt(window.prompt("Combien d'XP ajouter ?") || "0");
    if (!amt) return;
    await updateCharacterStat(charId, { xp: currentXp + amt });
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `✨ Le MD a accordé ${amt} XP à ${name}.` });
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

    await supabase.from('characters').delete().eq('id', charId);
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

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-black text-2xl">Chargement de la campagne...</div>;

  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex h-screen overflow-hidden font-sans relative">
      
      {/* NAVEGATION GAUCHE (Rétractable) */}
      <div className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ${isNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <DMSidebarNav
          campaign={campaign} activeTab={activeTab} setActiveTab={setActiveTab}
          setSearchResults={setSearchResults} characters={characters}
        />
      </div>

      {/* ZONE CENTRALE */}
      {/* On pousse la zone centrale à l'aide de marges (ml-64 et mr-80) si les panneaux sont ouverts */}
      <section className={`flex-1 p-4 md:p-8 overflow-y-auto flex flex-col h-full relative transition-all duration-300 ${isNavOpen ? 'md:ml-64 ml-0' : 'ml-0'} ${logsOpen ? 'md:mr-80 mr-0' : 'mr-0'}`}>
        
        {/* EN-TÊTE DE LA ZONE CENTRALE (Boutons de rétractation) */}
        <header className="flex justify-between items-center mb-6 bg-slate-900/50 p-2 rounded-xl backdrop-blur-sm border border-slate-800 shadow-lg">
          <button onClick={() => setIsNavOpen(!isNavOpen)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-4 py-2 rounded-lg font-bold transition-colors flex items-center gap-2">
            ☰ {isNavOpen ? "Cacher Menu" : "Afficher Menu"}
          </button>
          
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-purple-900/50 hover:bg-purple-800 text-purple-300 hover:text-white px-4 py-2 rounded-lg font-bold border border-purple-900/50 transition-colors flex items-center gap-2">
            {logsOpen ? "Cacher Journal" : "📜 Afficher Journal"}
          </button>
        </header>

        {campaign?.in_combat && (
          <DMTimeline campaign={campaign} id={id} dmTargetId={dmTargetId} setDmTargetId={setDmTargetId} />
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
            activeChar={activeChar} togglePlayerAbsence={togglePlayerAbsence}
            removePlayer={removePlayer} handleAddXP={handleAddXP}
            updateCharacterStat={updateCharacterStat} removePlayerItem={removePlayerItem}
          />
        )}

        {activeTab === 'map' && (
          <MapTab campaign={campaign} id={id} />
        )}
      </section>

      {/* JOURNAL LATÉRAL DU MD (Rétractable) */}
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
    </main>
  );
}