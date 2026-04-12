import React from "react";
import { useCharacterStore, Currency } from "../../../lib/characterStore";
import { calculateModifier, rollD20Condition, rollDice, calculateProficiencyBonus, calculateArmorClass } from "../../../lib/dndMath";
import { supabase } from "../../../lib/supabaseClient";
import { XP_THRESHOLDS } from "./constants";
import {
  RESOURCE_TO_CONDITION,
  CONDITIONS_DB,
  checkAdvantage,
  combineRollConditions,
  filterActiveConditions,
  getConditionFlags,
  getRemainingRounds,
  tickConditions,
  SPELL_TO_CONDITION
} from "../../../lib/conditionEngine";

// Fonction pour récupérer les dégâts scalés (Cantrips ou Upcast)
const getScaledDamage = (spell: any, characterLevel: number, slotLevel: number) => {
  if (!spell.damage) return null;

  // Cas des Cantrips (Niveau 0) : Progression par niveau de personnage
  if (spell.level === 0) {
    const charLevelMap = spell.damage.damage_at_character_level;
    if (!charLevelMap) return null;
    
    // On récupère tous les paliers (ex: [1, 5, 11, 17]), on les trie du plus haut au plus bas
    const tiers = Object.keys(charLevelMap).map(Number).sort((a, b) => b - a);
    // On trouve le premier palier que le joueur a atteint
    const bestTier = tiers.find(t => t <= characterLevel);
    return bestTier ? charLevelMap[bestTier] : null;
  } 
  
  // Cas des Sorts nivelés (1+) : Progression par niveau d'emplacement (Upcast)
  const slotLevelMap = spell.damage.damage_at_slot_level;
  return slotLevelMap ? slotLevelMap[slotLevel] : null;
};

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

  // Round courant (pour le calcul des durées restantes)
  const currentRound = campaign?.combat_state?.round || 1;

  // Conditions actives filtrées (purge les expirées pour l'affichage et les calculs)
  const activeConditions = filterActiveConditions(conditions || [], currentRound);

  // Drapeaux consolidés : blocage d'actions, auto-fail saves, etc.
  const condFlags = getConditionFlags(activeConditions);

  // Niveau maximum de sort accessible
  const maxSpellLevel = Object.entries(spellSlots || {})
    .filter(([, slot]: any) => slot.max > 0)
    .reduce((max, [lvl]) => Math.max(max, parseInt(lvl)), 0);

  const canCastSpell = (spellLevel: number) => {
    if (spellLevel === 0) return true;
    if (spellLevel > maxSpellLevel) return false;
    return (spellSlots?.[spellLevel]?.current ?? 0) > 0;
  };

  const prevXpThreshold = XP_THRESHOLDS[level - 1] || 0;
  const nextXpThreshold = XP_THRESHOLDS[level] || XP_THRESHOLDS[19];
  const canLevelUp = xp >= nextXpThreshold && level < 20;

  // ──────────────────────────────────────────────
  // JET DE MORT
  // ──────────────────────────────────────────────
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

  // ──────────────────────────────────────────────
  // GESTION DES CONDITIONS
  // ──────────────────────────────────────────────
  const handleAddCondition = async (conditionId: string) => {
    if (!conditionId) return;
    const def = CONDITIONS_DB[conditionId];
    if (!def) return;

    const newCondition = {
      id: def.id,
      name: def.name,
      startRound: currentRound,
      durationRounds: def.duration
    };
    
    const currentConditions = useCharacterStore.getState().conditions || [];
    // Purger les expirées + éviter les doublons
    const active = filterActiveConditions(currentConditions, currentRound);
    const alreadyActive = active.some(c => c.id === conditionId);
    if (alreadyActive) return; // La condition est déjà appliquée

    const updatedConditions = [...active, newCondition];

    useCharacterStore.setState({ conditions: updatedConditions });
    if (id) {
      await supabase.from('characters').update({
        details: { ...useCharacterStore.getState().details, conditions: updatedConditions }
      }).eq('id', id);
    }
    addDiceLog(`⚠️ [${name}] est maintenant : ${def.icon || ''} ${def.name}${def.duration ? ` (${def.duration} rounds)` : ''}`);
  };

  const handleRemoveCondition = async (indexToRemove: number) => {
    const currentConditions = useCharacterStore.getState().conditions || [];
    const conditionName = currentConditions[indexToRemove]?.name;
    const updatedConditions = currentConditions.filter((_, idx) => idx !== indexToRemove);

    useCharacterStore.setState({ conditions: updatedConditions });
    if (id) {
      await supabase.from('characters').update({
        details: { ...useCharacterStore.getState().details, conditions: updatedConditions }
      }).eq('id', id);
    }
    addDiceLog(`✨ [${name}] n'est plus : ${conditionName}`);
  };

  // ──────────────────────────────────────────────
  // ÉTAT MORT (HP ≤ 0)
  // ──────────────────────────────────────────────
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
                {[1, 2, 3].map(i => (
                  <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.successes >= i ? 'bg-green-500 border-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)]' : 'bg-slate-900 border-green-900'}`}></div>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <span className="text-red-500 font-bold text-sm">Échecs</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.failures >= i ? 'bg-red-500 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]' : 'bg-slate-900 border-red-900'}`}></div>
                ))}
              </div>
            </div>
          </div>

          {deathSaves.successes >= 3 ? (
            <div className="bg-green-900/30 text-green-400 font-bold px-8 py-4 rounded-lg border border-green-600">STABILISÉ</div>
          ) : deathSaves.failures >= 3 ? (
            <div className="bg-red-950 text-red-500 font-black px-12 py-6 rounded-lg border border-red-700 text-3xl">MORT</div>
          ) : (
            <button
              onClick={handleDeathSaveClick}
              disabled={campaign?.in_combat && hasAttacked}
              className={`font-black px-8 py-4 rounded-xl text-xl transition-all ${campaign?.in_combat && hasAttacked ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-red-700 hover:bg-red-600 text-white active:scale-95'}`}
            >
              LANCER LE JET DE MORT
            </button>
          )}
        </div>
      </div>
    );
  }


  const checkSpellCondition = async (spell: any) => {
    // On formate le nom pour qu'il corresponde à notre dictionnaire (ex: "Rayon de givre" -> "rayon-de-givre")
    const spellKey = spell.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
    const conditionId = SPELL_TO_CONDITION[spellKey];

    if (conditionId && CONDITIONS_DB[conditionId]) {
      const cond = CONDITIONS_DB[conditionId];
      if (campaign_id) {
        await supabase.from("campaign_logs").insert({
          campaign_id,
          message: `🔔 [SYSTÈME] Le sort [${spell.name}] applique l'état ⚠️ ${cond.icon} [${cond.name}]. (MD : pensez à l'appliquer à la cible !)`
        });
      }
    }
  };

  // ──────────────────────────────────────────────
  // VUE PRINCIPALE
  // ──────────────────────────────────────────────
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

      {/* RESSOURCES DE CLASSE */}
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
                    const conditionId = RESOURCE_TO_CONDITION[res.id];
                    if (conditionId && campaign?.in_combat) {
                      const def = CONDITIONS_DB[conditionId];
                      const newCondition = {
                        id: def.id,
                        name: def.name,
                        startRound: currentRound,
                        durationRounds: def.duration
                      };
                      const currentConditions = useCharacterStore.getState().conditions || [];
                      const activeConds = filterActiveConditions(currentConditions, currentRound);
                      const alreadyActive = activeConds.some(c => c.id === conditionId);
                      if (!alreadyActive) {
                        const updated = [...activeConds, newCondition];
                        useCharacterStore.setState({ conditions: updated });
                        const currentDetails = useCharacterStore.getState().details || {};
                        if (id) {
                          await supabase.from('characters').update({
                            details: { ...currentDetails, conditions: updated }
                          }).eq('id', id);
                        }
                        logAddon = ` (Effet actif: ${def.name}${def.duration ? ` — ${def.duration} rounds` : ''})`;
                      }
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

      {/* PV + REPOS */}
      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-700 p-4 rounded-lg flex justify-between items-center border border-slate-600 shadow-inner">
          <div className="text-right flex-1">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-slate-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
          <button
            disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0}
            onClick={async () => {
              if ((hitDice?.current || 0) > 0) {
                const h = Math.max(1, rollDice(hitDice?.type || 8) + calculateModifier(safeStats.con));
                shortRest(h);
                await supabase.from('campaign_logs').insert({
                  campaign_id,
                  message: `🏕️ [${name}] prend un Repos Court et récupère ${h} PV. (Dés de vie restants : ${(hitDice?.current || 1) - 1}/${hitDice?.max || 1})`
                });
              }
            }} 
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat || (hitDice?.current || 0) <= 0 ? 'bg-slate-800 border-slate-700 text-slate-600 cursor-not-allowed' : 'bg-amber-700 hover:bg-amber-600 border-amber-500/30'}`}
          >
            <span className="font-black text-sm">REPOS COURT</span>
            <span className="text-[10px] opacity-80">Dés : {hitDice?.current || 0}/{hitDice?.max || 1}</span>
            <span className="text-[10px] opacity-80">1h</span>
          </button>
          <button
            disabled={campaign?.in_combat}
            onClick={async () => {
              longRest();
              await supabase.from('campaign_logs').insert({
                campaign_id,
                message: `🌙 [${name}] prend un Repos Long, Santé et Sorts restaurés ! (PV : ${hp?.max || 0}/${hp?.max || 0})`
              });
            }} 
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat ? 'bg-slate-800 border-slate-700 text-slate-600 cursor-not-allowed' : 'bg-indigo-700 hover:bg-indigo-600 border-indigo-500/30'}`}
          >
            <span className="font-black text-sm">REPOS LONG</span>
            <span className="text-[10px] opacity-80">Restauration totale</span>
            <span className="text-[10px] opacity-80">8h</span>
          </button>
        </div>
      </section>

      {/* ================================================================
          SECTION ÉTATS & CONDITIONS
      ================================================================ */}
      <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700 mb-8 relative">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-3 border-b border-slate-600 pb-2">
          <h2 className="text-xl font-bold text-sky-400">États & Conditions</h2>
          <div className="flex gap-2">
            <select
              id="conditionSelect"
              className="bg-slate-950 border border-slate-600 text-slate-300 text-xs rounded p-1"
            >
              <option value="">-- Ajouter --</option>
              {Object.values(CONDITIONS_DB).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}{c.duration ? ` (${c.duration}R)` : ''}
                </option>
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

        {/* ── Résumé des drapeaux actifs ── */}
        {activeConditions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {!condFlags.canAct && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">
                ⛔ Actions bloquées
              </span>
            )}
            {!condFlags.canMove && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">
                🚫 Mouvement impossible
              </span>
            )}
            {!condFlags.canReact && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-orange-950 border border-orange-700 text-orange-300">
                ⚡ Réactions bloquées
              </span>
            )}
            {(condFlags.autoFailStr || condFlags.autoFailDex) && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">
                💀 Échec auto {condFlags.autoFailStr ? 'FOR' : ''}{condFlags.autoFailStr && condFlags.autoFailDex ? '/' : ''}{condFlags.autoFailDex ? 'DEX' : ''}
              </span>
            )}
            {condFlags.attackersHaveAdvantage && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-yellow-950 border border-yellow-700 text-yellow-300">
                ⚔️ Attaquants avantagés
              </span>
            )}
            {condFlags.critVulnerability && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-purple-950 border border-purple-700 text-purple-300">
                🎯 Vulnerable aux critiques
              </span>
            )}
            {condFlags.speedMultiplier < 1 && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-700 border border-slate-500 text-slate-300">
                🐌 Vitesse {condFlags.speedMultiplier === 0 ? '×0' : '×½'}
              </span>
            )}
          </div>
        )}

        {/* ── Liste des conditions actives ── */}
        <div className="flex flex-wrap gap-2">
          {(!activeConditions || activeConditions.length === 0) ? (
            <span className="text-slate-500 text-sm italic">Aucune condition active.</span>
          ) : (
            activeConditions.map((cond: any, idx: number) => {
              const def = CONDITIONS_DB[cond.id];
              if (!def) return null;
              const remaining = getRemainingRounds(cond, currentRound);
              const isExpiring = remaining !== null && remaining <= 2; // Rouge si ≤ 2 rounds
              return (
                <div 
                  key={idx} 
                  onClick={() => setSelectedCondDesc(selectedCondDesc === cond.id ? null : cond.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm shadow-sm cursor-help transition-all border ${
                    selectedCondDesc === cond.id
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-800 border-sky-900/50 text-sky-200 hover:border-sky-500'
                  }`}
                >
                  <span className="text-base leading-none">{def.icon}</span>
                  <span className="font-bold">{cond.name}</span>
                  {/* Rounds restants */}
                  {remaining !== null && (
                    <span className={`text-[9px] font-mono font-black px-1 py-0.5 rounded ${
                      isExpiring ? 'bg-red-700 text-white' : 'bg-slate-700 text-slate-300'
                    }`}>
                      {remaining}R
                    </span>
                  )}
                  {remaining === null && (
                    <span className="text-[9px] text-slate-500">∞</span>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemoveCondition(idx); }}
                    className="text-slate-400 hover:text-red-400 ml-1 font-black leading-none"
                  >
                    ×
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* ── Description de la condition sélectionnée ── */}
        {selectedCondDesc && (() => {
          const cond = activeConditions.find((c: any) => c.id === selectedCondDesc);
          const def = cond ? CONDITIONS_DB[cond.id] : null;
          if (!def) return null;
          const remaining = cond ? getRemainingRounds(cond, currentRound) : null;
          return (
            <div className="mt-4 p-3 bg-sky-950/40 border border-sky-800 rounded-lg text-xs text-sky-100 animate-in slide-in-from-top-1">
              <p className="font-bold text-sky-300 mb-1">{def.icon} {def.name}{remaining !== null ? ` — ${remaining} round(s) restant(s)` : ' — Permanent'}</p>
              <p className="leading-relaxed">{def.description}</p>
            </div>
          );
        })()}
      </section>

      {/* INVENTAIRE + SORTS */}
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
                    <button
                      onClick={() => handleWeaponAttack(item)}
                      disabled={!isMyTurn || hasAttacked || !condFlags.canAct}
                      className={`text-[10px] font-black px-2 py-1 rounded ${
                        !isMyTurn || hasAttacked || !condFlags.canAct
                          ? 'bg-slate-800 text-slate-600 cursor-not-allowed border border-slate-700'
                          : 'bg-red-600 text-white animate-pulse'
                      }`}
                      title={!condFlags.canAct ? 'Actions bloquées par une condition' : undefined}
                    >
                      ATTAQUER
                    </button>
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

          {/* Emplacements de sorts */}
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

          {/* Liste des sorts */}
          <div className="flex flex-col gap-2">
            {spells.map((spell: any) => {
              const isCombatLocked = campaign_id && !campaign?.in_combat && !!spell.damage;
              const isLevelTooHigh = spell.level > 0 && spell.level > maxSpellLevel;
              
              const availableSlots = Object.entries(spellSlots || {})
              .filter(([lvl, slot]: any) => parseInt(lvl) >= spell.level && slot.current > 0)
              .map(([lvl]) => parseInt(lvl))
              .sort((a, b) => a - b);

            const isSlotUnavailable = spell.level > 0 && availableSlots.length === 0;
              const isBlocked = isLevelTooHigh || isSlotUnavailable;
              const spellKey = spell.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
              const spellConditionId = SPELL_TO_CONDITION[spellKey];
              const isCombatSpell = spell.damage || spell.dc || spellConditionId;

              let hitCondition = null;
              if (spell.dc?.dc_type?.name) hitCondition = `🛡️ JS : ${spell.dc.dc_type.name} (DD ${spellStats.dc})`;
              else if (spell.damage && !spell.dc) hitCondition = `🎯 Atq : +${spellStats.attack}`;
              else if (spell.heal_at_slot_level || (spell.description && spell.description.join(" ").toLowerCase().includes("soigne"))) hitCondition = `💚 Soin`;

              // Vérifier l'avantage/désavantage moteur pour les sorts
              const engineSpellAdvantage = checkAdvantage(activeConditions, 'attack.spell');
              const finalSpellCondition = combineRollConditions(rollCondition, engineSpellAdvantage);
              const hasSpellAdv = finalSpellCondition !== 'normal';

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
                      {isLevelTooHigh && <span className="text-[9px] text-red-400 mt-0.5 ml-1">⛔ Niveau trop élevé</span>}
                      {isSlotUnavailable && <span className="text-[9px] text-orange-400 mt-0.5 ml-1">⚠️ Aucun emplacement disponible</span>}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {/* SÉLECTEUR D'EMPLACEMENT (Upcast) */}
                        {spell.level > 0 && availableSlots.length > 0 && !isBlocked && (
                          <select
                            id={`slot-select-${spell.id}`}
                            className="bg-slate-900 border border-purple-700/50 text-purple-300 text-[10px] rounded px-1 py-0.5 outline-none font-bold cursor-pointer"
                            defaultValue={availableSlots[0]}
                          >
                            {availableSlots.map((slotLvl) => (
                              <option key={slotLvl} value={slotLvl}>
                                Slot Niv {slotLvl}
                              </option>
                            ))}
                          </select>
                        )}
                      {hitCondition && !isBlocked && (
                        <span className="text-[10px] text-purple-300 bg-purple-900/40 px-2 py-1 rounded border border-purple-700/50 whitespace-nowrap">
                          {hitCondition}
                          {/* Badge avantage/désavantage pour les sorts d'attaque */}
                          {spell.damage && !spell.dc && hasSpellAdv && (
                            <span className={`ml-1 font-black ${finalSpellCondition === 'avantage' ? 'text-green-400' : 'text-red-400'}`}>
                              [{finalSpellCondition === 'avantage' ? 'AVT' : 'DES'}]
                            </span>
                          )}
                        </span>
                      )}

                      {/* BOUTON D'ATTAQUE */}
                      {isCombatSpell && campaign?.in_combat && !isCombatLocked && (
                        <button
                          onClick={async () => {
                            if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
                            if (!isMyTurn) return alert("Ce n'est pas votre tour !");
                            if (!condFlags.canAct) return alert("Vous êtes incapable d'agir !");
                            if (!targetId) return alert("Veuillez cibler un ennemi dans la timeline !");

                            const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === targetId);
                            if (!target) return;
                            const selectEl = document.getElementById(`slot-select-${spell.id}`) as HTMLSelectElement;
                            const chosenSlot = selectEl ? parseInt(selectEl.value) : spell.level;

                            castSpell(spell, chosenSlot);
                            let logMsg = `🔥 ${name} incante [${spell.name}] sur ${target.name}. `;
                            let updatedCombatants = [...campaign.combat_state.combatants];
                            let monsterKilled = false;
                            let gainedXp = 0;

                            if (spell.damage && !spell.dc) {
                              // ── Vérifier avantage/désavantage via le moteur de conditions ──
                              const engineCond = checkAdvantage(activeConditions, 'attack.spell');
                              const finalCond = combineRollConditions(rollCondition, engineCond);
                              const { baseRoll, logDetail } = rollD20Condition(finalCond);
                              setRollCondition('normal');

                              const totalHit = baseRoll + spellStats.attack;
                              const targetAC = target.ac || 10;
                              logMsg += `Jet${finalCond !== 'normal' ? ` (${finalCond})` : ''} : ${logDetail} + ${spellStats.attack} = ${totalHit}. `;

                              if (baseRoll === 20 || totalHit >= targetAC) {
                                const rawDamageStr = getScaledDamage(spell, level, chosenSlot || spell.level);
                                const dmgMatch = rawDamageStr?.match(/(\d+)d(\d+)/);
                                
                                let damage = 0; // <-- Déclaré une seule fois ici !

                                if (dmgMatch) { 
                                  let diceCount = parseInt(dmgMatch[1]); 
                                  const face = parseInt(dmgMatch[2]);
                                  
                                  // Gestion du bonus plat (ex: "1d8 + 4" ou "1d8 + MOD")
                                  const bonusMatch = rawDamageStr?.match(/\+\s*(\d+|MOD)/i);
                                  let flatBonus = 0;
                                  if (bonusMatch) {
                                    if (bonusMatch[1].toUpperCase() === "MOD") {
                                      flatBonus = spellStats.attack - calculateProficiencyBonus(level);
                                    } else {
                                      flatBonus = parseInt(bonusMatch[1]);
                                    }
                                  }

                                  if (baseRoll === 20) diceCount *= 2; // Critique

                                  damage = flatBonus; // <-- On l'utilise sans remettre "let"
                                  for (let i = 0; i < diceCount; i++) damage += Math.floor(Math.random() * face) + 1;

                                  logMsg += baseRoll === 20 
                                    ? ` 🎯 CRITIQUE ! (${rawDamageStr}) Dégâts : ${damage} 🩸.` 
                                    : ` 🩸 Touché ! (${rawDamageStr}) Dégâts : ${damage}.`;
                                } else {
                                  logMsg += ` 🩸 Touché ! (Dégâts du sort introuvables).`;
                                }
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
                                  if (charData) {
                                    await supabase.from('characters').update({
                                      hp: { ...charData.hp, current: Math.max(0, charData.hp.current - damage) }
                                    }).eq('id', targetId);
                                  }
                                }
                              }
                            } else if (spell.dc) {
                              // 1. Déterminer la statistique de sauvegarde demandée (ex: "DEX", "WIS")
                              const statName = spell.dc.dc_type?.name || spell.dc.dc_type?.index || "wis";
                              const statKey = statName.toLowerCase().substring(0, 3); // Garde juste "dex", "wis", etc.

                              // 2. Récupérer intelligemment la stat de la cible (Monstre ou Joueur)
                              let targetScore = 10;
                              if (target.stats && target.stats[statKey] !== undefined) targetScore = target.stats[statKey];
                              else if (target[statKey] !== undefined) targetScore = target[statKey];
                              else if (statKey === 'dex' && target.dexterity) targetScore = target.dexterity;
                              else if (statKey === 'str' && target.strength) targetScore = target.strength;
                              else if (statKey === 'con' && target.constitution) targetScore = target.constitution;
                              else if (statKey === 'int' && target.intelligence) targetScore = target.intelligence;
                              else if (statKey === 'wis' && target.wisdom) targetScore = target.wisdom;
                              else if (statKey === 'cha' && target.charisma) targetScore = target.charisma;

                              const saveMod = Math.floor((targetScore - 10) / 2);

                              // 3. Lancer le d20 pour la cible
                              const d20 = Math.floor(Math.random() * 20) + 1;
                              const totalSave = d20 + saveMod;
                              const isSuccess = totalSave >= spellStats.dc;

                              logMsg += `🛡️ JS ${statKey.toUpperCase()} (DD ${spellStats.dc}) : 🎲 ${d20} ${saveMod >= 0 ? '+' : ''}${saveMod} = ${totalSave}. `;

                              // 4. Résolution
                              if (isSuccess) {
                                logMsg += `✅ Réussi ! ${target.name} résiste au sort.`;
                              } else {
                                logMsg += `❌ Raté ! `;

                                // Application automatique de la condition !
                                const spellKey = spell.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
                                const conditionId = SPELL_TO_CONDITION[spellKey];

                                if (conditionId && CONDITIONS_DB[conditionId]) {
                                  const def = CONDITIONS_DB[conditionId];
                                  const newCondition = {
                                    id: def.id,
                                    name: def.name,
                                    startRound: campaign.combat_state.round || 1,
                                    durationRounds: def.duration
                                  };

                                  // A. Mettre à jour l'état du combat (combatants)
                                  updatedCombatants = updatedCombatants.map((c: any) => {
                                    if (c.id === target.id) {
                                      const existingConds = c.active_conditions || [];
                                      if (!existingConds.some((e: any) => e.id === conditionId)) {
                                        return { ...c, active_conditions: [...existingConds, newCondition] };
                                      }
                                    }
                                    return c;
                                  });

                                  // B. Si la cible est un JOUEUR, on met aussi à jour sa fiche persistante
                                  if (!target.is_monster) {
                                    const { data: charData } = await supabase.from('characters').select('details').eq('id', target.id).single();
                                    if (charData) {
                                      const existingDetailsConds = charData.details?.conditions || [];
                                      if (!existingDetailsConds.some((e: any) => e.id === conditionId)) {
                                        await supabase.from('characters').update({
                                          details: { ...charData.details, conditions: [...existingDetailsConds, newCondition] }
                                        }).eq('id', target.id);
                                      }
                                    }
                                  }
                                  logMsg += `⚠️ État [${def.name}] appliqué à ${target.name} !`;
                                }
                              }
                            } else if (spellConditionId) {
                              // ── Cas 3 : Buff ou sort automatique sans Jet de Sauvegarde (ex: Hâte, Vol) ──
                              const def = CONDITIONS_DB[spellConditionId];
                              const newCondition = {
                                id: def.id, name: def.name, startRound: campaign.combat_state.round || 1, durationRounds: def.duration
                              };

                              updatedCombatants = updatedCombatants.map((c: any) => {
                                if (c.id === target.id) {
                                  const existingConds = c.active_conditions || [];
                                  if (!existingConds.some((e: any) => e.id === spellConditionId)) {
                                    return { ...c, active_conditions: [...existingConds, newCondition] };
                                  }
                                }
                                return c;
                              });

                              if (!target.is_monster) {
                                const { data: charData } = await supabase.from('characters').select('details').eq('id', target.id).single();
                                if (charData) {
                                  const existingDetailsConds = charData.details?.conditions || [];
                                  if (!existingDetailsConds.some((e: any) => e.id === spellConditionId)) {
                                    await supabase.from('characters').update({
                                      details: { ...charData.details, conditions: [...existingDetailsConds, newCondition] }
                                    }).eq('id', target.id);
                                  }
                                }
                              }
                              logMsg += `✨ État [${def.name}] appliqué à ${target.name} !`;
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
                              await supabase.from('campaigns').update({
                                combat_state: { ...campaign.combat_state, turn_index: 0, combatants: updatedCombatants },
                                in_combat: false
                              }).eq('id', campaign_id);
                            } else {
                              const nextIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
                              await supabase.from('campaigns').update({
                                combat_state: { ...campaign.combat_state, turn_index: nextIndex, combatants: updatedCombatants }
                              }).eq('id', campaign_id);
                              logMsg += ` 🔔 C'est à ${updatedCombatants[nextIndex].name}.`;
                            }

                            await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
                            setHasAttacked(true);
                          }}
                          disabled={!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct}
                          className={`text-[10px] font-black px-2 py-1 rounded shadow ${
                            !isMyTurn || hasAttacked || isBlocked || !condFlags.canAct
                              ? 'bg-slate-800 text-slate-600 cursor-not-allowed border border-slate-700'
                              : 'bg-purple-600 hover:bg-purple-500 text-white animate-pulse'
                          }`}
                          title={!condFlags.canAct ? 'Actions bloquées par une condition' : undefined}
                        >
                          INCANTER
                        </button>
                      )}

                      {/* BOUTON CLASSIQUE (Hors combat, ou sort sans dégâts) */}
                      {(!isCombatSpell || (!campaign?.in_combat && isCombatSpell)) && (
                        <button
                          onClick={async () => {
                            const selectEl = document.getElementById(`slot-select-${spell.id}`) as HTMLSelectElement;
                            const chosenSlot = selectEl ? parseInt(selectEl.value) : spell.level;
                            castSpell(spell, chosenSlot);
                          }}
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

      {/* CARACTÉRISTIQUES */}
      <section>
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {Object.entries(safeStats).map(([statName, score]) => {
            const modifier = calculateModifier(score as number);

            // Calculer l'état du jet (manuel + moteur de conditions)
            const engineCond = checkAdvantage(activeConditions, `roll.${statName}`);
            const finalCond = combineRollConditions(rollCondition, engineCond);
            const adv = finalCond !== 'normal';

            return (
              <div key={statName} className={`bg-slate-700 p-2 md:p-4 rounded-lg text-center border transition-all ${
                adv
                  ? finalCond === 'avantage' ? 'border-green-500/60' : 'border-red-500/60'
                  : 'border-slate-600'
              }`}>
                <h3 className="uppercase font-bold text-slate-400 mb-1 text-xs md:text-base">{statName}</h3>
                {adv && (
                  <p className={`text-[9px] font-black uppercase mb-0.5 ${finalCond === 'avantage' ? 'text-green-400' : 'text-red-400'}`}>
                    {finalCond === 'avantage' ? '▲ AVT' : '▼ DES'}
                  </p>
                )}
                <button
                  onClick={() => {
                    const { baseRoll, logDetail } = rollD20Condition(finalCond);
                    addDiceLog(`${statName.toUpperCase()} : ${logDetail} ${modifier >= 0 ? "+" : ""}${modifier} = ${baseRoll + modifier}${finalCond !== 'normal' ? ` (${finalCond})` : ''}`);
                    setRollCondition('normal');
                  }}
                  className="text-2xl md:text-4xl font-black text-slate-100 mb-2 hover:text-blue-400 cursor-pointer"
                >
                  {modifier >= 0 ? `+${modifier}` : modifier}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
