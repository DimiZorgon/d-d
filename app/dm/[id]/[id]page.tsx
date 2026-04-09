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
  const [showItemCreator, setShowItemCreator] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', weight: 0, price: 0, description: '', healing: '' });

  const [isActionPending, setIsActionPending] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [logsOpen, setLogsOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetchData();

    supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(30)
      .then(({ data }) => setLogs(data || []));

    const channel = supabase.channel(`dm-view-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, () => fetchData())
      
      // On fusionne l'état précédent avec le nouveau pour protéger le map_state
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, (payload) => {
        setCampaign((prev: any) => ({
          ...prev,
          ...payload.new,
          // Si payload.new.map_state est vide (à cause du poids), on garde la carte précédente
          map_state: payload.new.map_state || prev?.map_state
        }));
      })
      
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "campaign_logs", filter: `campaign_id=eq.${id}` }, (payload) => {
        setLogs((prev) => [payload.new, ...prev].slice(0, 30));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [id]);

  const fetchData = async () => {
    try {
      const { data: camp } = await supabase.from("campaigns").select("*").eq("id", id).single();
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      setCampaign(camp);
      setCharacters(chars || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const toggleCombat = async () => {
    if (isActionPending) return;
    setIsActionPending(true);
    const isStarting = !campaign.in_combat;
    let newCombatState = campaign.combat_state || { turn_index: 0, combatants: [] };

    if (isStarting) {
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => {
        const dexMod = Math.floor(((c.stats?.dex || 10) - 10) / 2);
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { id: c.id, name: c.name, initiative: init, is_monster: false, hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10 };
      });

      const monsterCombatants = (newCombatState.combatants || []).filter((c: any) => c.is_monster).map((m: any) => {
        const dexMod = m.stats?.dex ? Math.floor((m.stats.dex - 10) / 2) : 0;
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { ...m, initiative: init };
      });

      const allCombatants = [...playerCombatants, ...monsterCombatants].sort((a, b) => b.initiative - a.initiative);
      newCombatState = { turn_index: 0, combatants: allCombatants };

      await supabase.from("campaign_logs").insert({ campaign_id: id, message: `⚔️ LE COMBAT COMMENCE ! L'initiative a été tirée.` });
    }

    setCampaign({ ...campaign, in_combat: isStarting, combat_state: newCombatState });
    await supabase.from("campaigns").update({ in_combat: isStarting, combat_state: newCombatState }).eq("id", id);
    setIsActionPending(false);
  };

  const nextTurn = async () => {
    if (!campaign.combat_state || campaign.combat_state.combatants.length === 0 || isActionPending) return;
    setIsActionPending(true);
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const newState = { ...campaign.combat_state, turn_index: nextIndex };

    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);

    const activeFighter = newState.combatants[nextIndex];
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🔔 C'est au tour de ${activeFighter.name} !` });
    setIsActionPending(false);
  };

  const updateMonsterHp = async (monsterId: string, amount: number) => {
    const newState = { ...campaign.combat_state };
    newState.combatants = newState.combatants.map((c: any) => {
      if (c.id === monsterId && c.is_monster) {
        const newHp = Math.max(0, Math.min(c.max_hp, c.hp + amount));
        return { ...c, hp: newHp };
      }
      return c;
    });
    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
  };

  const removeMonster = async (monsterId: string) => {
    const newState = { ...campaign.combat_state };
    newState.combatants = newState.combatants.filter((c: any) => c.id !== monsterId);
    if (newState.turn_index >= newState.combatants.length) newState.turn_index = 0;
    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
  };

  const handleMonsterAttack = async (action: any, monster: any) => {
    if (!dmTargetId) return alert("Veuillez d'abord cibler un joueur dans la timeline d'initiative en haut !");
    if (isActionPending) return;

    setIsActionPending(true);
    const targetChar = characters.find(c => c.id === dmTargetId);
    if (!targetChar) { setIsActionPending(false); return alert("Cible invalide."); }

    const hitMatch = action.desc.match(/\+?(\d+) to hit/i) || action.desc.match(/\+(\d+) au toucher/i);
    const hitBonus = hitMatch ? parseInt(hitMatch[1]) : 0;
    const dmgMatch = action.desc.match(/(\d+d\d+\s*\+?\s*\d*)/);
    const dmgString = dmgMatch ? dmgMatch[1].replace(/ /g, '') : "1d4";

    const roll = Math.floor(Math.random() * 20) + 1;
    const totalHit = roll + hitBonus;
    const targetAc = targetChar.armorClass || targetChar.ac || 10;

    let logMsg = `👹 ${monster.name} utilise [${action.name}] sur ${targetChar.name} ! Jet: ${roll} + ${hitBonus} = ${totalHit}. `;
    let newHp = targetChar.hp?.current || 0;

    if (roll === 20 || totalHit >= targetAc) {
      const [dicePart, bonusPart] = dmgString.split('+');
      const [count, face] = (dicePart || "1d4").split('d').map(Number);
      let dmg = parseInt(bonusPart || "0");
      const diceCount = roll === 20 ? (count || 1) * 2 : (count || 1);
      for (let i = 0; i < diceCount; i++) dmg += Math.floor(Math.random() * (face || 4)) + 1;

      logMsg += roll === 20 ? `🎯 CRITIQUE ! Dégâts : ${dmg} 🩸` : `🩸 Touché ! Dégâts : ${dmg}.`;
      newHp = Math.max(0, newHp - dmg);

      setCharacters(prev => prev.map(c => c.id === targetChar.id ? { ...c, hp: { ...c.hp, current: newHp } } : c));
      await supabase.from("characters").update({ hp: { ...targetChar.hp, current: newHp } }).eq("id", targetChar.id);
    } else {
      logMsg += `🛡️ Raté ! (CA de ${targetChar.name} : ${targetAc})`;
    }

    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const nextActor = campaign.combat_state.combatants[nextIndex];

    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    newState.combatants = newState.combatants.map((c: any) =>
      c.id === targetChar.id ? { ...c, hp: newHp } : c
    );

    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);

    logMsg += ` 🔔 Fin du tour. C'est à ${nextActor.name} !`;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: logMsg });
    setIsActionPending(false);
  };

  const updateCharacterStat = async (charId: string, updates: any) => {
    setCharacters(prev => prev.map(c => c.id === charId ? { ...c, ...updates } : c));
    await supabase.from("characters").update(updates).eq("id", charId);
    if (campaign?.in_combat && updates.hp) {
      const newState = { ...campaign.combat_state };
      newState.combatants = newState.combatants.map((c: any) =>
        c.id === charId ? { ...c, hp: updates.hp.current } : c
      );
      setCampaign({ ...campaign, combat_state: newState });
      await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
    }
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

  const handleAddXP = async (charId: string, currentXp: number, charName: string) => {
    const amountStr = window.prompt(`Combien d'XP voulez-vous donner à ${charName} ?`);
    if (!amountStr) return;

    const amount = parseInt(amountStr);
    if (isNaN(amount) || amount <= 0) return alert("Veuillez entrer un nombre valide.");

    const newXp = currentXp + amount;
    updateCharacterStat(charId, { xp: newXp });
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🌟 Le Maître du Donjon a accordé ${amount} XP à ${charName} !` });
  };

  const handleSendLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmMessage.trim()) return;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD : ${dmMessage}` });
    setDmMessage("");
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);

    let table = 'items';
    if (activeTab === 'grimoire') table = 'spells';
    if (activeTab === 'monsters') table = 'monsters';

    let query = supabase.from(table).select('*').ilike('name', `%${searchTerm}%`);

    if (activeTab === 'grimoire') {
      if (spellLevelFilter !== "all") query = query.eq('level', parseInt(spellLevelFilter));
      if (spellClassFilter !== "all") query = query.contains('classes', JSON.stringify([spellClassFilter]));
    }

    const { data } = await query.limit(30);
    if (data) setSearchResults(data);
    setIsSearching(false);
  };

  const handleDistributeLoot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || isActionPending) return;

    setIsActionPending(true);
    let finalItem = { ...selectedDetail };
    const targetChar = characters.find(c => c.id === targetPlayerId);

    if (transactionMode === 'sell' && targetChar) {
      const playerGold = targetChar.currency?.po || 0;
      if (playerGold < customPrice) {
        setIsActionPending(false);
        return alert(`💰 ${targetChar.name} n'a pas assez d'or ! (Requis: ${customPrice}, Possédé: ${playerGold})`);
      }

      const newCurrency = { ...targetChar.currency, po: playerGold - customPrice };
      await updateCharacterStat(targetChar.id, { currency: newCurrency });
      await supabase.from('campaign_logs').insert({
        campaign_id: id,
        message: `💸 ${targetChar.name} a acheté [${finalItem.name}] pour ${customPrice} po.`
      });
    }

    if (targetPlayerId === 'stash') {
      const newStash = [...(campaign.shared_inventory || []), finalItem];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `📦 MD a mis [${finalItem.name}] dans le coffre.` });
    } else {
      const newInv = [...(targetChar.inventory || []), finalItem];
      await supabase.from('characters').update({ inventory: newInv }).eq('id', targetPlayerId);
      if (transactionMode === 'give') {
        await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🎁 MD a donné [${finalItem.name}] à ${targetChar.name}.` });
      }
    }
    setSelectedDetail(null);
    setTransactionMode('give');
    setIsActionPending(false);
  };

  const handleCreateCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.from('items').insert([{
      index: newItem.name.toLowerCase().replace(/ /g, '-'),
      name: newItem.name,
      weight: newItem.weight,
      cost: { quantity: newItem.price, unit: 'gp' },
      description: [newItem.description],
      properties: newItem.healing ? { healing_dice: newItem.healing } : null
    }]);

    if (error) alert("Erreur : " + error.message);
    else {
      alert("Objet ajouté à l'armurerie !");
      setShowItemCreator(false);
      setNewItem({ name: '', weight: 0, price: 0, description: '', healing: '' });
    }
  };

  const handleSpawnMonster = async (monster: any) => {
    const newMonster = {
      id: Math.random().toString(36).substring(2, 9),
      base_id: monster.id,
      name: `${monster.name} #${Math.floor(Math.random() * 100)}`,
      hp: monster.hit_points,
      max_hp: monster.hit_points,
      ac: monster.armor_class?.[0]?.value || 10,
      initiative: 0,
      is_monster: true,
      actions: monster.actions,
      stats: monster.stats
    };

    const currentState = campaign.combat_state || { turn_index: 0, combatants: [] };
    const newCombatants = [...currentState.combatants, newMonster];

    await supabase.from("campaigns").update({ combat_state: { ...currentState, combatants: newCombatants } }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 MD a invoqué [${newMonster.name}] !` });
    setSelectedDetail(null);
  };

  const removeFromStash = async (indexToRemove: number) => {
    const newStash = campaign.shared_inventory.filter((_: any, i: number) => i !== indexToRemove);
    await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
  };

  const removePlayerItem = async (charId: string, itemIndex: number, type: 'inventory' | 'spells') => {
    const char = characters.find(c => c.id === charId);
    const newArray = char[type].filter((_: any, i: number) => i !== itemIndex);
    await supabase.from('characters').update({ [type]: newArray }).eq('id', charId);
  };

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-purple-500 font-black">CHARGEMENT...</div>;

  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row h-screen overflow-hidden relative w-full max-w-[100vw]">

      {/* BOUTONS FLOTTANTS MOBILE */}
      <button
        onClick={() => setNavOpen(true)}
        className="md:hidden fixed top-24 left-4 z-40 bg-purple-700 text-white p-3 rounded-full shadow-[0_0_15px_rgba(126,34,206,0.6)]"
      >
        ☰
      </button>
      <button
        onClick={() => setLogsOpen(true)}
        className="md:hidden fixed bottom-6 right-6 z-40 bg-purple-700 text-white p-4 rounded-full shadow-[0_0_15px_rgba(126,34,206,0.6)]"
      >
        💬
      </button>

      {/* OVERLAYS MOBILE */}
      {(navOpen || logsOpen) && (
        <div className="md:hidden fixed inset-0 bg-black/60 z-40" onClick={() => { setNavOpen(false); setLogsOpen(false); }} />
      )}

      <DMTimeline
        campaign={campaign} dmTargetId={dmTargetId} setDmTargetId={setDmTargetId}
        nextTurn={nextTurn} updateMonsterHp={updateMonsterHp}
        removeMonster={removeMonster} handleMonsterAttack={handleMonsterAttack}
      />

      <DMItemDetailModal
        selectedDetail={selectedDetail} setSelectedDetail={setSelectedDetail}
        handleSpawnMonster={handleSpawnMonster} handleDistributeLoot={handleDistributeLoot}
        transactionMode={transactionMode} setTransactionMode={setTransactionMode}
        customPrice={customPrice} setCustomPrice={setCustomPrice}
        targetPlayerId={targetPlayerId} setTargetPlayerId={setTargetPlayerId}
        characters={characters}
      />

      <div className={`fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300 md:relative md:transform-none md:flex ${navOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} `}>
        <DMSidebarNav
          campaign={campaign} activeTab={activeTab} setActiveTab={(tab: string) => { setActiveTab(tab); setNavOpen(false); }}
          setSearchResults={setSearchResults} characters={characters}
        />
      </div>

      <section className={`flex-1 p-8 overflow-y-auto bg-slate-950 ${campaign?.in_combat ? 'pt-28' : ''}`}>
        {activeTab === "campaign" && (
          <TabCampaign campaign={campaign} toggleCombat={toggleCombat} removeMonster={removeMonster} />
        )}

        {activeTab === 'monsters' && (
          <TabBestiary
            searchTerm={searchTerm} setSearchTerm={setSearchTerm}
            handleSearch={handleSearch} isSearching={isSearching}
            searchResults={searchResults} setSelectedDetail={setSelectedDetail}
          />
        )}

        {activeTab === "stash" && (
          <TabStash campaign={campaign} removeFromStash={removeFromStash} />
        )}

        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          <TabGrimoireCompendium
            activeTab={activeTab} showItemCreator={showItemCreator} setShowItemCreator={setShowItemCreator}
            handleCreateCustomItem={handleCreateCustomItem} newItem={newItem} setNewItem={setNewItem}
            handleSearch={handleSearch} searchTerm={searchTerm} setSearchTerm={setSearchTerm}
            isSearching={isSearching} spellLevelFilter={spellLevelFilter} setSpellLevelFilter={setSpellLevelFilter}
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

      <div className={`fixed inset-y-0 right-0 z-50 transform transition-transform duration-300 md:relative md:transform-none md:flex ${logsOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}>
        <DMSidebarLogs
          logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog}
        />
        <button onClick={() => setLogsOpen(false)} className="md:hidden absolute top-4 left-4 text-white text-xl ml-[-40px] bg-slate-800 p-2 rounded-l-lg border-y border-l border-purple-900/50">
          ×
        </button>
      </div>

      {isActionPending && (
        <div className="fixed inset-0 z-[100] bg-black/20 flex items-center justify-center pointer-events-none">
          <div className="bg-slate-900/90 text-white font-bold p-4 rounded-xl border border-slate-700 animate-pulse shadow-lg">
            Requête MD en cours...
          </div>
        </div>
      )}
    </main>
  );
}