"use client";

import { useEffect, useState } from "react";
import { useCharacterStore, Currency } from "../../lib/characterStore";
import { calculateModifier, calculateProficiencyBonus, RollCondition, rollD20Condition, rollDice, calculateArmorClass } from "../../lib/dndMath";
import { supabase } from "../../lib/supabaseClient";

type Tab = 'fiche' | 'competences' | 'compendium' | 'grimoire' | 'stash';

const SKILLS = [
  { name: "Acrobaties", stat: "dex" }, { name: "Arcanes", stat: "int" },
  { name: "Athlétisme", stat: "str" }, { name: "Discrétion", stat: "dex" },
  { name: "Dressage", stat: "wis" }, { name: "Escamotage", stat: "dex" },
  { name: "Histoire", stat: "int" }, { name: "Intimidation", stat: "cha" },
  { name: "Investigation", stat: "int" }, { name: "Médecine", stat: "wis" },
  { name: "Nature", stat: "int" }, { name: "Perception", stat: "wis" },
  { name: "Perspicacité", stat: "wis" }, { name: "Persuasion", stat: "cha" },
  { name: "Religion", stat: "int" }, { name: "Représentation", stat: "cha" },
  { name: "Survie", stat: "wis" }, { name: "Tromperie", stat: "cha" }
];

