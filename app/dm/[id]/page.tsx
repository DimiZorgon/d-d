"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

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

  useEffect(() => {
    if (!id) return;
    fetchData();

    supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(30)
      .then(({data}) => setLogs(data || []));

    const channel = supabase.channel(`dm-view-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, () => fetchData())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, (payload) => setCampaign(payload.new))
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

  //  AUTOMATISATION DE L'INITIATIVE
  const toggleCombat = async () => {
    const isStarting = !campaign.in_combat;
    let newCombatState = campaign.combat_state || { turn_index: 0, combatants: [] };

    if (isStarting) {
      // 1. On prend les joueurs et on lance leur initiative
      const playerCombatants = characters.map(c => {
        const dexMod = Math.floor(((c.stats?.dex || 10) - 10) / 2);
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { id: c.id, name: c.name, initiative: init, is_monster: false, hp: c.hp?.current || 0, max_hp: c.hp?.max || 0, ac: c.armorClass || 10 };
      });

      // 2. On prend les monstres déjà sur le plateau et on lance leur initiative
      const monsterCombatants = (newCombatState.combatants || []).filter((c:any) => c.is_monster).map((m:any) => {
        const dexMod = m.stats?.dex ? Math.floor((m.stats.dex - 10) / 2) : 0;
        const init = Math.floor(Math.random() * 20) + 1 + dexMod;
        return { ...m, initiative: init };
      });

      // 3. On trie tout le monde du plus grand au plus petit
      const allCombatants = [...playerCombatants, ...monsterCombatants].sort((a, b) => b.initiative - a.initiative);
      newCombatState = { turn_index: 0, combatants: allCombatants };
      
      await supabase.from("campaign_logs").insert({ campaign_id: id, message: `⚔️ LE COMBAT COMMENCE ! L'initiative a été tirée.` });
    }

    setCampaign({ ...campaign, in_combat: isStarting, combat_state: newCombatState });
    await supabase.from("campaigns").update({ in_combat: isStarting, combat_state: newCombatState }).eq("id", id);
  };

  // PASSER AU TOUR SUIVANT
  const nextTurn = async () => {
    if (!campaign.combat_state || campaign.combat_state.combatants.length === 0) return;
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    
    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
    
    const activeFighter = newState.combatants[nextIndex];
    await supabase.from("campaign_logs").insert({ campaign_id: id, message: `🔔 C'est au tour de ${activeFighter.name} !` });
  };

  // MODIFIER LES PV D'UN MONSTRE SUR LE PLATEAU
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

  // SUPPRIMER UN MONSTRE MORT
  const removeMonster = async (monsterId: string) => {
    const newState = { ...campaign.combat_state };
    newState.combatants = newState.combatants.filter((c: any) => c.id !== monsterId);
    if (newState.turn_index >= newState.combatants.length) newState.turn_index = 0; // Sécurité index
    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
  };

  // ATTAQUE DU MONSTRE ET PASSAGE DE TOUR AUTO
  const handleMonsterAttack = async (action: any, monster: any) => {
    if (!dmTargetId) return alert("Veuillez d'abord cibler un joueur dans la timeline d'initiative en haut !");
    const targetChar = characters.find(c => c.id === dmTargetId);
    if (!targetChar) return alert("Cible invalide.");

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
      for(let i=0; i<diceCount; i++) dmg += Math.floor(Math.random() * (face || 4)) + 1;
      
      logMsg += roll === 20 ? `🎯 CRITIQUE ! Dégâts : ${dmg} 🩸` : `🩸 Touché ! Dégâts : ${dmg}.`;
      newHp = Math.max(0, newHp - dmg);
      
      // Mise à jour de la fiche du joueur ciblé
      setCharacters(prev => prev.map(c => c.id === targetChar.id ? { ...c, hp: { ...c.hp, current: newHp } } : c));
      await supabase.from("characters").update({ hp: { ...targetChar.hp, current: newHp } }).eq("id", targetChar.id);
    } else {
      logMsg += `🛡️ Raté ! (CA de ${targetChar.name} : ${targetAc})`;
    }

    // AUTO-PASSAGE DE TOUR
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const nextActor = campaign.combat_state.combatants[nextIndex];
    
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    // On met à jour les PV du joueur dans la Timeline pour afficher la tête de mort 💀
    newState.combatants = newState.combatants.map((c: any) => 
      c.id === targetChar.id ? { ...c, hp: newHp } : c
    );

    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", id);
    
    logMsg += ` 🔔 Fin du tour. C'est à ${nextActor.name} !`;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: logMsg });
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
    const { data } = await supabase.from(table).select('*').ilike('name', `%${searchTerm}%`).limit(30);
    if (data) setSearchResults(data);
    setIsSearching(false);
  };

  const handleDistributeLoot = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!selectedDetail) return;
    const isSpell = selectedDetail.level !== undefined;
    let finalItem = { ...selectedDetail };
    if (!isSpell) {
      try {
        const res = await fetch(`https://www.dnd5eapi.co/api/equipment/${selectedDetail.index}`);
        const details = await res.json();
        finalItem = {
          id: selectedDetail.id, name: selectedDetail.name, weight: details.weight || 0, isEquipped: false,
          equipmentCategory: details.equipment_category?.index, armorCategory: details.armor_category,
          armorClass: details.armor_class, description: details.desc || selectedDetail.description, damage: details.damage
        };
      } catch (err) {}
    }
    if (targetPlayerId === 'stash') {
      const newStash = [...(campaign.shared_inventory || []), finalItem];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', id);
      await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD a déposé [${finalItem.name}] dans le coffre de groupe.` });
    } else {
      const targetChar = characters.find(c => c.id === targetPlayerId);
      if (isSpell) {
        const newSpells = [...(targetChar.spells || []), finalItem];
        await supabase.from('characters').update({ spells: newSpells }).eq('id', targetPlayerId);
      } else {
        const newInv = [...(targetChar.inventory || []), finalItem];
        await supabase.from('characters').update({ inventory: newInv }).eq('id', targetPlayerId);
      }
    }
    setSelectedDetail(null);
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
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row h-screen overflow-hidden relative">
      
      {/* TIMELINE DU MD  */}
      {campaign?.in_combat && campaign?.combat_state?.combatants && (
        <div className="absolute top-0 left-0 right-80 z-40 bg-slate-900 border-b border-red-900 p-4 flex items-center gap-4 overflow-x-auto shadow-2xl">
          <button onClick={nextTurn} className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-6 rounded-lg shrink-0 shadow-[0_0_15px_rgba(220,38,38,0.5)]">
            TOUR SUIVANT ➔
          </button>
          
          <span className="text-red-500 font-black shrink-0 uppercase tracking-widest text-sm ml-4">Ciblez :</span>
          
          <div className="flex gap-3">
            {campaign.combat_state.combatants.map((c: any, i: number) => {
              const isCurrentActorTurn = i === campaign.combat_state.turn_index;
              const isTargeted = dmTargetId === c.id;
              
              return (
                <div 
                  key={c.id} 
                  onClick={() => !c.is_monster && setDmTargetId(c.id)}
                  className={`p-2 rounded-lg border min-w-[160px] transition-all duration-300 ${!c.is_monster ? 'cursor-pointer hover:border-red-400' : ''} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_10px_rgba(220,38,38,0.8)] scale-105' : ''} ${isCurrentActorTurn ? 'bg-slate-700 border-white font-bold shadow-[0_0_10px_rgba(255,255,255,0.3)]' : 'bg-slate-800 border-slate-700 opacity-75'}`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <p className={`font-bold text-sm truncate ${c.is_monster ? 'text-orange-400' : 'text-blue-400'}`} title={c.name}>
                      {isTargeted && '🎯 '} {c.name} {isCurrentActorTurn && '🔥'} {c.hp <= 0 && '💀'}
                    </p>
                    <span className="text-xs font-black bg-slate-950 px-1.5 py-0.5 rounded text-slate-400">{c.initiative}</span>
                  </div>
                  
                  {/* Si c'est un Monstre, on affiche ses contrôles */}
                  {c.is_monster && (
                    <div className="flex flex-col gap-1 mt-2">
                      <div className="flex justify-between items-center bg-slate-950 rounded px-1">
                        <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-500 font-black px-2 hover:bg-slate-800 rounded">-</button>
                        <span className={`text-xs font-mono font-bold ${c.hp <= 0 ? 'text-red-600' : 'text-white'}`}>{c.hp}/{c.max_hp}</span>
                        <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-500 font-black px-2 hover:bg-slate-800 rounded">+</button>
                        {c.hp <= 0 && <button onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="ml-2 text-xs text-slate-500 hover:text-red-500" title="Retirer du plateau">💀</button>}
                      </div>
                      
                      {/* BOUTONS D'ATTAQUE (Apparaissent uniquement si c'est le tour du monstre) */}
                      {isCurrentActorTurn && c.actions && (
                         <div className="flex flex-col gap-1 mt-1">
                           {c.actions.slice(0, 2).map((act: any, actIdx: number) => (
                             <button 
                               key={actIdx} 
                               onClick={(e) => { e.stopPropagation(); handleMonsterAttack(act, c); }}
                               className="bg-red-800 hover:bg-red-600 text-white text-[10px] font-bold py-1 px-1 rounded truncate w-full text-left"
                               title={act.desc}
                             >
                               ⚔️ {act.name}
                             </button>
                           ))}
                         </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* MODALES ET INTERFACES HABITUELLES */}
      {selectedDetail && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
          <div className="bg-slate-900 border-2 border-purple-600 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
            <h2 className="text-3xl font-black mb-2 text-purple-500">{selectedDetail.name}</h2>
            
            <div className="text-slate-300 text-sm max-h-48 overflow-y-auto custom-scrollbar mb-6">
              {selectedDetail.description?.map((d: string, i: number) => <p key={i} className="mb-2">{d}</p>)}
            </div>

            {selectedDetail.hit_points !== undefined && (
              <div className="text-sm text-slate-300 mt-4 space-y-2 border-t border-slate-700 pt-4">
                <div className="flex gap-4 font-mono text-red-400 mb-2">
                  <span>CA: {selectedDetail.armor_class?.[0]?.value || 10}</span>
                  <span>PV: {selectedDetail.hit_points}</span>
                </div>
                {selectedDetail.actions?.map((act: any, i: number) => (
                  <div key={i} className="bg-slate-800 p-2 rounded border border-slate-700">
                    <span className="font-bold text-white">{act.name}.</span> {act.desc}
                  </div>
                ))}
                <button onClick={() => handleSpawnMonster(selectedDetail)} className="w-full mt-6 bg-red-700 hover:bg-red-600 text-white font-black py-3 rounded-xl transition-colors shadow-lg">
                  👹 INVOQUER SUR LE PLATEAU
                </button>
              </div>
            )}

            {selectedDetail.hit_points === undefined && (
              <>
                {selectedDetail.cost && <p className="text-yellow-400 font-mono font-bold mb-4 bg-yellow-900/20 p-2 rounded w-fit border border-yellow-700/50">💰 Prix : {selectedDetail.cost.quantity} {selectedDetail.cost.unit}</p>}
                <form onSubmit={handleDistributeLoot} className="bg-slate-950 p-4 rounded-xl border border-slate-700">
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Distribuer à :</label>
                  <select value={targetPlayerId} onChange={e => setTargetPlayerId(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded p-3 mb-4 focus:outline-none focus:border-purple-500 text-white font-bold">
                    <option value="stash">📦 Coffre de Campagne (Groupe)</option>
                    {characters.map(c => <option key={c.id} value={c.id}>👤 {c.name}</option>)}
                  </select>
                  <button type="submit" className="w-full bg-purple-600 hover:bg-purple-500 text-white font-black py-3 rounded-lg transition-colors">DONNER LE BUTIN</button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* SIDEBAR NAVIGATION MD */}
      <nav className={`w-full md:w-64 bg-slate-900 border-r border-purple-900/30 p-4 flex flex-col gap-2 overflow-y-auto ${campaign?.in_combat ? 'pt-28' : ''}`}>
        <h2 className="text-xs font-black text-purple-500 uppercase tracking-widest mb-4">Maîtrise</h2>
        <button onClick={() => setActiveTab("campaign")} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "campaign" ? "bg-purple-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🏰 Table de Jeu</button>
        <button onClick={() => {setActiveTab("monsters"); setSearchResults([]);}} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "monsters" ? "bg-red-800 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>🐉 Bestiaire</button>
        <button onClick={() => {setActiveTab("compendium"); setSearchResults([]);}} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "compendium" ? "bg-amber-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>⚔️ Armurerie</button>
        <button onClick={() => {setActiveTab("grimoire"); setSearchResults([]);}} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "grimoire" ? "bg-fuchsia-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>📖 Grimoire</button>
        <button onClick={() => setActiveTab("stash")} className={`text-left px-4 py-2 rounded-lg font-bold transition-all ${activeTab === "stash" ? "bg-yellow-600 text-white shadow-lg" : "hover:bg-slate-800 text-slate-400"}`}>📦 Coffre</button>

        <h2 className="text-xs font-black text-slate-500 uppercase tracking-widest mt-8 mb-4">Joueurs</h2>
        {characters.map(char => (
          <button key={char.id} onClick={() => setActiveTab(char.id)} className={`text-left px-4 py-3 rounded-lg font-bold transition-all flex justify-between items-center ${activeTab === char.id ? "bg-red-900/40 border border-red-500 text-red-200" : "hover:bg-slate-800 text-slate-400"}`}>
            <span className="truncate">{char.name}</span>
            <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded">Niv {char.level}</span>
          </button>
        ))}
      </nav>

      {/* ZONE CENTRALE */}
      <section className={`flex-1 p-8 overflow-y-auto bg-slate-950 ${campaign?.in_combat ? 'pt-28' : ''}`}>
        
        {activeTab === "campaign" && (
          <div className="max-w-4xl">
            <header className="mb-12">
              <h1 className="text-5xl font-black text-white mb-2">{campaign?.name}</h1>
              <div className="flex items-center gap-6">
                <span className="text-purple-400 font-mono text-xl tracking-tighter">CODE: {campaign?.join_code}</span>
                <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${campaign?.in_combat ? 'bg-red-900/20 border-red-500 text-red-500' : 'bg-green-900/20 border-green-500 text-green-500'}`}>
                  <span className="text-xs font-bold uppercase">{campaign?.in_combat ? 'En Combat' : 'Exploration'}</span>
                </div>
              </div>
            </header>
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md">
              <h3 className="text-xl font-bold mb-6 text-purple-400">Contrôles du Maître</h3>
              <button onClick={toggleCombat} className={`w-full py-4 rounded-xl font-black text-xl transition-all shadow-xl ${campaign?.in_combat ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-red-600 hover:bg-red-500 text-white animate-bounce-slow'}`}>
                {campaign?.in_combat ? "🛑 ARRÊTER LE COMBAT (Fin de scène)" : "⚔️ LANCER L'INITIATIVE"}
              </button>
            </div>
          </div>
        )}

        {/* ... le reste (Bestiaire, Coffre, Armurerie, Joueur) est identique à avant ... */}
        {activeTab === 'monsters' && (
          <div className="max-w-4xl animate-in fade-in">
            <h1 className="text-4xl font-black mb-8 border-b pb-4 text-red-500 border-red-900/50">Le Bestiaire</h1>
            <form onSubmit={handleSearch} className="flex gap-2 mb-8">
              <input type="text" placeholder="Rechercher un monstre (ex: Goblin...)" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 focus:outline-none focus:border-red-500" />
              <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-red-700 hover:bg-red-600 text-white">Traquer</button>
            </form>
            <div className="flex flex-col gap-4">
              {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400">Aucun monstre trouvé.</p>}
              {searchResults.map((res) => (
                <div key={res.id} onClick={() => setSelectedDetail(res)} className="bg-slate-900 p-4 rounded-lg border border-slate-800 flex justify-between items-center cursor-pointer hover:border-red-500 transition-colors group">
                  <div>
                    <h3 className="text-lg font-bold text-red-400 group-hover:text-red-300">{res.name}</h3>
                    <p className="text-xs text-slate-500">{res.size} {res.type} • CR {res.challenge_rating} • {res.hit_points} PV</p>
                  </div>
                  <span className="text-red-600 font-bold text-sm">Examiner ➔</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "stash" && (
          <div className="max-w-4xl animate-in fade-in">
            <h1 className="text-4xl font-black text-yellow-500 mb-8 border-b border-yellow-900/50 pb-4">Coffre de Campagne</h1>
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
              <div className="flex flex-col gap-2">
                {campaign?.shared_inventory?.length === 0 && <p className="italic text-slate-600">Le coffre est vide.</p>}
                {campaign?.shared_inventory?.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-slate-800 p-3 rounded-lg border border-slate-700">
                    <span className="font-bold text-yellow-400">{item.name}</span>
                    <button onClick={() => removeFromStash(idx)} className="text-red-500 hover:text-red-400 font-bold px-2">X</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          <div className="max-w-4xl animate-in fade-in">
            <h1 className={`text-4xl font-black mb-8 border-b pb-4 ${activeTab === 'compendium' ? 'text-amber-500 border-amber-900/50' : 'text-fuchsia-500 border-fuchsia-900/50'}`}>
              {activeTab === 'compendium' ? "Armurerie du Monde" : "Bibliothèque des Arcanes"}
            </h1>
            <form onSubmit={handleSearch} className="flex gap-2 mb-8">
              <input type="text" placeholder="Rechercher pour distribuer..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 focus:outline-none focus:border-purple-500" />
              <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-purple-600 hover:bg-purple-500 text-white">Chercher</button>
            </form>
            <div className="flex flex-col gap-4">
              {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400">Aucun résultat.</p>}
              {searchResults.map((res) => (
                <div key={res.id} onClick={() => setSelectedDetail(res)} className="bg-slate-900 p-4 rounded-lg border border-slate-800 flex justify-between items-center cursor-pointer hover:border-purple-500 transition-colors group">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-slate-300 group-hover:text-white">{res.name}</h3>
                    <div className="text-xs font-mono text-slate-500 mt-1 flex gap-3">
                      {activeTab === 'compendium' ? (
                        <><span>⚖️ {res.weight || 0} lb</span>{res.cost && <span className="text-yellow-500">💰 {res.cost.quantity} {res.cost.unit}</span>}</>
                      ) : (
                        <span>Niveau: {res.level} | {res.casting_time}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 mt-2 line-clamp-1 italic pr-4">{res.description?.[0]}</div>
                  </div>
                  <span className="text-purple-500 font-bold text-sm shrink-0">Distribuer ➔</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeChar && (
          <div className="max-w-4xl">
            <header className="flex justify-between items-center mb-8 border-b border-slate-800 pb-6">
              <div>
                <h1 className="text-4xl font-black text-red-500">{activeChar.name}</h1>
                <p className="text-slate-400">{activeChar.race} • {activeChar.class} • Niveau {activeChar.level}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 uppercase font-black">Expérience</p>
                <div className="flex items-center gap-3">
                  <button onClick={() => updateCharacterStat(activeChar.id, { xp: Math.max(0, activeChar.xp - 10) })} className="bg-slate-800 p-1 rounded">-</button>
                  <span className="text-2xl font-mono font-bold text-blue-400">{activeChar.xp}</span>
                  <button onClick={() => updateCharacterStat(activeChar.id, { xp: activeChar.xp + 10 })} className="bg-slate-800 p-1 rounded">+</button>
                </div>
              </div>
            </header>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">❤️ Points de Vie</h3>
                <div className="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-slate-800 mb-4">
                  <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.max(0, activeChar.hp.current - 1) } })} className="w-12 h-12 bg-red-900/40 text-red-500 rounded-lg text-2xl font-black">-</button>
                  <div className="text-center">
                    <span className="text-4xl font-mono font-black text-white">{activeChar.hp?.current || 0}</span>
                    <span className="text-slate-600 text-xl ml-2">/ {activeChar.hp?.max || 0}</span>
                  </div>
                  <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.min(activeChar.hp.max, activeChar.hp.current + 1) } })} className="w-12 h-12 bg-green-900/40 text-green-500 rounded-lg text-2xl font-black">+</button>
                </div>
              </div>

              {/* MD PEUT RETIRER DES OBJETS AU JOUEUR */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl md:col-span-2">
                <div className="flex gap-4">
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-amber-500 mb-2 uppercase">Sac à dos</h3>
                    <div className="flex flex-col gap-1">
                      {activeChar.inventory?.length === 0 && <p className="text-xs italic text-slate-600">Vide</p>}
                      {activeChar.inventory?.map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center bg-slate-800 px-2 py-1.5 rounded text-xs">
                          <span>{item.name}</span>
                          <button onClick={() => removePlayerItem(activeChar.id, idx, 'inventory')} className="text-red-500 font-bold px-1">X</button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-purple-400 mb-2 uppercase">Grimoire</h3>
                    <div className="flex flex-col gap-1">
                      {activeChar.spells?.length === 0 && <p className="text-xs italic text-slate-600">Vide</p>}
                      {activeChar.spells?.map((spell: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center bg-slate-800 px-2 py-1.5 rounded text-xs">
                          <span>{spell.name}</span>
                          <button onClick={() => removePlayerItem(activeChar.id, idx, 'spells')} className="text-red-500 font-bold px-1">X</button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* JOURNAL LATÉRAL DU MD */}
      <aside className="w-full md:w-80 bg-slate-900 border-l border-purple-900/30 p-6 flex flex-col h-full z-50 relative">
        <h2 className="text-xl font-black text-purple-500 mb-4 uppercase tracking-widest border-b border-purple-900/30 pb-2">Journal de Table</h2>
        <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-2 custom-scrollbar mb-4">
          {logs.map((log, i) => (
            <div key={log.id} className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-purple-900/40 border border-purple-500/30 text-purple-200' : 'bg-slate-800 text-slate-400'}`}>
              {log.message}
            </div>
          ))}
        </div>
        <form onSubmit={handleSendLog} className="flex gap-2">
          <input type="text" value={dmMessage} onChange={e => setDmMessage(e.target.value)} placeholder="Message au groupe..." className="flex-1 bg-slate-950 border border-slate-700 rounded p-2 text-sm focus:outline-none focus:border-purple-500" />
          <button type="submit" className="bg-purple-700 hover:bg-purple-600 px-3 rounded font-bold text-sm">Envoyer</button>
        </form>
      </aside>
    </main>
  );
}