import React from "react";
import { useCharacterStore, Currency } from "../../../lib/characterStore";
import { calculateModifier, rollD20Condition, rollDice, calculateProficiencyBonus, calculateArmorClass } from "../../../lib/dndMath";
import { supabase } from "../../../lib/supabaseClient";
import { XP_THRESHOLDS } from "./constants";
import { RESOURCE_TO_CONDITION, CONDITIONS_DB, checkAdvantage, filterActiveConditions } from "../../../lib/conditionEngine";

export default function CharacterSheetTab({
  campaign_id,
  campaign,
  id,
  setSelectedDetail,
  targetId,
  isMyTurn,
  hasAttacked,
  setHasAttacked,
  rollCondition,
  setRollCondition,
  totalWeight,
  handleWeaponAttack,
  triggerLevelUpModal,
}: any) {
  const { 
    name, level, hp, hitDice, stats, inventory, spells, currency, xp, spellSlots, 
    class: characterClass, deathSaves, rollDeathSave, getSpellStats, resources, useResource, 
    updateCurrency, shortRest, longRest, toggleEquip, removeItem, removeSpell, castSpell, addDiceLog, conditions
  } = useCharacterStore();

  const [selectedCondDesc, setSelectedCondDesc] = React.useState<string | null>(null);
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const spellStats = getSpellStats();

  // Niveau maximum de sort accessible (le slot le plus haut avec max > 0)
  const maxSpellLevel = Object.entries(spellSlots || {})
    .filter(([, slot]: any) => slot.max > 0)
    .reduce((max, [lvl]) => Math.max(max, parseInt(lvl)), 0);

  // Vérifie si un sort peut être lancé
  const canCastSpell = (spellLevel: number) => {
    if (spellLevel === 0) return true; // Cantrips toujours disponibles
    if (spellLevel > maxSpellLevel) return false; // Niveau non maîtrisé
    return (spellSlots?.[spellLevel]?.current ?? 0) > 0; // Slot disponible
  };

  const prevXpThreshold = XP_THRESHOLDS[level - 1] || 0;
  const nextXpThreshold = XP_THRESHOLDS[level] || XP_THRESHOLDS[19];
  const canLevelUp = xp >= nextXpThreshold && level < 20;

  const handleDeathSaveClick = async () => {
    if (campaign?.in_combat && !isMyTurn) return alert("Attendez votre tour !");
      await rollDeathSave();
    
    if (campaign?.in_combat) {
      setHasAttacked(true);
      
      if (campaign?.combat_state?.combatants) {
        const combatants = campaign.combat_state.combatants;
        const nextIndex = (campaign.combat_state.turn_index + 1) % combatants.length;
        await supabase.from('campaigns').update({ 
          combat_state: { ...campaign.combat_state, turn_index: nextIndex } 
        }).eq('id', campaign_id);
        await supabase.from('campaign_logs').insert({ 
          campaign_id, 
          message: `🔔 Fin du tour. C'est à ${combatants[nextIndex].name}.` 
        });
      }
    }
  };

  const handleAddCondition = async (conditionId: string) => {
    if (!conditionId) return;
    const def = CONDITIONS_DB[conditionId];
    if (!def) return;

    const currentRound = campaign?.combat_state?.round || 1;
    const newCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };
    
    const currentConditions = useCharacterStore.getState().conditions || [];
    const activeConds = filterActiveConditions(currentConditions, currentRound);
    const updatedConditions = [...activeConds, newCondition];

    useCharacterStore.setState({ conditions: updatedConditions });
    if (id) await supabase.from('characters').update({ details: { ...useCharacterStore.getState().details, conditions: updatedConditions } }).eq('id', id);
    addDiceLog(`⚠️ [${name}] est maintenant : ${def.name}`);
  };

  const handleRemoveCondition = async (indexToRemove: number) => {
    const currentConditions = useCharacterStore.getState().conditions || [];
    const conditionName = currentConditions[indexToRemove]?.name;
    const updatedConditions = currentConditions.filter((_, idx) => idx !== indexToRemove);

    useCharacterStore.setState({ conditions: updatedConditions });
    if (id) await supabase.from('characters').update({ details: { ...useCharacterStore.getState().details, conditions: updatedConditions } }).eq('id', id);
    addDiceLog(`✨ [${name}] n'est plus : ${conditionName}`);
  };

  if (hp?.current <= 0) {
    return (
      <div className="bg-black p-6 rounded-xl shadow-2xl border-2 border-red-900 h-fit animate-in fade-in relative overflow-hidden">
        <div className="absolute inset-0 bg-red-900/20 pointer-events-none z-0 animate-pulse"></div>
        <header className="border-b border-red-900/50 pb-4 mb-6 flex justify-between items-end relative z-10">
          <div>
            <h1 className="text-3xl font-bold text-red-700">{name}</h1>
            <p className="text-slate-500 font-bold">{characterClass} - Niv {level}</p>
          </div>
          <div className="text-right">
            <p className="text-4xl font-mono font-black text-red-600">0 <span className="text-xl text-red-900">/ {hp?.max}</span></p>
          </div>
        </header>

        <div className="relative z-10 flex flex-col items-center justify-center p-8 bg-black/60 rounded-xl border border-red-900/50 backdrop-blur-sm mt-4">
          <h2 className="text-4xl font-black text-red-600 mb-2">INCONSCIENT</h2>
          <div className="flex gap-12 mb-8">
            <div className="flex flex-col items-center gap-2">
              <span className="text-green-500 font-bold text-sm">Succès</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.successes >= i ? 'bg-green-500 border-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)]' : 'bg-slate-900 border-green-900'}`}></div>)}
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <span className="text-red-500 font-bold text-sm">Échecs</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.failures >= i ? 'bg-red-500 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]' : 'bg-slate-900 border-red-900'}`}></div>)}
              </div>
            </div>
          </div>

          {deathSaves.successes >= 3 ? (
            <div className="bg-green-900/30 text-green-400 font-bold px-8 py-4 rounded-lg border border-green-600">STABILISÉ</div>
          ) : deathSaves.failures >= 3 ? (
            <div className="bg-red-950 text-red-500 font-black px-12 py-6 rounded-lg border border-red-700 text-3xl">MORT</div>
          ) : (
            <button onClick={handleDeathSaveClick} disabled={campaign?.in_combat && hasAttacked} className={`font-black px-8 py-4 rounded-xl text-xl transition-all ${campaign?.in_combat && hasAttacked ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-red-700 hover:bg-red-600 text-white active:scale-95'}`}>LANCER LE JET DE MORT</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in">
      <header className="border-b border-slate-600 pb-4 mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold text-red-500">{name}</h1>
          <div className="flex items-center gap-6 mt-1">
            <p className="text-slate-400 font-bold">{characterClass} - Niv {level}</p>
            <div className="flex flex-col w-48 md:w-64 relative">
            <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-700 shadow-inner mb-1">
              <div 
                className="bg-blue-500 h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(59,130,246,0.8)]" 
                style={{ width: `${Math.min(100, Math.max(0, ((xp - prevXpThreshold) / (nextXpThreshold - prevXpThreshold)) * 100))}%` }}
              ></div>
            </div>
            
            {canLevelUp && (
            <button 
              onClick={triggerLevelUpModal}
              className="w-full mt-1 bg-yellow-500 hover:bg-yellow-400 text-slate-900 text-[10px] font-black py-1.5 rounded shadow animate-pulse uppercase tracking-widest transition-colors"
            >
              ⭐ Monter au niveau {level + 1} !
            </button>
          )}
          </div>
          </div>
        </div>

        <div className="flex bg-slate-900/80 rounded-lg border border-slate-700 p-2 gap-3 shadow-inner relative">
          {(['pc', 'pa', 'pe', 'po', 'pp'] as (keyof Currency)[]).map((coin) => (
            <div key={coin} className="flex flex-col items-center">
              <span className={`text-[10px] font-black uppercase ${coin==='po'?'text-yellow-400':coin==='pp'?'text-slate-100':coin==='pa'?'text-slate-300':coin==='pe'?'text-blue-200':'text-orange-400'}`}>{coin}</span>
              <span className="w-10 bg-transparent text-center font-mono text-sm text-slate-200 block py-0.5">{currency?.[coin] || 0}</span>
            </div>
          ))}
        </div>
      </header>

      {resources && resources.length > 0 && (
        <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {resources.map((res: any) => (
            <div key={res.id} className="bg-slate-900 p-3 rounded-lg border border-blue-900/30 flex justify-between items-center">
              <div>
                 <p className="text-[10px] text-blue-400 font-bold uppercase mb-1">Recharge : Repos {res.recharge === 'short' ? 'Court/Long' : 'Long'}</p>
                 <span className="text-sm font-bold text-slate-300">{res.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white font-mono text-xl">{res.current} <span className="text-slate-500 text-sm">/ {res.max}</span></span>
                <button 
                  onClick={async () => {
                    useResource(res.id);
                    let logAddon = "";
                    const currentRound = campaign?.combat_state?.round || 1;
                    const conditionId = RESOURCE_TO_CONDITION[res.id];
                    if (conditionId && campaign?.in_combat) {
                      const def = CONDITIONS_DB[conditionId];
                      const newCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };
                      const currentConditions = useCharacterStore.getState().conditions || [];
                      const activeConds = filterActiveConditions(currentConditions, currentRound);
                      useCharacterStore.setState({ conditions: [...activeConds, newCondition] });
                      const currentDetails = useCharacterStore.getState().details || {};
                      if (id) {
                        await supabase.from('characters').update({
                          details: { ...currentDetails, conditions: [...activeConds, newCondition] }
                        }).eq('id', id);
                      }
                      logAddon = ` (Effet actif: ${def.name})`;
                    }
                    addDiceLog(`⚡ utilise : ${res.name}. ${res.description || ''}${logAddon}`);
                  }}
                  disabled={res.current <= 0 || (campaign?.in_combat && !isMyTurn)}
                  className={`text-[10px] font-black px-3 py-1.5 rounded shadow transition-all ${res.current <= 0 || (campaign?.in_combat && !isMyTurn) ? 'bg-slate-800 text-slate-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
                >
                  UTILISER
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-700 p-4 rounded-lg flex justify-between items-center border border-slate-600 shadow-inner">
          <div className="text-right flex-1">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-slate-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
          <button disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0} onClick={async () => {
            if ((hitDice?.current || 0) > 0) {
              const h = Math.max(1, rollDice(hitDice?.type || 8) + calculateModifier(safeStats.con));
              shortRest(h);
              await supabase.from('campaign_logs').insert({
                campaign_id,
                message: `🏕️ [${name}] prend un Repos Court et récupère ${h} PV. (Dés de vie restants : ${(hitDice?.current || 1) - 1}/${hitDice?.max || 1})`
              });
            }
          }} 
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat || (hitDice?.current || 0) <= 0 ? 'bg-slate-800 border-slate-700 text-slate-600 cursor-not-allowed' : 'bg-amber-700 hover:bg-amber-600 border-amber-500/30'}`}>
            <span className="font-black text-sm">REPOS COURT</span>
            <span className="text-[10px] opacity-80">Dés : {hitDice?.current || 0}/{hitDice?.max || 1}</span>
            <span className="text-[10px] opacity-80">1h</span>
          </button>
          <button disabled={campaign?.in_combat} onClick={async () => {
            longRest();
            await supabase.from('campaign_logs').insert({
              campaign_id,
              message: `🌙 [${name}] prend un Repos Long, Santé et Sorts restaurés ! (PV : ${hp?.max || 0}/${hp?.max || 0})`
            });
          }} 
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat ? 'bg-slate-800 border-slate-700 text-slate-600 cursor-not-allowed' : 'bg-indigo-700 hover:bg-indigo-600 border-indigo-500/30'}`}>
            <span className="font-black text-sm">REPOS LONG</span>
            <span className="text-[10px] opacity-80">Restauration totale</span>
            <span className="text-[10px] opacity-80">8h</span>
          </button>
        </div>
      </section>

      {/* SECTION ÉTATS & CONDITIONS */}
      <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700 mb-8 relative">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-3 border-b border-slate-600 pb-2">
          <h2 className="text-xl font-bold text-sky-400">États & Conditions</h2>
          <div className="flex gap-2">
            <select id="conditionSelect" className="bg-slate-950 border border-slate-600 text-slate-300 text-xs rounded p-1">
              <option value="">-- Ajouter --</option>
              {Object.values(CONDITIONS_DB).map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button 
              onClick={() => {
                const select = document.getElementById('conditionSelect') as HTMLSelectElement;
                handleAddCondition(select.value);
                select.value = "";
              }}
              className="bg-sky-700 hover:bg-sky-600 text-white text-[10px] font-black px-2 py-1 rounded"
            >
              APPLIQUER
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(!conditions || conditions.length === 0) ? (
            <span className="text-slate-500 text-sm italic">Aucune condition active.</span>
          ) : (
            conditions.map((cond: any, idx: number) => {
              const def = CONDITIONS_DB[cond.id];
              return (
                <div 
                  key={idx} 
                  onClick={() => setSelectedCondDesc(selectedCondDesc === def.description ? null : def.description)}
                  className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm shadow-sm cursor-help transition-all border ${selectedCondDesc === def.description ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-800 border-sky-900/50 text-sky-200 hover:border-sky-500'}`}
                >
                  <span className="font-bold">{cond.name}</span>
                  <button onClick={(e) => { e.stopPropagation(); handleRemoveCondition(idx); }} className="text-slate-400 hover:text-red-400 ml-1 font-black">×</button>
                </div>
              );
            })
          )}
        </div>

        {selectedCondDesc && (
          <div className="mt-4 p-3 bg-sky-950/40 border border-sky-800 rounded-lg text-xs text-sky-100 animate-in slide-in-from-top-1">
            <p className="leading-relaxed">ℹ️ {selectedCondDesc}</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {/* SAC À DOS */}
        <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
          <h2 className="text-xl font-bold text-amber-500 border-b border-slate-600 pb-2 mb-4">Sac à Dos</h2>
          <div className="flex flex-col gap-2">
            {inventory.map((item: any) => (
              <div key={item.id} className={`flex justify-between items-center p-2 rounded bg-slate-800 border ${item.isEquipped ? 'border-red-500/50' : 'border-slate-600'}`}>
                <div className="flex items-center gap-3">
                  <button onClick={async () => { toggleEquip(item.id); }} className={`w-5 h-5 flex items-center justify-center rounded border text-xs ${item.isEquipped ? 'bg-red-600 border-red-600 text-white' : 'border-slate-500 text-transparent'}`}>⚔️</button>
                  <span onClick={() => setSelectedDetail(item)} className="cursor-pointer hover:underline text-sm text-slate-300">{item.name}</span>
                </div>
                <div className="flex items-center gap-2">
                   {item.isEquipped && item.damage && campaign?.in_combat && (
                      <button onClick={() => handleWeaponAttack(item)} disabled={!isMyTurn || hasAttacked} className={`text-[10px] font-black px-2 py-1 rounded ${!isMyTurn || hasAttacked ? 'bg-slate-800 text-slate-600 cursor-not-allowed border border-slate-700' : 'bg-red-600 text-white animate-pulse'}`}>ATTAQUER</button>
                   )}
                   <button onClick={async () => { if (window.confirm(`Jeter [${item.name}] ?`)) removeItem(item.id); }} className="text-slate-500 hover:text-red-500 font-bold px-2">×</button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SORTS */}
        <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
          <h2 className="text-xl font-bold text-purple-400 border-b border-slate-600 pb-2 mb-3">Sorts</h2>

          {/* EMPLACEMENTS DE SORTS */}
          {spellSlots && Object.keys(spellSlots).length > 0 && (
            <div className="mb-4 p-3 bg-slate-950/60 rounded-lg border border-purple-900/40">
              <p className="text-[10px] text-purple-400 font-black uppercase tracking-wider mb-2">Emplacements de sorts</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(spellSlots)
                  .filter(([, slot]: any) => slot.max > 0)
                  .sort(([a], [b]) => parseInt(a) - parseInt(b))
                  .map(([lvl, slot]: any) => (
                    <div key={lvl} className="flex flex-col items-center bg-slate-800 border border-purple-900/50 rounded-lg px-2 py-1.5 min-w-[44px]">
                      <span className="text-[9px] text-purple-400 font-black uppercase mb-1.5">Niv {lvl}</span>
                      <div className="flex gap-1 flex-wrap justify-center mb-1">
                        {Array.from({ length: slot.max }).map((_: any, i: number) => (
                          <div
                            key={i}
                            className={`w-2.5 h-2.5 rounded-full border transition-all ${
                              i < slot.current
                                ? 'bg-purple-500 border-purple-400 shadow-[0_0_4px_rgba(168,85,247,0.7)]'
                                : 'bg-slate-700 border-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                      <span className={`text-[9px] font-mono font-bold ${slot.current === 0 ? 'text-red-400' : 'text-slate-400'}`}>
                        {slot.current}/{slot.max}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* LISTE DES SORTS */}
          <div className="flex flex-col gap-2">
            {spells.map((spell: any) => {
              const isCombatLocked = campaign_id && !campaign?.in_combat && !!spell.damage;
              const isLevelTooHigh = spell.level > 0 && spell.level > maxSpellLevel;
              
              const availableSlotLvl = Object.entries(spellSlots || {})
                .filter(([lvl, slot]: any) => parseInt(lvl) >= spell.level && slot.current > 0)
                .map(([lvl]) => parseInt(lvl))
                .sort((a, b) => a - b)[0];

              const isSlotUnavailable = spell.level > 0 && availableSlotLvl === undefined;
              const isBlocked = isLevelTooHigh || isSlotUnavailable;

              let hitCondition = null;
              if (spell.dc?.dc_type?.name) hitCondition = `🛡️ JS : ${spell.dc.dc_type.name} (DD ${spellStats.dc})`;
              else if (spell.damage && !spell.dc) hitCondition = `🎯 Atq : +${spellStats.attack}`;
              else if (spell.heal_at_slot_level || (spell.description && spell.description.join(" ").toLowerCase().includes("soigne"))) hitCondition = `💚 Soin`;

              return (
                <div
                  key={spell.id}
                  className={`flex flex-col p-2 rounded border bg-slate-800 transition-all ${
                    isLevelTooHigh
                      ? 'border-red-900/50 opacity-40'
                      : isSlotUnavailable
                      ? 'border-orange-900/50 opacity-60'
                      : 'border-slate-600'
                  }`}
                >
                  <div className="flex justify-between items-center w-full">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          spell.level === 0
                            ? 'bg-slate-700 text-slate-400'
                            : isLevelTooHigh
                            ? 'bg-red-900/50 text-red-400'
                            : isSlotUnavailable
                            ? 'bg-orange-900/50 text-orange-400'
                            : 'bg-purple-900/50 text-purple-300'
                        }`}>
                          {spell.level === 0 ? 'Tour' : `L${spell.level}`}
                        </span>
                        <span
                          onClick={() => setSelectedDetail(spell)}
                          className={`cursor-pointer hover:underline text-sm font-bold ${isBlocked ? 'text-slate-500' : 'text-slate-300 hover:text-purple-400'}`}
                        >
                          {spell.name}
                        </span>
                      </div>
                      {/* BADGES de statut */}
                      {isLevelTooHigh && (
                        <span className="text-[9px] text-red-400 mt-0.5 ml-1">⛔ Niveau trop élevé</span>
                      )}
                      {isSlotUnavailable && (
                        <span className="text-[9px] text-orange-400 mt-0.5 ml-1">⚠️ Aucun emplacement disponible</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {hitCondition && !isBlocked && (
                        <span className="text-[10px] text-purple-300 bg-purple-900/40 px-2 py-1 rounded border border-purple-700/50 whitespace-nowrap">{hitCondition}</span>
                      )}

                      {/* BOUTON D'ATTAQUE (En combat uniquement) */}
                      {spell.damage && campaign?.in_combat && !isCombatLocked && (
                        <button
                          onClick={async () => {
                            if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
                            if (!isMyTurn) return alert("Ce n'est pas votre tour !");
                            if (!targetId) return alert("Veuillez cibler un ennemi dans la timeline !");

                            const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === targetId);
                            if (!target) return;

                            castSpell(spell, availableSlotLvl)
                            let logMsg = `🔥 ${name} incante [${spell.name}] sur ${target.name}. `;
                            let updatedCombatants = [...campaign.combat_state.combatants];
                            let monsterKilled = false;
                            let gainedXp = 0;

                            if (spell.damage && !spell.dc) {
                              const { baseRoll } = rollD20Condition(rollCondition);
                              setRollCondition('normal');
                              const totalHit = baseRoll + spellStats.attack;
                              const targetAC = target.ac || 10;
                              logMsg += `Jet : ${baseRoll} + ${spellStats.attack} = ${totalHit}. `;

                              if (baseRoll === 20 || totalHit >= targetAC) {
                                let diceCount = 1, face = 6;
                                const dmgMatch = spell.damage?.damage_at_slot_level?.[spell.level]?.match(/(\d+)d(\d+)/) || spell.damage?.damage_at_character_level?.[level]?.match(/(\d+)d(\d+)/);
                                if (dmgMatch) { diceCount = parseInt(dmgMatch[1]); face = parseInt(dmgMatch[2]); }
                                if (baseRoll === 20) diceCount *= 2;

                                let damage = 0;
                                for (let i = 0; i < diceCount; i++) damage += Math.floor(Math.random() * face) + 1;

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
                                  const { data: charData } = await supabase.from('characters').select('hp').eq('id', targetId).single();
                                  if (charData) await supabase.from('characters').update({ hp: { ...charData.hp, current: Math.max(0, charData.hp.current - damage) } }).eq('id', targetId);
                                }
                              } else {
                                logMsg += `🛡️ Raté ! (CA de la cible : ${targetAC}).`;
                              }
                            } else if (spell.dc) {
                              logMsg += `🛡️ La cible doit réussir un Jet de ${spell.dc.dc_type.name} (DD ${spellStats.dc}) !`;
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
                              await supabase.from('campaigns').update({ combat_state: { ...campaign.combat_state, turn_index: 0, combatants: updatedCombatants }, in_combat: false }).eq('id', campaign_id);
                            } else {
                              const nextIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
                              await supabase.from('campaigns').update({ combat_state: { ...campaign.combat_state, turn_index: nextIndex, combatants: updatedCombatants } }).eq('id', campaign_id);
                              logMsg += ` 🔔 C'est à ${updatedCombatants[nextIndex].name}.`;
                            }

                            await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
                            setHasAttacked(true);
                          }}
                          disabled={!isMyTurn || hasAttacked || isBlocked}
                          className={`text-[10px] font-black px-2 py-1 rounded shadow ${
                            !isMyTurn || hasAttacked || isBlocked
                              ? 'bg-slate-800 text-slate-600 cursor-not-allowed border border-slate-700'
                              : 'bg-purple-600 hover:bg-purple-500 text-white animate-pulse'
                          }`}
                        >
                          INCANTER
                        </button>
                      )}

                      {/* BOUTON CLASSIQUE (Hors combat, ou sort sans dégâts) */}
                      {(!spell.damage || (!campaign?.in_combat && spell.damage)) && (
                        <button
                          onClick={() => castSpell(spell, availableSlotLvl)}
                          disabled={isCombatLocked || isBlocked}
                          className={`text-[10px] font-bold px-2 py-1 rounded text-white shadow ${
                            isCombatLocked || isBlocked
                              ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                              : 'bg-purple-600 hover:bg-purple-500'
                          }`}
                          title={
                            isLevelTooHigh
                              ? "Niveau de sort trop élevé pour ce personnage"
                              : isSlotUnavailable
                              ? "Aucun emplacement de sort disponible pour ce niveau"
                              : isCombatLocked
                              ? "Sort d'attaque utilisable seulement en combat"
                              : "Lancer ce sort"
                          }
                        >
                          Lancer
                        </button>
                      )}

                      <button onClick={async () => { if (window.confirm(`Oublier [${spell.name}] ?`)) removeSpell(spell.id); }} className="text-slate-500 hover:text-red-500 font-bold px-1 ml-1">×</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section>
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {Object.entries(safeStats).map(([statName, score]) => {
            const modifier = calculateModifier(score as number);
            return (
              <div key={statName} className="bg-slate-700 p-2 md:p-4 rounded-lg text-center border border-slate-600">
                <h3 className="uppercase font-bold text-slate-400 mb-1 text-xs md:text-base">{statName}</h3>
                <button onClick={() => {
                  const currentRound = campaign?.combat_state?.round || 1;
                  const activeConds = filterActiveConditions(useCharacterStore.getState().conditions || [], currentRound);
                  const engineCondition = checkAdvantage(activeConds, `roll.${statName}`);
                  let finalCondition = rollCondition;
                  if (rollCondition === 'normal' && engineCondition !== 'normal') finalCondition = engineCondition;
                  const { baseRoll, logDetail } = rollD20Condition(finalCondition);
                  addDiceLog(`${statName.toUpperCase()} : ${logDetail} ${modifier >= 0 ? "+" : ""}${modifier} = ${baseRoll + modifier}`);
                  setRollCondition('normal');
                }} className="text-2xl md:text-4xl font-black text-slate-100 mb-2 hover:text-blue-400 cursor-pointer">{modifier >= 0 ? `+${modifier}` : modifier}</button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