export default function Play() {
  const { 
    id, campaign_id, name, level, hp, hitDice, stats, diceLogs, inventory, spells, currency, xp, spellSlots, 
    class: characterClass,
    takeDamage, heal, setStat, addDiceLog, shortRest, longRest, setXP,
    addItem, removeItem, toggleEquip, addSpell, removeSpell, updateCurrency, castSpell, loadCharacter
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
  
  // ÉTATS DE COMBAT DU JOUEUR
  const [targetId, setTargetId] = useState<string | null>(null);
  const [hasAttacked, setHasAttacked] = useState(false);

  // RÉINITIALISATION DE L'ATTAQUE À CHAQUE NOUVEAU TOUR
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

  const totalWeight = inventory.reduce((sum, item) => sum + (item.weight || 0), 0);
  const proficiencyBonus = calculateProficiencyBonus(level);
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const armorClass = calculateArmorClass(safeStats.dex, inventory.filter(i => i.isEquipped));

  // VÉRIFICATION DU TOUR ACTUEL
  const activeCombatant = campaign?.combat_state?.combatants?.[campaign?.combat_state?.turn_index];
  const isMyTurn = campaign?.in_combat && activeCombatant?.id === id;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    let query = supabase.from(activeTab === 'compendium' ? 'items' : 'spells').select('*').ilike('name', `%${searchTerm}%`).limit(30);
    if (activeTab === 'grimoire' && characterClass) query = query.contains('classes', JSON.stringify([characterClass]));
    const { data } = await query;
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

  // FIN DE TOUR
  const handleEndTurn = async () => {
    if (!campaign?.combat_state || !campaign_id) return;
    const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
    const newState = { ...campaign.combat_state, turn_index: nextIndex };
    const nextActor = newState.combatants[nextIndex];

    setCampaign({ ...campaign, combat_state: newState });
    await supabase.from("campaigns").update({ combat_state: newState }).eq("id", campaign_id);
    await supabase.from("campaign_logs").insert({ campaign_id, message: `🔔 Fin du tour de ${name}. C'est au tour de ${nextActor.name} !` });
  };

  // ATTAQUE ET PASSAGE DE TOUR AUTO
  const handleWeaponAttack = async (weapon: any) => {
    if (hp?.current <= 0) return alert("💀 Vous êtes inconscient et ne pouvez pas agir !");
    if (!isMyTurn) return alert("Ce n'est pas votre tour !");
    if (hasAttacked) return alert("Vous avez déjà attaqué ce tour ! Appuyez sur FIN DE TOUR.");
    if (!targetId) return alert("Veuillez cibler un ennemi dans la file d'initiative en haut !");
    
    const target = campaign.combat_state.combatants.find((c: any) => c.id === targetId);
    if (!target) return alert("Cible introuvable.");

    const isFinesseOrRanged = weapon.name.toLowerCase().match(/arc|arbalète|dague|rapière|finesse/);
    const statToUse = isFinesseOrRanged ? Math.max(safeStats.str, safeStats.dex) : safeStats.str;
    const mod = calculateModifier(statToUse);

    const { baseRoll, logDetail } = rollD20Condition(rollCondition);
    setRollCondition('normal');
    const totalHit = baseRoll + mod + proficiencyBonus;

    let logMsg = `⚔️ ${name} attaque ${target.name} avec ${weapon.name} : Jet(${logDetail}) + ${mod} + ${proficiencyBonus} = ${totalHit}. `;
    let damage = 0;

    // Calcul du tour suivant (Auto-Pass)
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
  };

  return (
    <main className="min-h-screen bg-slate-900 text-slate-200 p-4 md:p-8 flex flex-col md:flex-row gap-8 relative">
      
      {/* MODALE DE DÉTAILS */}
      {selectedDetail && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
          <div className="bg-slate-900 border-2 border-slate-600 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
            <h2 className={`text-3xl font-black mb-2 ${selectedDetail.level !== undefined ? 'text-purple-500' : 'text-amber-500'}`}>{selectedDetail.name}</h2>
            {selectedDetail.level !== undefined && (
              <div className="flex gap-2 text-xs font-mono text-purple-300 mb-4 bg-purple-900/30 p-2 rounded">
                <span>Niv {selectedDetail.level}</span> • <span>{selectedDetail.casting_time}</span> • <span>{selectedDetail.range}</span>
              </div>
            )}
            {selectedDetail.weight !== undefined && (
              <div className="flex gap-2 text-xs font-mono text-amber-300 mb-4 bg-amber-900/30 p-2 rounded">
                <span>{selectedDetail.weight} lb</span>
                {selectedDetail.damage?.damage_dice && <span> • ⚔️ {selectedDetail.damage.damage_dice} {selectedDetail.damage.damage_type?.name}</span>}
              </div>
            )}
            <div className="text-slate-300 text-sm max-h-64 overflow-y-auto pr-2 custom-scrollbar space-y-2 mt-4">
              {selectedDetail.description?.map((desc: string, i: number) => <p key={i}>{desc}</p>)}
            </div>
            {(activeTab === 'compendium' || activeTab === 'grimoire') && (
              campaign_id ? (
                <p className="mt-6 text-center text-slate-400 text-sm font-bold bg-slate-800 p-3 rounded-xl border border-slate-700">🔒 Seul le Maître du Donjon peut vous distribuer cet élément.</p>
              ) : (
                <button onClick={() => selectedDetail.level !== undefined ? handleAddSpellFromGrimoire(selectedDetail) : handleAddItemFromCompendium(selectedDetail)} className="w-full mt-6 bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-xl transition-colors">
                  Ajouter à la fiche
                </button>
              )
            )}
          </div>
        </div>
      )}

      <div className="flex-1 max-w-4xl flex flex-col gap-4">
        
        {/* TIMELINE CLIQUABLE & FIN DE TOUR */}
        {campaign_id && campaign?.in_combat && campaign?.combat_state?.combatants && (
          <div className="bg-slate-900 border border-red-900 p-4 rounded-xl shadow-2xl flex items-center justify-between gap-4 overflow-x-auto custom-scrollbar">
            <div className="flex items-center gap-4">
              <span className="text-red-500 font-black shrink-0 animate-pulse uppercase tracking-widest text-sm">⚔️ Ciblez :</span>
              <div className="flex gap-3">
                {campaign.combat_state.combatants.map((c: any, i: number) => {
                  const isMe = c.id === id;
                  const isCurrentActorTurn = i === campaign.combat_state.turn_index;
                  const isTargeted = targetId === c.id;
                  
                  return (
                    <div 
                      key={c.id} 
                      onClick={() => !isMe && setTargetId(c.id)}
                      className={`px-4 py-2 rounded-lg border whitespace-nowrap transition-all duration-300 ${!isMe ? 'cursor-pointer hover:border-red-400' : 'opacity-70'} ${isTargeted ? 'bg-red-900/80 border-red-500 ring-2 ring-red-500 shadow-[0_0_15px_rgba(220,38,38,0.8)] scale-105' : ''} ${isCurrentActorTurn ? 'font-bold' : ''} ${isMe ? 'bg-blue-900/50 border-blue-500 text-blue-200' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
                    >
                      {isTargeted && '🎯 '} {c.name} {isCurrentActorTurn && '🔥'} {c.hp <= 0 && '💀'}
                    </div>
                  )
                })}
              </div>
            </div>
            
            {/* BOUTON FIN DE TOUR (Apparaît si c'est le tour du joueur) */}
            {isMyTurn && (
              <button onClick={handleEndTurn} className="bg-yellow-500 hover:bg-yellow-400 text-black font-black px-6 py-2 rounded-lg shrink-0 shadow-[0_0_15px_rgba(234,179,8,0.6)] transition-all transform hover:scale-105">
                FIN DE TOUR
              </button>
            )}
          </div>
        )}

        <nav className="flex gap-2 bg-slate-800 p-2 rounded-xl shadow border border-slate-700 overflow-x-auto custom-scrollbar">
          <button onClick={() => {setActiveTab('fiche'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'fiche' ? 'bg-blue-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>Fiche</button>
          <button onClick={() => {setActiveTab('competences'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'competences' ? 'bg-emerald-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>Compétences</button>
          <button onClick={() => {setActiveTab('compendium'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'compendium' ? 'bg-amber-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>Armurerie</button>
          <button onClick={() => {setActiveTab('grimoire'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'grimoire' ? 'bg-purple-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>Grimoire</button>
          {campaign_id && <button onClick={() => {setActiveTab('stash'); setSearchResults([]);}} className={`px-4 py-2 rounded-lg font-bold transition-colors whitespace-nowrap ${activeTab === 'stash' ? 'bg-yellow-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}>📦 Coffre</button>}
        </nav>

        {activeTab === 'fiche' && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
            <header className="border-b border-slate-600 pb-4 mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
              <div>
                <h1 className="text-3xl font-bold text-red-500">{name}</h1>
                <div className="flex items-center gap-4 mt-1">
                  <p className="text-slate-400 font-bold">{characterClass} - Niv {level}</p>
                  <p className="text-blue-400 font-mono bg-blue-900/30 px-2 py-0.5 rounded border border-blue-800/50">XP: {xp}</p>
                </div>
              </div>

              <div className="flex bg-slate-900/80 rounded-lg border border-slate-700 p-2 gap-3 shadow-inner relative">
                {campaign_id && <div className="absolute -top-3 -right-2 bg-slate-800 border border-slate-600 rounded-full p-1 text-[10px]" title="Géré par le MD">🔒</div>}
                {(['pc', 'pa', 'pe', 'po', 'pp'] as (keyof Currency)[]).map((coin) => (
                  <div key={coin} className="flex flex-col items-center">
                    <span className={`text-[10px] font-black uppercase ${coin==='po'?'text-yellow-400':coin==='pp'?'text-slate-100':coin==='pa'?'text-slate-300':coin==='pe'?'text-blue-200':'text-orange-400'}`}>{coin}</span>
                    {campaign_id ? (
                      <span className="w-10 text-center font-mono text-sm text-slate-300 py-0.5">{currency?.[coin] || 0}</span>
                    ) : (
                      <input type="number" value={currency?.[coin] || 0} onChange={(e) => updateCurrency(coin, Number(e.target.value))} className="w-10 bg-transparent text-center font-mono text-sm focus:outline-none focus:bg-slate-700 rounded" />
                    )}
                  </div>
                ))}
              </div>
            </header>

            <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-700 p-4 rounded-lg flex flex-col justify-between relative">
                {campaign_id && <div className="absolute top-2 right-2 text-slate-400 text-xs" title="Géré par le MD">🔒</div>}
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-xl font-bold">Points de Vie</h2>
                  <p className={`text-3xl font-mono ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
                    {hp?.current || 0} <span className="text-lg text-slate-400">/ {hp?.max || 0}</span>
                  </p>
                </div>
                {!campaign_id && (
                  <div className="flex gap-2 w-full">
                    <button onClick={() => takeDamage(1)} className="flex-1 py-2 bg-red-600 hover:bg-red-700 rounded font-bold">-1 PV</button>
                    <button onClick={() => heal(1)} className="flex-1 py-2 bg-green-600 hover:bg-green-700 rounded font-bold">+1 PV</button>
                  </div>
                )}
              </div>

              <div className="bg-slate-700 p-4 rounded-lg flex flex-col justify-between border border-amber-700/30">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-xl font-bold text-amber-500">Repos</h2>
                  <div className="text-right">
                    <p className="text-sm text-slate-400">Dés de vie (d{hitDice.type})</p>
                    <p className="text-xl font-mono text-amber-400">{hitDice.current} <span className="text-sm text-slate-400">/ {hitDice.max}</span></p>
                  </div>
                </div>
                <div className="flex gap-2 w-full">
                  <button disabled={campaign?.in_combat} onClick={() => { if(hitDice.current>0){ const h = Math.max(1, rollDice(hitDice.type) + calculateModifier(safeStats.con)); shortRest(h); addDiceLog(`⛺ Repos Court : ${h} PV récupérés.`); } }} className="flex-1 py-2 bg-amber-700 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed rounded font-bold text-sm">Court</button>
                  <button disabled={campaign?.in_combat} onClick={() => { longRest(); addDiceLog(`🏕️ Repos Long : PV, Dés de vie et Sorts restaurés.`); }} className="flex-1 py-2 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed rounded font-bold text-sm">Long</button>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                <div className="flex justify-between items-end mb-4 border-b border-slate-600 pb-2">
                  <h2 className="text-xl font-bold text-amber-500">Sac à Dos</h2>
                  <p className="text-sm text-slate-400">{totalWeight} lb</p>
                </div>
                <div className="flex flex-col gap-2">
                  {inventory.map((item) => (
                    <div key={item.id} className={`flex flex-col p-2 rounded border ${item.isEquipped ? 'bg-slate-800 border-red-500/50' : 'bg-slate-800 border-slate-600'}`}>
                      <div className="flex justify-between items-center w-full">
                        <div className="flex items-center gap-3">
                          <button onClick={() => toggleEquip(item.id)} className={`w-5 h-5 rounded border text-xs ${item.isEquipped ? 'bg-red-600 border-red-600 text-white' : 'border-slate-500 text-transparent'}`}>⚔️</button>
                          <span onClick={() => setSelectedDetail(item)} className={`cursor-pointer hover:underline text-sm ${item.isEquipped ? 'text-red-400 font-bold' : 'text-slate-300'}`}>{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* BOUTON ATTAQUE AVEC ANTI-SPAM */}
                          {item.isEquipped && item.damage && campaign?.in_combat && (
                            <button 
                              onClick={() => handleWeaponAttack(item)} 
                              disabled={hasAttacked}
                              className={`text-[10px] font-black px-2 py-1 rounded shadow ${hasAttacked ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-red-600 hover:bg-red-500 text-white animate-pulse'}`}
                            >
                              {hasAttacked ? "ATTENTE" : "ATTAQUER"}
                            </button>
                          )}
                          <button onClick={() => removeItem(item.id)} className="text-slate-500 hover:text-red-500 font-bold px-2">×</button>
                        </div>
                      </div>
                      {item.damage?.damage_dice && (
                        <div className="ml-8 mt-1 text-[10px] text-slate-500">
                          Dégâts: {item.damage.damage_dice}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
                <div className="flex justify-between items-end mb-4 border-b border-slate-600 pb-2">
                  <h2 className="text-xl font-bold text-purple-400">Sorts Préparés</h2>
                </div>
                {Object.keys(spellSlots).length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {Object.entries(spellSlots).map(([lvl, slot]) => (
                      <div key={lvl} className="flex flex-col items-center bg-slate-800 px-2 py-1 rounded border border-slate-600">
                        <span className="text-[10px] text-purple-300 font-bold">Niv {lvl}</span>
                        <div className="text-xs font-mono text-purple-400">{slot.current}/{slot.max}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  {spells.map((spell) => {
                    const isCombatLocked = campaign_id && !campaign?.in_combat && spell.level > 0;
                    return (
                      <div key={spell.id} className="flex flex-col p-2 rounded border bg-slate-800 border-slate-600">
                        <div className="flex justify-between items-center w-full">
                          <div className="flex items-center gap-3">
                            <span className="bg-purple-900/50 text-purple-300 text-[10px] px-1.5 py-0.5 rounded font-bold">L{spell.level}</span>
                            <span onClick={() => setSelectedDetail(spell)} className="cursor-pointer hover:underline text-sm text-slate-300 hover:text-purple-400 font-bold">{spell.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {spell.damage && campaign?.in_combat && targetId && !isCombatLocked && (
                               <button onClick={async () => {
                                 if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
                                 if (!isMyTurn) return alert("Ce n'est pas votre tour !");
                                 
                                 castSpell(spell);
                                 
                                 const nextIndex = (campaign.combat_state.turn_index + 1) % campaign.combat_state.combatants.length;
                                 const nextActor = campaign.combat_state.combatants[nextIndex];
                                 const newState = { ...campaign.combat_state, turn_index: nextIndex };
                                 
                                 await supabase.from('campaigns').update({ combat_state: newState }).eq('id', campaign_id);
                                 await supabase.from('campaign_logs').insert({ campaign_id, message: `🔥 ${name} incante ${spell.name} sur sa cible ! 🔔 C'est à ${nextActor.name}.` });
                                 setHasAttacked(true);
                               }} className="bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-black px-2 py-1 rounded shadow">INCANTER</button>
                            )}
                            {(!spell.damage || !campaign?.in_combat) && (
                              <button onClick={() => castSpell(spell)} disabled={isCombatLocked} className={`text-[10px] font-bold px-2 py-1 rounded text-white shadow ${isCombatLocked ? 'bg-slate-700 opacity-50 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-500'}`} title={isCombatLocked ? "Seulement utilisable en combat" : "Lancer"}>
                                {isCombatLocked ? '🔒' : 'Lancer'}
                              </button>
                            )}
                            <button onClick={() => removeSpell(spell.id)} className="text-slate-500 hover:text-red-500 font-bold px-1">×</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* AVANTAGE / DESAVANTAGE */}
            <section className="mb-4 flex justify-center gap-2">
              <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
              <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
              <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
            </section>
            <section>
              <div className="grid grid-cols-3 gap-2 md:gap-4">
                {Object.entries(safeStats).map(([statName, score]) => {
                  const modifier = calculateModifier(score);
                  return (
                    <div key={statName} className="bg-slate-700 p-2 md:p-4 rounded-lg text-center border border-slate-600">
                      <h3 className="uppercase font-bold text-slate-400 mb-1 text-xs md:text-base">{statName}</h3>
                      <button onClick={() => {
                        const { baseRoll } = rollD20Condition(rollCondition);
                        addDiceLog(`${statName.toUpperCase()} : ${baseRoll} ${modifier >= 0 ? "+" : ""}${modifier} = ${baseRoll + modifier}`);
                        setRollCondition('normal');
                      }} className="text-2xl md:text-4xl font-black mb-2 hover:text-blue-400 cursor-pointer">
                        {modifier >= 0 ? `+${modifier}` : modifier}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ONGLET COMPÉTENCES */}
        {activeTab === 'competences' && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
            <h2 className="text-2xl font-black mb-6 text-emerald-500 border-b border-slate-600 pb-2">Les Compétences</h2>
            <section className="mb-6 flex justify-center gap-2">
              <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
              <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
              <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
            </section>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SKILLS.map(skill => {
                const statScore = safeStats[skill.stat as keyof typeof safeStats];
                const modifier = calculateModifier(statScore);
                const sign = modifier >= 0 ? '+' : '';
                return (
                  <div key={skill.name} className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-emerald-500/50 transition-colors">
                    <div>
                      <span className="font-bold text-slate-200">{skill.name}</span>
                      <span className="text-xs text-slate-500 uppercase ml-2 font-mono">({skill.stat})</span>
                    </div>
                    <button onClick={() => {
                        const { baseRoll, logDetail } = rollD20Condition(rollCondition);
                        const total = baseRoll + modifier;
                        addDiceLog(`🎲 ${skill.name} : ${logDetail} ${sign}${modifier} = ${total}`);
                        setRollCondition('normal');
                      }} className="bg-slate-800 hover:bg-emerald-600 text-emerald-400 hover:text-white px-4 py-1.5 rounded-lg font-black transition-colors border border-slate-600 shadow">
                      {sign}{modifier}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ONGLET COFFRE DE GROUPE */}
        {activeTab === 'stash' && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
            <h2 className="text-2xl font-black mb-6 text-yellow-500 border-b border-yellow-900/50 pb-2">Coffre de Groupe</h2>
            <div className="flex flex-col gap-2">
              {(!campaign?.shared_inventory || campaign.shared_inventory.length === 0) ? (
                <p className="text-slate-500 italic">Le coffre est vide...</p>
              ) : (
                campaign.shared_inventory.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-yellow-500/50 transition-colors cursor-pointer" onClick={() => setSelectedDetail(item)}>
                    <span className="font-bold text-yellow-400">{item.name}</span>
                    <span className="text-slate-400 text-sm">ℹ️ Détails</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* RECHERCHE ARMURERIE / GRIMOIRE */}
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
            <h2 className={`text-2xl font-bold mb-2 ${activeTab === 'compendium' ? 'text-amber-500' : 'text-purple-500'}`}>
              {activeTab === 'compendium' ? "L'Armurerie" : `Bibliothèque (${characterClass})`}
            </h2>
            <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-2 mb-8 mt-4">
              <input type="text" placeholder="Rechercher..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none" />
              <button type="submit" disabled={isSearching} className="px-6 py-3 rounded-lg font-bold bg-blue-600 hover:bg-blue-700 text-white">Chercher</button>
            </form>
            <div className="flex flex-col gap-4">
              {searchResults.length === 0 && searchTerm && !isSearching && <p className="text-slate-400 text-center">Aucun résultat trouvé pour votre classe.</p>}
              {searchResults.map((res) => (
                <div key={res.id} className="bg-slate-700 p-4 rounded-lg border border-slate-600 flex justify-between items-center cursor-pointer hover:border-slate-400 transition-colors" onClick={() => setSelectedDetail(res)}>
                  <div>
                    <h3 className="text-lg font-bold text-white">{res.name}</h3>
                    <div className="text-xs font-mono text-slate-300 mt-1">
                      {activeTab === 'compendium' ? `Poids: ${res.weight || 0} lb` : `Niveau: ${res.level} | ${res.casting_time}`}
                    </div>
                  </div>
                  <span className="text-slate-400 text-sm">ℹ️ Détails</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="w-full md:w-80 flex flex-col gap-4">
        <section className="bg-slate-800 p-4 rounded-xl shadow-2xl border border-slate-700 text-center">
          <h2 className="text-sm font-bold text-slate-400 uppercase mb-3">Trousse à Dés</h2>
          <div className="flex flex-wrap gap-2 justify-center">
            {[4, 6, 8, 10, 12, 20, 100].map((s) => (
              <button key={s} onClick={() => addDiceLog(`Jet de d${s} : ${rollDice(s)}`)} className="w-10 h-10 bg-purple-700 hover:bg-purple-600 rounded-lg font-black text-sm border border-purple-500 text-white shadow hover:-translate-y-1 transition-transform">d{s}</button>
            ))}
          </div>
        </section>

        <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 flex-1 flex flex-col max-h-[600px]">
          <h2 className="text-xl font-bold mb-4 border-b border-slate-600 pb-2">Journal de Table</h2>
          <div className="flex flex-col gap-2 overflow-y-auto pr-2 flex-1 custom-scrollbar mb-4">
            {campaign_id ? (
              campaignLogs.map((log, i) => (
                <div key={log.id} className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-blue-900/50 text-blue-200 border border-blue-800/50' : 'bg-slate-700 text-slate-300'}`}>
                  {log.message}
                </div>
              ))
            ) : (
              diceLogs.map((log, i) => (
                <div key={i} className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-blue-900/50 text-blue-200 border border-blue-800/50' : 'bg-slate-700 text-slate-300'}`}>
                  {log}
                </div>
              ))
            )}
          </div>
          
          {campaign_id && (
            <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-slate-700">
              <input type="text" value={playerMessage} onChange={e => setPlayerMessage(e.target.value)} placeholder="Parler au groupe..." className="flex-1 bg-slate-900 border border-slate-600 rounded p-2 text-xs focus:outline-none focus:border-blue-500" />
              <button type="submit" className="bg-blue-600 hover:bg-blue-500 px-3 py-2 rounded font-bold text-xs text-white transition-colors">Envoyer</button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}