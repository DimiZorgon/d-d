"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { CONDITIONS_DB } from "../../../lib/conditionEngine";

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
  
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  const [spellLevelFilter, setSpellLevelFilter] = useState<string>("");
  const [spellClassFilter, setSpellClassFilter] = useState<string>("");

  const [selectedDetail, setSelectedDetail] = useState<any>(null);

  const [dmTargetId, setDmTargetId] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  const [transactionMode, setTransactionMode] = useState<'give'|'sell'>('give');
  const [customPrice, setCustomPrice] = useState(0);
  const [targetPlayerId, setTargetPlayerId] = useState<string>('stash');
  const [showItemCreator, setShowItemCreator] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', price: 0, weight: 0, damage: '', description: '' });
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

      const { data: logData } = await supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(50);
      if (logData) setLogs(logData.reverse());

      setLoading(false);
    };
    fetchAll();

    const campSub = supabase.channel(`camp_${id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${id}` }, (payload) => {
      setCampaign(payload.new);
    }).subscribe();

    const charSub = supabase.channel(`chars_${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${id}` }, async () => {
      const { data } = await supabase.from("characters").select("*").eq("campaign_id", id);
      if (data) setCharacters(data);
    }).subscribe();

    const logSub = supabase.channel(`logs_${id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_logs', filter: `campaign_id=eq.${id}` }, (payload) => {
      setLogs((prev) => [...prev, payload.new].slice(-50));
    }).subscribe();

    return () => { supabase.removeChannel(campSub); supabase.removeChannel(charSub); supabase.removeChannel(logSub); };
  }, [id, router]);

  useEffect(() => {
    if (activeTab !== 'grimoire') return;
    const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
    handleSearch(fakeEvent, 'spells');
  }, [spellLevelFilter, spellClassFilter]);

  const toggleCombat = async () => {
    setIsActionPending(true);
    const inCombat = !campaign?.in_combat;
    let combatState = campaign?.combat_state || { combatants: [], turn_index: 0, round: 1 };
    
    if (inCombat) {
      const playerCombatants = characters.filter(c => !c.is_absent).map(c => ({ 
          id: c.id, name: c.name, initiative: Math.floor(Math.random() * 20) + 1 + Math.floor(((c.stats?.dex || 10) - 10) / 2), is_monster: false, 
          hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10, active_conditions: [] 
      }));
      const allCombatants = [...playerCombatants, ...combatState.combatants.filter((c: any) => c.is_monster)].sort((a, b) => b.initiative - a.initiative);
      combatState = { combatants: allCombatants, turn_index: 0, round: 1 };
    } else {
      const survivingMonsters = combatState.combatants.filter((c: any) => c.is_monster && c.hp > 0);
      combatState = { combatants: survivingMonsters, turn_index: 0, round: 1 };
    }
    await supabase.from("campaigns").update({ in_combat: inCombat, combat_state: combatState }).eq("id", id);
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 Le MD a ${inCombat ? 'LANCÉ LE COMBAT (Round 1) ⚔️' : 'TERMINÉ LE COMBAT 🕊️'}` });
    setIsActionPending(false);
  };

  const handleSpawnMonster = async (monsterInfo: any) => {
    setIsActionPending(true);
    const mData = monsterInfo;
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
      stats: mData.stats,
      active_conditions: []
    };
    
    const newCombatants = [...(campaign?.combat_state?.combatants || []), newMonster].sort((a, b) => b.initiative - a.initiative);
    await supabase.from('campaigns').update({ combat_state: { ...campaign?.combat_state, combatants: newCombatants } }).eq('id', id);
    
    setSelectedDetail(null);
    setIsActionPending(false);
  };

  const updateMonsterHp = async (combatantId: string, delta: number) => {
    if (!campaign?.combat_state) return;
    const updated = campaign.combat_state.combatants.map((c: any) => 
      c.id === combatantId ? { ...c, hp: Math.max(0, c.hp + delta) } : c
    );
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

  const handleSendLog = async () => {
    if (!dmMessage.trim()) return;
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `👑 MD: ${dmMessage}` });
    setDmMessage("");
  };

  const openMonsterDetail = (combatant: any) => {
    setSelectedDetail(combatant);
  };

  const handleSearch = async (e: React.FormEvent, table: string) => {
    e.preventDefault();
    
    const hasSearchText = searchTerm.trim() !== "";
    const hasLevelFilter = spellLevelFilter !== "" && spellLevelFilter !== "all";
    const hasClassFilter = spellClassFilter !== "" && spellClassFilter !== "all";

    if (!hasSearchText && !hasLevelFilter && !hasClassFilter) return;
    
    setIsSearching(true);
    let query = supabase.from(table).select("*");
    
    if (hasSearchText) query = query.ilike('name', `%${searchTerm}%`);

    if (table === 'spells') {
      if (hasLevelFilter) query = query.eq('level', parseInt(spellLevelFilter));
      if (hasClassFilter) query = query.filter('classes', 'cs', `["${spellClassFilter}"]`);
    }
    
    const { data } = await query.limit(50);
    setSearchResults(data || []);
    setIsSearching(false);
  };

  const handleDistributeLoot = async (item: any) => {
    if (targetPlayerId === 'stash') {
      const newStash = [...(campaign.shared_inventory || []), { ...item, id: `stash-${Date.now()}` }];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 Le MD a ajouté [${item.name}] au coffre de groupe.` });
    } else {
      const char = characters.find(c => c.id === targetPlayerId);
      if (!char) return;
      if (transactionMode === 'sell') {
         if ((char.currency?.po || 0) < customPrice) return alert(`${char.name} n'a pas assez d'or !`);
         const newCurrency = { ...char.currency, po: char.currency.po - customPrice };
         const newInventory = [...(char.inventory || []), { ...item, id: `item-${Date.now()}` }];
         await supabase.from('characters').update({ currency: newCurrency, inventory: newInventory }).eq('id', targetPlayerId);
         await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🛒 ${char.name} a acheté [${item.name}] pour ${customPrice} po.` });
      } else {
         const isSpell = item.level !== undefined;
         if (isSpell) {
            const newSpells = [...(char.spells || []), { ...item, id: `spell-${Date.now()}` }];
            await supabase.from('characters').update({ spells: newSpells }).eq('id', targetPlayerId);
            await supabase.from('campaign_logs').insert({ campaign_id: id, message: `📖 ${char.name} a appris le sort [${item.name}].` });
         } else {
            const newInventory = [...(char.inventory || []), { ...item, id: `item-${Date.now()}` }];
            await supabase.from('characters').update({ inventory: newInventory }).eq('id', targetPlayerId);
            await supabase.from('campaign_logs').insert({ campaign_id: id, message: `🎁 Le MD a donné [${item.name}] à ${char.name}.` });
         }
      }
    }
    setSelectedDetail(null);
  };

  const handleMonsterAttack = async (action: any, monster: any) => {
    // VÉRIFICATION DU TOUR 
    if (campaign?.in_combat) {
      const currentActor = campaign.combat_state.combatants[campaign.combat_state.turn_index];
      if (currentActor?.id !== monster.id) {
        return alert(`Ce n'est pas le tour de ${monster.name} !`);
      }
    }

    if (!dmTargetId) return alert("Ciblez un joueur dans la timeline d'abord !");
    const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === dmTargetId);
    if (!target) return;

    let logMsg = `⚔️ ${monster.name} utilise [${action.name}] sur ${target.name}. `;
    let updatedCombatants = [...(campaign?.combat_state?.combatants || [])];
    
    const attackMatch = action.desc.match(/([+-]\d+)\s+to\s+hit/i);
    
    if (attackMatch) {
      const bonus = parseInt(attackMatch[1]);
      const roll = Math.floor(Math.random() * 20) + 1;
      const total = roll + bonus;
      logMsg += `Jet: ${roll}${bonus >= 0 ? '+' : ''}${bonus} = ${total}. `;
      
      const isHit = roll === 20 || total >= (target.ac || 10);
      const isCrit = roll === 20;

      if (isHit) {
        const dmgMatch = action.desc.match(/\(([\d]+)d([\d]+)\s*([+-]\s*[\d]+)?\)/i);
        let damage = 0;

        if (dmgMatch) {
          const diceCount = parseInt(dmgMatch[1]) * (isCrit ? 2 : 1);
          const face = parseInt(dmgMatch[2]);
          const modifierStr = dmgMatch[3] ? dmgMatch[3].replace(/\s+/g, '') : "+0";
          const modifier = parseInt(modifierStr);

          for(let i = 0; i < diceCount; i++) {
            damage += Math.floor(Math.random() * face) + 1;
          }
          damage = Math.max(0, damage + modifier);
        } else {
          const flatDmgMatch = action.desc.match(/Hit:\s*(\d+)/i);
          if (flatDmgMatch) {
            damage = parseInt(flatDmgMatch[1]) * (isCrit ? 2 : 1);
          } else {
            damage = 1; 
          }
        }

        logMsg += isCrit ? `🎯 CRITIQUE ! Dégâts : ${damage} 🩸.` : `🎯 Touché ! Dégâts : ${damage} 🩸.`;

        // Appliquer les dégâts
        updatedCombatants = updatedCombatants.map((c: any) => {
          if (c.id === target.id) {
            if (c.is_monster) {
              return { ...c, hp: Math.max(0, c.hp - damage) };
            } else {
              return { ...c, hp: { ...c.hp, current: Math.max(0, (c.hp?.current || 0) - damage) } };
            }
          }
          return c;
        });

        // Mise à jour de la fiche du Joueur
        if (!target.is_monster) {
          const { data: charData } = await supabase.from('characters').select('hp').eq('id', target.id).single();
          if (charData) {
            await supabase.from('characters').update({ hp: { ...charData.hp, current: Math.max(0, charData.hp.current - damage) } }).eq('id', target.id);
          }
        }

      } else {
         logMsg += `🛡️ Raté ! (CA: ${target.ac || 10}).`;
      }
    } else {
       logMsg += `⚡ Utilise sa capacité. (Les cibles doivent faire un jet de Sauvegarde).`;
    }
    
    // PASSAGE AU TOUR SUIVANT AUTOMATIQUE POUR LE MD
    let newTurnIndex = campaign.combat_state.turn_index;
    let currentRound = campaign.combat_state.round || 1;

    if (campaign?.in_combat && updatedCombatants.length > 0) {
      newTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
      if (newTurnIndex === 0) currentRound++;
      logMsg += ` 🔔 C'est à ${updatedCombatants[newTurnIndex].name}.`;
    }

    // Sauvegarde finale en BDD avec le nouveau tour
    await supabase.from("campaigns").update({ 
      combat_state: { ...campaign.combat_state, combatants: updatedCombatants, turn_index: newTurnIndex, round: currentRound } 
    }).eq("id", id);
    setCampaign({ ...campaign, combat_state: { ...campaign.combat_state, combatants: updatedCombatants, turn_index: newTurnIndex, round: currentRound } });

    await supabase.from("campaign_logs").insert({ campaign_id: id, message: logMsg });
  };


  const togglePlayerAbsence = async (charId: string, currentStatus: boolean) => {
    await supabase.from('characters').update({ is_absent: !currentStatus }).eq('id', charId);
  };
  
  // RESTAURATION: Exclure un joueur (Simple et fonctionnel)
  const removePlayer = async (charId: string) => {
    if(window.confirm("Bannir ce joueur de la campagne ?")) {
       await supabase.from('characters').update({ campaign_id: null }).eq('id', charId);
    }
  };

  // RESTAURATION: Boutons XP
  const handleAddXP = async (charId: string, amount: number) => {
    const char = characters.find(c => c.id === charId);
    if (char) {
      const newXp = (char.xp || 0) + amount;
      await supabase.from('characters').update({ xp: newXp }).eq('id', charId);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `✨ ${char.name} reçoit ${amount} XP.` });
    }
  };

  // RESTAURATION: Boutons Pièces
  const handleAddCurrency = async (charId: string, coinType: string, amount: number) => {
    const char = characters.find(c => c.id === charId);
    if (char) {
      const newCurrency = { ...char.currency, [coinType]: (char.currency[coinType] || 0) + amount };
      await supabase.from('characters').update({ currency: newCurrency }).eq('id', charId);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `💰 ${char.name} reçoit ${amount} ${coinType.toUpperCase()}.` });
    }
  };

  // RESTAURATION: Boutons PV et caractéristiques
  const updateCharacterStat = async (charId: string, field: string, value: any) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    
    if (field.includes('.')) {
      const [parent, child] = field.split('.');
      const updatedParent = { ...char[parent], [child]: value };
      await supabase.from('characters').update({ [parent]: updatedParent }).eq('id', charId);
    } else {
      await supabase.from('characters').update({ [field]: value }).eq('id', charId);
    }
  };

  const removePlayerItem = async (charId: string, itemId: string) => {
    const char = characters.find(c => c.id === charId);
    if (char && char.inventory) {
      const newInv = char.inventory.filter((i:any) => i.id !== itemId);
      await supabase.from('characters').update({ inventory: newInv }).eq('id', charId);
    }
  };

  const handleAddConditionToCombatant = async (combatantId: string, conditionId: string) => {
    const def = CONDITIONS_DB[conditionId];
    if (!def || !campaign?.combat_state) return;

    const currentRound = campaign.combat_state.round || 1;
    const newCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };

    const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
      if (c.id === combatantId) {
        const existing = c.active_conditions || [];
        return { ...c, active_conditions: [...existing, newCondition] };
      }
      return c;
    });

    const newCombatState = { ...campaign.combat_state, combatants: updatedCombatants };
    setCampaign({ ...campaign, combat_state: newCombatState });
    await supabase.from('campaigns').update({ combat_state: newCombatState }).eq('id', id);
  };

  const handleRemoveConditionFromCombatant = async (combatantId: string, conditionIndex: number) => {
    if (!campaign?.combat_state) return;

    const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
      if (c.id === combatantId) {
        const filtered = (c.active_conditions || []).filter((_: any, i: number) => i !== conditionIndex);
        return { ...c, active_conditions: filtered };
      }
      return c;
    });

    const newCombatState = { ...campaign.combat_state, combatants: updatedCombatants };
    setCampaign({ ...campaign, combat_state: newCombatState });
    await supabase.from('campaigns').update({ combat_state: newCombatState }).eq('id', id);
  };

  const handleCreateCustomItem = async (e: React.FormEvent) => {
  e.preventDefault();

  const { error } = await supabase.from('items').insert({
    index: `custom-${Date.now()}`,
    name: newItem.name,
    weight: newItem.weight || null,
    cost: newItem.price ? { quantity: newItem.price, unit: 'gp' } : null,
    equipment_category: { index: 'custom', name: 'Custom', url: '' },
    damage: null,
    properties: [],
    description: [
      ...(newItem.description ? [newItem.description] : []),
      ...(newItem.damage ? [`Soin : ${newItem.damage}`] : []),
    ],
  });

  if (error) {
    alert("Erreur lors de la création : " + error.message);
  } else {
    alert(`⚒️ "${newItem.name}" a été forgé avec succès !`);
    setNewItem({ name: '', price: 0, weight: 0, damage: '', description: '' });
    setShowItemCreator(false);
  }
};

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-purple-500 font-black text-2xl animate-pulse">Chargement du Donjon...</div>;

  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex overflow-hidden font-sans selection:bg-purple-500/30 relative">
      
      {/* RESTAURATION : Menu de gauche classique */}
      <div className={`fixed inset-y-0 left-0 z-50 h-full w-64 bg-slate-900 shadow-2xl border-r border-slate-800 transform transition-transform duration-300 ease-in-out ${isNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <DMSidebarNav campaign={campaign} activeTab={activeTab} setActiveTab={setActiveTab} setSearchResults={setSearchResults} characters={characters} />
      </div>

      {/* RESTAURATION : Le centre qui est décalé par les menus (ml-64 pour la gauche, mr-80 pour la droite) */}
      <section className={`flex-1 p-4 md:p-8 overflow-y-auto flex flex-col h-full w-full transition-all duration-300 ${isNavOpen ? 'md:ml-64' : ''} ${logsOpen ? 'md:mr-80' : ''}`}>
        
        <header className="flex justify-between items-center mb-6 bg-slate-900/50 p-2 rounded-xl border border-slate-800 shrink-0">
          <div className="flex gap-2">
            <button onClick={() => setIsNavOpen(!isNavOpen)} className="bg-slate-800 text-slate-300 px-4 py-2 rounded-lg font-bold">
              ☰ {isNavOpen ? 'Fermer' : 'Menu'}
            </button>
            <a href="/dashboard" className="md:hidden bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-lg font-bold transition-colors">🏠 Auberge</a>
          </div>
          <button onClick={() => setLogsOpen(!logsOpen)} className="bg-purple-900/50 text-purple-300 px-4 py-2 rounded-lg font-bold">📜 Journal</button>
        </header>

        {activeTab === 'campaign' && (
           <TabCampaign 
             campaign={campaign} 
             characters={characters} 
             toggleCombat={toggleCombat} 
             isActionPending={isActionPending} 
             dmTargetId={dmTargetId} 
             setDmTargetId={setDmTargetId} 
             nextTurn={nextTurn} 
             updateMonsterHp={updateMonsterHp} 
             removeMonster={removeMonster} 
             handleMonsterAttack={handleMonsterAttack} 
             openMonsterDetail={openMonsterDetail} 
           />
        )}
        {activeTab === 'monsters' && <TabBestiary searchTerm={searchTerm} setSearchTerm={setSearchTerm} handleSearch={(e:any)=>handleSearch(e,'monsters')} isSearching={isSearching} searchResults={searchResults} setSelectedDetail={setSelectedDetail} />}
        {activeTab === 'stash' && <TabStash campaign={campaign} campaign_id={id} setCampaign={setCampaign} characters={characters} />}
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
  <TabGrimoireCompendium 
    activeTab={activeTab} 
    searchTerm={searchTerm}
    setSearchTerm={setSearchTerm}
    handleSearch={(e:any) => handleSearch(e, activeTab === 'grimoire' ? 'spells' : 'items')}
    isSearching={isSearching}
    searchResults={searchResults}
    setSelectedDetail={setSelectedDetail}
    spellLevelFilter={spellLevelFilter}
    setSpellLevelFilter={setSpellLevelFilter}
    spellClassFilter={spellClassFilter}
    setSpellClassFilter={setSpellClassFilter}
    showItemCreator={showItemCreator}     
    setShowItemCreator={setShowItemCreator}   
    handleCreateCustomItem={handleCreateCustomItem} 
    newItem={newItem}                         
    setNewItem={setNewItem}                  
  />
)}       
        {activeChar && <TabPlayer activeChar={activeChar} togglePlayerAbsence={togglePlayerAbsence} removePlayer={removePlayer} handleAddXP={handleAddXP} handleAddCurrency={handleAddCurrency} updateCharacterStat={updateCharacterStat} removePlayerItem={removePlayerItem} />}
        {activeTab === 'map' && <MapTab campaign={campaign} id={id} />}
      </section>

      {/* Menu de Droite (Le Journal) */}
      <div className={`fixed inset-y-0 right-0 z-50 h-full transition-transform w-full md:w-80 ${logsOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <DMSidebarLogs logs={logs} dmMessage={dmMessage} setDmMessage={setDmMessage} handleSendLog={handleSendLog} />
      </div>

      <DMItemDetailModal 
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