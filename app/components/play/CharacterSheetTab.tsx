/**
 * @file CharacterSheetTab.tsx
 * Composant colossal de l'interface joueur centralisant ses PV, inventaire, grimoire, statistiques et actions passives.
 */
import React from "react";
import { useCharacterStore, Currency } from "../../../lib/characterStore";
import { calculateModifier, rollD20Condition, calculateProficiencyBonus, calculateArmorClass, extractRangeInCases, calculateDistance } from "../../../lib/dndMath";
import { useDiceRoller } from "../DiceProvider";
import { supabase } from "../../../lib/supabaseClient";
import { XP_THRESHOLDS } from "./constants";
import { getItemIcon, getSpellIcon } from "../../../lib/iconEngine";
import MapTab from "./MapTab";
import {
  RESOURCE_TO_CONDITION,
  CONDITIONS_DB,
  checkAdvantage,
  combineRollConditions,
  filterActiveConditions,
  getConditionFlags,
  getRemainingRounds,
  tickConditions,
  SPELL_TO_CONDITION,
  applyResistances 
} from "../../../lib/conditionEngine";

const getScaledDamage = (spell: any, characterLevel: number, slotLevel: number) => {
  const spellData = spell.data || spell;
  if (!spellData.damage) return null;

  if (spellData.level === 0) {
    const charLevelMap = spellData.damage.damage_at_character_level;
    if (!charLevelMap) return null;
    
    const tiers = Object.keys(charLevelMap).map(Number).sort((a, b) => b - a);
    const bestTier = tiers.find(t => t <= characterLevel);
    return bestTier ? charLevelMap[bestTier] : null;
  } 
  
  const slotLevelMap = spellData.damage.damage_at_slot_level;
  return slotLevelMap ? slotLevelMap[slotLevel] : null;
};

const getRarityColor = (r: string) => {
  if (!r) return "text-stone-400";
  r = r.toLowerCase();
  if (r.includes("legendary") || r.includes("legendaire")) return "text-red-500 font-black animate-pulse";
  if (r.includes("very rare") || r.includes("tres rare")) return "text-amber-500 font-bold";
  if (r.includes("rare")) return "text-amber-400";
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-stone-300";
  return "text-stone-400"; // Commun / Défaut
};

/**
 * Composant principal de Fiche de Personnage de Joueur.
 *
 * @param props - Les multiples états partagés (campaign_id, tabs, selection d'items) depuis la racine de Play.
 * @returns Le composant complet de la feuille de D&D.
 */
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
  requestAoETargets,
  aoeRequest,
  setAoeRequest,
  handleEndTurn,
}: any) {
  const { 
    name, level, hp, hitDice, stats, inventory, spells, currency, xp, spellSlots, 
    class: characterClass, deathSaves, rollDeathSave, getSpellStats, resources, useResource, 
    updateCurrency, shortRest, longRest, toggleEquip, removeItem, removeSpell, castSpell, addDiceLog, conditions
  } = useCharacterStore();

  // TOUS LES HOOKS SONT ICI EN SÉCURITÉ AU SOMMET DU FICHIER
  const [selectedCondDesc, setSelectedCondDesc] = React.useState<string | null>(null);
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const spellStats = getSpellStats();
  const { roll3DDice, roll3DDiceDetailed } = useDiceRoller();
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState(name || "");
  const [editBg, setEditBg] = React.useState(useCharacterStore.getState().details?.background || "");

  const currentRound = campaign?.combat_state?.round || 1;
  const activeConditions = filterActiveConditions(conditions || [], currentRound);
  const condFlags = getConditionFlags(activeConditions);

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

  // Calcul de la distance avec la cible
  const myToken = campaign?.map_state?.tokens?.find((t:any) => t.id === id);
  const targetToken = campaign?.map_state?.tokens?.find((t:any) => t.id === targetId);
  const distanceToTarget = calculateDistance(myToken, targetToken);

  const handleDeathSaveClick = async () => {
    if (campaign?.in_combat && !isMyTurn) return // alert("Attendez votre tour !");
    const d20 = await roll3DDice("1d20");
    await rollDeathSave(d20);
    
    if (campaign?.in_combat) {
      if (handleEndTurn) {
        await handleEndTurn();
      }
    }
  };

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
    const active = filterActiveConditions(currentConditions, currentRound);
    const alreadyActive = active.some(c => c.id === conditionId);
    if (alreadyActive) return; 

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

  const handleDash = async () => {
    setHasAttacked(true);
    const newCond = { id: "dash", name: "Dash (Vitesse x2)", startRound: currentRound, durationRounds: 1 };
    const updatedConds = [...activeConditions, newCond];
    useCharacterStore.setState({ conditions: updatedConds });
    await supabase.from('characters').update({ details: { ...useCharacterStore.getState().details, conditions: updatedConds } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `💨 ${name} utilise l'action Se Précipiter (Dash) ! Sa vitesse de déplacement est doublée ce tour-ci.` });
  };

  const shareToChat = async (itemName: string, icon: string, descText: string) => {
    if (!campaign_id) return;
    const cleanDesc = descText.length > 200 ? descText.substring(0, 200) + '...' : descText;
    const msg = `📢 ${name} partage les informations de : ${icon} ${itemName}\n« ${cleanDesc} »`;
    await supabase.from('campaign_logs').insert({ campaign_id, message: msg });
  };


  // ECRAN DE MORT
  if (hp?.current <= 0) {
    return (
      <div className="bg-stone-950 p-6 rounded-xl shadow-2xl border-2 border-red-900 h-fit animate-in fade-in relative overflow-hidden">
        <div className="absolute inset-0 bg-red-900/20 pointer-events-none z-0 animate-pulse"></div>
        <header className="border-b border-red-900/50 pb-4 mb-6 flex justify-between items-end relative z-10">
          <div>
            <h1 className="text-3xl font-bold font-serif text-red-700">{name}</h1>
            <p className="text-stone-400 font-bold">{characterClass} - Niv {level}</p>
          </div>
          <div className="text-right">
            <p className="text-4xl font-mono font-black text-red-600">0 <span className="text-xl text-red-900">/ {hp?.max}</span></p>
          </div>
        </header>
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-stone-900/80 border border-stone-800 backdrop-blur-md rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Classe d'Armure</span>
          <p className="text-4xl font-black text-amber-100 mt-1">
            {calculateArmorClass(safeStats.dex, inventory.filter((i: any) => i.isEquipped))}
          </p>
        </div>
        <div className="bg-stone-900/80 border border-stone-800 backdrop-blur-md rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Initiative</span>
          <p className="text-4xl font-black text-amber-100 mt-1">
            {calculateModifier(safeStats.dex) >= 0 ? `+${calculateModifier(safeStats.dex)}` : calculateModifier(safeStats.dex)}
          </p>
        </div>
        <div className="bg-stone-900/80 border border-stone-800 backdrop-blur-md rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Vitesse</span>
          <p className="text-4xl font-black text-amber-100 mt-1">
            {useCharacterStore.getState().details?.speed || 30} <span className="text-lg text-stone-400">ft</span>
          </p>
        </div>
      </div>

        <div className="relative z-10 flex flex-col items-center justify-center p-8 bg-stone-950/60 rounded-xl border border-red-900/50 backdrop-blur-sm mt-4">
          <h2 className="text-4xl font-black font-serif text-red-600 mb-2">INCONSCIENT</h2>
          <div className="flex gap-12 mb-8">
            <div className="flex flex-col items-center gap-2">
              <span className="text-green-500 font-bold text-sm">Succès</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.successes >= i ? 'bg-green-500 border-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)]' : 'bg-stone-900 border-green-900'}`}></div>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <span className="text-red-500 font-bold text-sm">Échecs</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.failures >= i ? 'bg-red-500 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]' : 'bg-stone-900 border-red-900'}`}></div>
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
              disabled={campaign?.in_combat && (!isMyTurn || hasAttacked)}
              className={`font-black px-8 py-4 rounded-xl text-xl transition-all ${campaign?.in_combat && hasAttacked ? 'bg-stone-800 text-stone-600 cursor-not-allowed border border-stone-700' : 'bg-red-700 hover:bg-red-600 text-white active:scale-95 shadow-[0_0_20px_rgba(185,28,28,0.4)]'}`}
            >
              LANCER LE JET DE MORT
            </button>
          )}
        </div>
      </div>
    );
  }

  // ECRAN CLASSIQUE (VIVANT)
  return (
    <div className="bg-stone-900/90 p-6 rounded-xl shadow-[0_0_15px_rgba(217,119,6,0.1)] border border-stone-800 h-fit animate-in fade-in backdrop-blur-md">
      <header className="border-b border-stone-800 pb-4 mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div className="flex items-center gap-4">
          <div className="relative group w-20 h-20 rounded-full border-2 border-stone-700 overflow-hidden bg-stone-950 shrink-0">
            {useCharacterStore.getState().avatarUrl ? (
               <img src={useCharacterStore.getState().avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
            ) : (
               <div className="w-full h-full flex items-center justify-center text-3xl">👤</div>
            )}
            <label className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
               <span className="text-xs font-bold text-white text-center">Changer<br/>Avatar</span>
               <input 
                 type="file" 
                 accept="image/*" 
                 className="hidden" 
                 onChange={async (e) => {
                   if (e.target.files && e.target.files[0]) {
                     const file = e.target.files[0];
                     const fileName = `${Date.now()}-${Math.random()}.${file.name.split('.').pop()}`;
                     const { error } = await supabase.storage.from('avatars').upload(fileName, file);
                     if (!error) {
                       const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
                       await useCharacterStore.getState().updateProfile({ avatarUrl: data.publicUrl });
                     }
                   }
                 }} 
               />
            </label>
          </div>

          <div className="flex flex-col">
            {isEditing ? (
              <div className="flex flex-col gap-2">
                <input value={editName} onChange={e=>setEditName(e.target.value)} className="bg-stone-950 text-amber-100 font-bold px-2 py-1 rounded border border-stone-800" />
                <input value={editBg} onChange={e=>setEditBg(e.target.value)} className="bg-stone-950 text-stone-400 px-2 py-1 rounded border border-stone-800 text-sm" placeholder="Historique..." />
                <button 
                  onClick={async () => {
                    await useCharacterStore.getState().updateProfile({ name: editName, background: editBg });
                    setIsEditing(false);
                  }} 
                  className="bg-green-600 text-white text-xs px-2 py-1 rounded font-bold w-fit"
                >
                  Sauvegarder
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <h1 className="text-3xl font-bold font-serif text-red-500">{name}</h1>
                  <button onClick={() => setIsEditing(true)} className="text-stone-500 hover:text-amber-100 text-sm" title="Modifier le profil">✏️</button>
                </div>
                <div className="flex items-center gap-6 mt-1">
                  <p className="text-stone-400 font-bold">{useCharacterStore.getState().details?.background || 'Aventurier'} • {characterClass} - Niv {level}</p>
                  
                  <div className="flex flex-col w-32 md:w-48 relative">
                    <div className="w-full bg-stone-950 rounded-full h-2.5 overflow-hidden border border-stone-800 shadow-inner mb-1">
                      <div 
                        className="bg-amber-600 h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(217,119,6,0.8)]" 
                        style={{ width: `${Math.min(100, Math.max(0, ((xp - prevXpThreshold) / (nextXpThreshold - prevXpThreshold)) * 100))}%` }}
                      ></div>
                    </div>
                    {canLevelUp && (
                      <button 
                        onClick={triggerLevelUpModal}
                        className="w-full mt-1 bg-amber-500 hover:bg-amber-400 text-stone-950 text-[10px] font-black py-1.5 rounded shadow animate-pulse uppercase tracking-widest transition-colors"
                      >
                        ⭐ Niveau {level + 1} !
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex bg-stone-950/80 rounded-lg border border-stone-800 p-2 gap-3 shadow-inner relative mt-4 md:mt-0 backdrop-blur-sm">
          {(['pc', 'pa', 'pe', 'po', 'pp'] as (keyof Currency)[]).map((coin) => (
            <div key={coin} className="flex flex-col items-center">
              <span className={`text-[10px] font-black uppercase ${coin==='po'?'text-amber-500':coin==='pp'?'text-stone-100':coin==='pa'?'text-stone-300':coin==='pe'?'text-stone-500 opacity-60':'text-orange-900'}`}>{coin}</span>
              <span className="w-10 bg-transparent text-center font-mono text-sm text-stone-200 block py-0.5">{currency?.[coin] || 0}</span>
            </div>
          ))}
        </div>
      </header>

      {/* BOUTON SE PRÉCIPITER (DASH) */}
      {campaign?.in_combat && isMyTurn && !hasAttacked && condFlags.canAct && (
        <button onClick={handleDash} className="w-full bg-red-900 border-2 border-red-950 hover:bg-red-800 text-amber-50 font-black py-3 rounded-lg shadow-[0_0_15px_rgba(153,27,27,0.4)] mb-6 transition-all active:scale-95 flex items-center justify-center gap-2">
          <span className="text-xl">💨</span> SE PRÉCIPITER (DASH) - Doubler le déplacement
        </button>
      )}

      {/* RESSOURCES DE CLASSE */}
      {resources && resources.length > 0 && (
        <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {resources.map((res: any) => (
            <div key={res.id} className="bg-stone-950 p-3 rounded-lg border border-amber-900/30 shadow-inner flex justify-between items-center">
              <div>
                <p className="text-[10px] text-amber-500 font-bold uppercase mb-1">Recharge : Repos {res.recharge === 'short' ? 'Court/Long' : 'Long'}</p>
                <span className="text-sm font-bold text-stone-300">{res.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-amber-100 font-mono text-xl">{res.current} <span className="text-stone-500 text-sm">/ {res.max}</span></span>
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
                  className={`text-[10px] font-black px-3 py-1.5 rounded shadow transition-all ${res.current <= 0 || (campaign?.in_combat && !isMyTurn) ? 'bg-stone-800 text-stone-600 cursor-not-allowed' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50'}`}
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
        <div className="bg-stone-950 p-4 rounded-lg flex justify-between items-center border border-stone-800 shadow-inner">
          <div className="text-right flex-1">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-stone-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
          <button
            disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0}
            onClick={async () => {
              if ((hitDice?.current || 0) > 0) {
                const rollVal = await roll3DDice(`1d${hitDice?.type || 8}`);
                const h = Math.max(1, rollVal + calculateModifier(safeStats.con));
                shortRest(h);
                await supabase.from('campaign_logs').insert({
                  campaign_id,
                  message: `🏕️ [${name}] prend un Repos Court et récupère ${h} PV. (Dés de vie restants : ${(hitDice?.current || 1) - 1}/${hitDice?.max || 1})`
                });
              }
            }} 
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat || (hitDice?.current || 0) <= 0 ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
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
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
          >
            <span className="font-black text-sm">REPOS LONG</span>
            <span className="text-[10px] opacity-80">Restauration totale</span>
            <span className="text-[10px] opacity-80">8h</span>
          </button>
        </div>
      </section>

      {/* CONDITIONS */}
      <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 mb-8 relative backdrop-blur-md shadow-inner">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-3 border-b border-stone-800 pb-2">
          <h2 className="text-xl font-bold font-serif text-amber-400">États & Conditions</h2>
          <div className="flex gap-2">
            <select
              id="conditionSelect"
              className="bg-stone-950 border border-stone-800 text-stone-300 text-xs rounded p-1"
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
              className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 text-[10px] font-black px-2 py-1 rounded"
            >
              APPLIQUER
            </button>
          </div>
        </div>

        {activeConditions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {!condFlags.canAct && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">⛔ Actions bloquées</span>}
            {!condFlags.canMove && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">🚫 Mouvement impossible</span>}
            {!condFlags.canReact && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-orange-950 border border-orange-700 text-orange-300">⚡ Réactions bloquées</span>}
            {(condFlags.autoFailStr || condFlags.autoFailDex) && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">💀 Échec auto {condFlags.autoFailStr ? 'FOR' : ''}{condFlags.autoFailStr && condFlags.autoFailDex ? '/' : ''}{condFlags.autoFailDex ? 'DEX' : ''}</span>}
            {condFlags.attackersHaveAdvantage && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-yellow-950 border border-yellow-700 text-yellow-300">⚔️ Attaquants avantagés</span>}
            {condFlags.critVulnerability && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-purple-950 border border-purple-700 text-purple-300">🎯 Vulnerable aux critiques</span>}
            {condFlags.speedMultiplier < 1 && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-stone-950 border border-stone-800 text-stone-500">🐌 Vitesse {condFlags.speedMultiplier === 0 ? '×0' : '×½'}</span>}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {(!activeConditions || activeConditions.length === 0) ? (
            <span className="text-stone-500 text-sm italic">Aucune condition active.</span>
          ) : (
            activeConditions.map((cond: any, idx: number) => {
              const def = CONDITIONS_DB[cond.id];
              if (!def) return null;
              const remaining = getRemainingRounds(cond, currentRound);
              const isExpiring = remaining !== null && remaining <= 2;
              return (
                <div 
                  key={idx} 
                  onClick={() => setSelectedCondDesc(selectedCondDesc === cond.id ? null : cond.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm shadow-sm cursor-help transition-all border ${selectedCondDesc === cond.id ? 'bg-amber-900/50 border-amber-600 text-amber-100' : 'bg-stone-900 border-amber-900/50 text-amber-400 hover:border-amber-500'}`}
                >
                  <span className="text-base leading-none">{def.icon}</span>
                  <span className="font-bold">{cond.name}</span>
                  {remaining !== null && <span className={`text-[9px] font-mono font-black px-1 py-0.5 rounded ${isExpiring ? 'bg-red-700 text-white' : 'bg-stone-950 text-stone-500'}`}>{remaining}R</span>}
                  {remaining === null && <span className="text-[9px] text-stone-600">∞</span>}
                  <button onClick={(e) => { e.stopPropagation(); handleRemoveCondition(idx); }} className="text-stone-500 hover:text-red-500 ml-1 font-black leading-none">×</button>
                </div>
              );
            })
          )}
        </div>

        {selectedCondDesc && (() => {
          const cond = activeConditions.find((c: any) => c.id === selectedCondDesc);
          const def = cond ? CONDITIONS_DB[cond.id] : null;
          if (!def) return null;
          const remaining = cond ? getRemainingRounds(cond, currentRound) : null;
          return (
            <div className="mt-4 p-4 bg-stone-950/80 border border-amber-900/40 rounded-xl text-xs text-stone-300 animate-in slide-in-from-top-2 shadow-2xl backdrop-blur-md">
              <p className="font-black text-amber-500 mb-2 font-serif uppercase tracking-widest">{def.icon} {def.name}{remaining !== null ? ` — ${remaining} round(s) restant(s)` : ' — Effet Permanent'}</p>
              <p className="leading-relaxed italic">{def.description}</p>
            </div>
          );
        })()}
      </section>

      {/* INVENTAIRE + SORTS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        
        {/* SAC À DOS */}
        <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 backdrop-blur-md shadow-inner">
          <h2 className="text-xl font-bold font-serif text-amber-500 border-b border-stone-800 pb-2 mb-4">Sac à Dos</h2>
          <div className="flex flex-col gap-1">
            {inventory.map((item: any) => {
              const itemData = item.data || item;
              const descText = (itemData.desc || []).join(" ") + " " + (item.desc || "");
              const maxRange = extractRangeInCases(descText);
              const outOfRange = distanceToTarget !== null && distanceToTarget > maxRange;
              const icon = getItemIcon(item, "w-4 h-4 text-xs");

              // LE DICTIONNAIRE DES EXCEPTIONS D'ÉQUIPEMENT
              const itemIndex = itemData.index || item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
              const SPECIAL_ITEMS: Record<string, any> = {
                "potion-of-healing": { action: "Boire", heal: "2d4+2" },
                "potion-of-healing-greater": { action: "Boire", heal: "4d4+4" },
                "potion-of-healing-superior": { action: "Boire", heal: "8d4+8" },
                "potion-of-healing-supreme": { action: "Boire", heal: "10d4+20" },
                "acid-vial": { action: "Lancer", dice: "2d6", type: "acid", range: 20 },
                "alchemists-fire-flask": { action: "Lancer", dice: "1d4", type: "fire", range: 20 },
                "holy-water-flask": { action: "Lancer", dice: "2d6", type: "radiant", range: 20 }
              };
              const specialRule = SPECIAL_ITEMS[itemIndex];

              // Détection des Armes Versatiles
              const isVersatile = itemData.properties?.some((p: any) => p.index === "versatile" || p.name === "Versatile");
              const versatileDice = itemData.two_handed_damage?.damage_dice || (itemData.damage?.damage_dice === "1d8" ? "1d10" : "1d8");

              return (
                <div key={item.id} className={`flex flex-col gap-1 p-1.5 rounded bg-stone-900 border ${item.isEquipped ? 'border-amber-900/50 shadow-[0_0_10px_rgba(153,27,27,0.2)]' : 'border-stone-800'}`}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <button onClick={async () => { toggleEquip(item.id); }} className={`w-5 h-5 flex items-center justify-center shrink-0 rounded border text-xs ${item.isEquipped ? 'bg-red-900 border-red-950 text-amber-100 shadow-[0_0_10px_rgba(153,27,27,0.4)]' : 'bg-stone-950 border-stone-800 text-transparent'}`}>⚔️</button>
                      <div className="shrink-0 opacity-80">{icon}</div>
                      <span onClick={() => setSelectedDetail(item)} className={`cursor-pointer hover:underline text-sm font-bold truncate max-w-[120px] md:max-w-none ${getRarityColor(item.data?.rarity?.name || item.rarity)}`}>
                        {item.name}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => shareToChat(item.name, "🎒", descText || "Un objet d'inventaire.")} className="text-stone-400 hover:text-amber-100 bg-stone-800 hover:bg-stone-700 p-1 rounded" title="Partager les infos dans le chat">📢</button>

                      {/* --- 1. LES ARMES CLASSIQUES --- */}
                      {item.isEquipped && itemData.damage && campaign?.in_combat && !specialRule && (
                        <div className="flex gap-1">
                          <button 
                            onClick={() => handleWeaponAttack(item)} 
                            disabled={!isMyTurn || hasAttacked || !condFlags.canAct || outOfRange} 
                            className={`text-[10px] font-black px-2 py-1 rounded ${(!isMyTurn || hasAttacked || !condFlags.canAct) ? 'bg-stone-950 text-stone-600 cursor-not-allowed border border-stone-800' : outOfRange ? 'bg-red-950/50 text-red-500 border border-red-900 cursor-not-allowed' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)] animate-pulse'}`}
                          >
                            {outOfRange ? `TROP LOIN (${maxRange}c)` : 'ATTAQUER'}
                          </button>

                          {/* LE BOUTON VERSATILE */}
                          {isVersatile && !outOfRange && (
                            <button 
                              onClick={() => {
                                // On modifie temporairement l'arme pour lui donner les dégâts à 2 mains
                                const versatileItem = { ...item, data: { ...itemData, damage: { ...itemData.damage, damage_dice: versatileDice } } };
                                handleWeaponAttack(versatileItem);
                              }} 
                              disabled={!isMyTurn || hasAttacked || !condFlags.canAct} 
                              className={`text-[10px] font-black px-2 py-1 rounded bg-orange-700 hover:bg-orange-600 text-white transition-colors`}
                            >
                              2 MAINS ({versatileDice})
                            </button>
                          )}
                        </div>
                      )}

                      {/* --- 2. LES POTIONS OFFICIELLES ET CUSTOM --- */}
                      {((specialRule && specialRule.action === "Boire") || (itemData.damage?.damage_type?.name === "Healing" && (itemData.equipment_category?.name === "Potion" || itemData.properties?.some((p:any) => p.name === "Consumable")))) && (
                        <button
                          onClick={async () => {
                            const healDice = specialRule ? specialRule.heal : itemData.damage.damage_dice;
                            const match = healDice.match(/(\d+)d(\d+)(?:\+(\d+))?/);
                            let amount = 0;
                            if (match) {
                              const qty = parseInt(match[1]);
                              const faces = parseInt(match[2]);
                              const bonus = match[3] ? parseInt(match[3]) : 0;
                              amount = (await roll3DDice(`${qty}d${faces}`)) + bonus;
                            } else {
                              amount = parseInt(healDice) || 5; // Fallback si texte fixe
                            }
                            
                            useCharacterStore.getState().heal(amount);
                            removeItem(item.id); // La potion disparaît !
                            await supabase.from('campaign_logs').insert({ campaign_id, message: `🧪 ${name} boit [${item.name}] et récupère ${amount} PV !` });
                          }}
                          disabled={campaign?.in_combat && (!isMyTurn || hasAttacked || !condFlags.canAct)}
                          className={`text-[10px] font-black px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white`}
                        >
                          BOIRE ({specialRule ? specialRule.heal : itemData.damage.damage_dice})
                        </button>
                      )}

                      {/* --- 3. OBJETS MAGIQUES / Lancer (Custom & Officiels) --- */}
                      {item.isEquipped && campaign?.in_combat && !specialRule && itemData.damage && itemData.damage.damage_type?.name !== "Healing" && itemData.equipment_category?.name !== "Weapon" && (
                        <button
                          onClick={() => {
                            handleWeaponAttack(item);
                            // Si c'est à usage unique, il disparaît
                            if (itemData.properties?.some((p:any) => p.name === "Consumable")) removeItem(item.id);
                          }}
                          disabled={!isMyTurn || hasAttacked || !condFlags.canAct || outOfRange}
                          className={`text-[10px] font-black px-2 py-1 rounded ${outOfRange ? 'bg-red-950/50 text-red-500 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-500 text-white'}`}
                        >
                          {outOfRange ? `TROP LOIN` : `UTILISER MAGIE (${itemData.damage.damage_dice})`}
                        </button>
                      )}

                      {/* Cas spécifique des fioles d'acide officielles */}
                      {specialRule && specialRule.action === "Lancer" && item.isEquipped && campaign?.in_combat && (
                        <button
                          onClick={() => {
                            const thrownItem = { ...item, data: { ...itemData, damage: { damage_dice: specialRule.dice, damage_type: { name: specialRule.type } }, range: { normal: specialRule.range } } };
                            handleWeaponAttack(thrownItem);
                            removeItem(item.id); 
                          }}
                          disabled={!isMyTurn || hasAttacked || !condFlags.canAct || outOfRange}
                          className={`text-[10px] font-black px-2 py-1 rounded ${outOfRange ? 'bg-red-950/50 text-red-500 cursor-not-allowed' : 'bg-rose-600 hover:bg-rose-500 text-white'}`}
                        >
                          {outOfRange ? `TROP LOIN` : `LANCER (${specialRule.dice})`}
                        </button>
                      )}

                      <button onClick={async () => { if (window.confirm(`Jeter [${item.name}] ?`)) removeItem(item.id); }} className="text-stone-600 hover:text-red-700 font-black px-1 ml-1 transition-colors">×</button>
                    </div>
                  </div>
                  <div className="pl-10 text-[10px] text-stone-500 italic line-clamp-1">
                    {item.data?.desc ? item.data.desc[0] : (item.data?.damage?.damage_dice ? `Arme : ${item.data.damage.damage_dice} dégâts` : (item.description?.[0] || "Équipement de voyage"))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SORTS */}
        <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 backdrop-blur-md shadow-inner">
          <h2 className="text-xl font-bold font-serif text-red-400 border-b border-stone-800 pb-2 mb-3">Sorts</h2>

          {spellSlots && Object.keys(spellSlots).length > 0 && (
            <div className="mb-4 p-2 bg-stone-950/60 rounded-lg border border-red-900/40">
              <div className="flex flex-wrap gap-2">
                {Object.entries(spellSlots)
                  .filter(([, slot]: any) => slot.max > 0)
                  .sort(([a], [b]) => parseInt(a) - parseInt(b))
                  .map(([lvl, slot]: any) => (
                    <div key={lvl} className="flex flex-col items-center bg-stone-900 border border-red-900/50 rounded-lg px-2 py-1 min-w-[40px]">
                      <span className="text-[9px] text-red-400 font-black uppercase mb-1">Niv {lvl}</span>
                      <span className={`text-xs font-mono font-bold ${slot.current === 0 ? 'text-red-500' : 'text-amber-100'}`}>
                        {slot.current}/{slot.max}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            {spells.map((spell: any) => {
              const spellData = spell.data || spell;
              const isCombatLocked = campaign_id && !campaign?.in_combat && !!spellData.damage;
              const isLevelTooHigh = spellData.level > 0 && spellData.level > maxSpellLevel;
              
              const availableSlots = Object.entries(spellSlots || {})
                .filter(([lvl, slot]: any) => parseInt(lvl) >= spellData.level && slot.current > 0)
                .map(([lvl]) => parseInt(lvl))
                .sort((a, b) => a - b);

              const isSlotUnavailable = spellData.level > 0 && availableSlots.length === 0;
              const isBlocked = isLevelTooHigh || isSlotUnavailable;
              const spellKey = spellData.index || spell.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '-');
              const spellConditionId = SPELL_TO_CONDITION[spellKey];
              const isCombatSpell = spellData.damage || spellData.dc || spellConditionId;

              const spellDescText = (spellData.desc || []).join(" ");
              const rangeStr = spellData.range || spell.range || ""; 
              const spellMaxRange = extractRangeInCases(rangeStr + " " + spellDescText);
              const spellOutOfRange = distanceToTarget !== null && distanceToTarget > spellMaxRange;

              let hitCondition = null;
              if (spellData.dc?.dc_type?.name) hitCondition = `🛡️ JS : ${spellData.dc.dc_type.name} (DD ${spellStats.dc})`;
              else if (spellData.damage && !spellData.dc) hitCondition = `🎯 Atq : +${spellStats.attack}`;
              else if (spellData.heal_at_slot_level || (spellData.desc && spellData.desc.join(" ").toLowerCase().includes("soigne")) || (spell.description && spell.description.join(" ").toLowerCase().includes("soigne"))) hitCondition = `💚 Soin`;

              const engineSpellAdvantage = checkAdvantage(activeConditions, 'attack.spell');
              const finalSpellCondition = combineRollConditions(rollCondition, engineSpellAdvantage);
              const hasSpellAdv = finalSpellCondition !== 'normal';

              return (
                <div key={spell.id} className={`flex flex-col p-1.5 rounded border bg-stone-900 transition-all ${isLevelTooHigh ? 'border-red-900/50 opacity-40' : 'border-stone-800'}`}>
                  <div className="flex justify-between items-center w-full">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                          spellData.level === 0 ? 'bg-stone-800 text-stone-400' : 'bg-red-900/50 text-amber-100'
                        }`}>
                          {spellData.level === 0 ? 'Tour' : `L${spellData.level}`}
                        </span>
                        <div className="shrink-0 opacity-90">{getSpellIcon(spell, "w-4 h-4 text-xs")}</div>
                        <span onClick={() => setSelectedDetail(spell)} className={`cursor-pointer hover:underline text-sm font-bold ${isBlocked ? 'text-stone-500' : 'text-stone-300 hover:text-red-400'}`}>
                          {spell.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {spellData.level > 0 && availableSlots.length > 0 && !isBlocked && (
                        <select id={`slot-select-${spell.id}`} className="bg-stone-950 border border-red-900/50 text-amber-100 text-[10px] rounded px-1 py-0.5 outline-none font-bold cursor-pointer" defaultValue={availableSlots[0]}>
                          {availableSlots.map((slotLvl) => (
                            <option key={slotLvl} value={slotLvl}>Slot {slotLvl}</option>
                          ))}
                        </select>
                      )}

                      {/* BOUTON PARTAGER */}
                      <button onClick={() => shareToChat(spell.name, "✨", spellDescText || "Un sortilège magique.")} className="text-stone-400 hover:text-amber-100 bg-stone-800 hover:bg-stone-700 p-1 rounded" title="Partager dans le chat">📢</button>

                      {isCombatSpell && campaign?.in_combat && !isCombatLocked && (
                        <button
                          onClick={async () => {
                            if (hp?.current <= 0) return // alert(" Vous êtes inconscient !");
                            if (!isMyTurn) return // alert("Ce n'est pas votre tour !");
                            if (!condFlags.canAct) return // alert("Vous êtes incapable d'agir !");

                            const selectEl = document.getElementById(`slot-select-${spell.id}`) as HTMLSelectElement;
                            const chosenSlot = selectEl ? parseInt(selectEl.value) : spellData.level;

                            const spellText = (spellData.desc?.join(" ") || spell.description?.join(" ") || "").toLowerCase();
                            const rangeStr = spellData.range || "";
                            const maxRange = extractRangeInCases(rangeStr + " " + spellText);
                            const myToken = (campaign?.map_state?.tokens || []).find((tok: any) => tok.id === id);

                            let targetsToHit: any[] = [];
                            const aoeMatch = spellText.match(/(sphere|cone|cylinder|line|radius|cube|zone|cercle|rayon)/i);

                            const MULTI_SHOT_SPELLS: Record<string, (lvl: number, slot: number) => { count: number, damagePerShot: string }> = {
                              "eldritch-blast": (lvl, slot) => ({ count: lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1, damagePerShot: "1d10" }),
                              "magic-missile": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 1), damagePerShot: "1d4+1" }),
                              "scorching-ray": (lvl, slot) => ({ count: 3 + Math.max(0, slot - 2), damagePerShot: "2d6" })
                            };
                            const multiShotConfig = MULTI_SHOT_SPELLS[spellKey];

                            if (multiShotConfig) {
                              const { count } = multiShotConfig(level, chosenSlot);
                              
                              for (let i = 0; i < count; i++) {
                                const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange);
                                if (caughtTokens && caughtTokens.length > 0) {
                                  const hitTarget = campaign.combat_state.combatants.find((c: any) => c.id === caughtTokens[0].id);
                                  if (hitTarget) targetsToHit.push(hitTarget);
                                }
                              }
                            } else if (aoeMatch) {
                               const loweredSpellText = spellText.toLowerCase();
                               let aoeType = 'circle';
                               if (loweredSpellText.includes('cone') || loweredSpellText.includes('cône')) aoeType = 'cone';
                               else if (loweredSpellText.includes('cube') || loweredSpellText.includes('square')) aoeType = 'cube';
                               else if (loweredSpellText.includes('line') || loweredSpellText.includes('ligne')) aoeType = 'line';
                               
                               let aoeSize = 20; 
                               const sizeMatch = loweredSpellText.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres|mètre|m)(?:\b|\s|\.|,)/i);
                               if (sizeMatch) {
                                  aoeSize = parseInt(sizeMatch[1]);
                                  const unit = sizeMatch[2].toLowerCase();
                                  if (unit.startsWith('m')) {
                                     aoeSize = Math.round(aoeSize * 3.28); 
                                  }
                               }
                               const sizeCases = Math.max(1, Math.ceil(aoeSize / 5));

                               const caughtTokens = await requestAoETargets(aoeType, sizeCases, myToken, maxRange);
                               targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id));
                            } else {
                               const caughtTokens = await requestAoETargets('single', 1, myToken, maxRange);
                               targetsToHit = campaign.combat_state.combatants.filter((c: any) => caughtTokens.some((t:any) => t.id === c.id));
                            }

                            targetsToHit = targetsToHit.filter(t => t.id !== id);
                            if (targetsToHit.length === 0) return;

                            castSpell(spell, chosenSlot);
                            let logMsg = `🔥 ${name} incante [${spell.name}]. `;
                            let updatedCombatants = [...campaign.combat_state.combatants];
                            let gainedXp = 0;

                            if (aoeMatch) logMsg += `(Sort de zone sur ${targetsToHit.length} cibles) `;

                            const targets = targetsToHit;

                            const damageType = spellData.damage?.damage_type?.index || spellData.damage?.damage_type?.name;

                            // 1. Grouped Saves pour zone (5 cibles = 5d20 lancés d'un coup)
                            let groupedSaves: number[] = [];
                            if (spellData.dc && targets.length > 0) {
                               const { rawResults } = await roll3DDiceDetailed(`${targets.length}d20`);
                               groupedSaves = rawResults.map(r => r.value);
                            }

                            // 2. Dégâts uniques globaux pour les sorts de Zone (AoE)
                            let globalDamage: number | null = null;
                            if (aoeMatch && spellData.damage) {
                               const rawDamageStr = getScaledDamage(spell, level, chosenSlot);
                               const dmgMatch = rawDamageStr?.match(/(\d+)d(\d+)/);
                               if (dmgMatch) {
                                 const diceCount = parseInt(dmgMatch[1]);
                                 const face = parseInt(dmgMatch[2]);
                                 const bonusMatch = rawDamageStr?.match(/\+\s*(\d+|MOD)/i);
                                 let flatBonus = bonusMatch ? (bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(level) : parseInt(bonusMatch[1])) : 0;
                                 globalDamage = (await roll3DDice(`${diceCount}d${face}`)) + flatBonus;
                               }
                            }

                            for (const target of targets) {
                              const tIndex = updatedCombatants.findIndex(c => c.id === target.id);
                              let t = { ...updatedCombatants[tIndex] }; 
                              let isHit = false;
                              let damageToApply = 0;
                              let isCrit = false;
                              let logDetail = `\n➤ Sur ${t.name}: `;

                              if (spellData.damage && !spellData.dc) {
                                const engineCond = checkAdvantage(activeConditions, 'attack.spell');
                                const finalCond = combineRollConditions(rollCondition, engineCond);
                                
                                let baseRoll = 0;
                                let rollLog = "";
                                if (finalCond === 'normal') {
                                  const { rawResults } = await roll3DDiceDetailed("1d20");
                                  baseRoll = rawResults[0]?.value || 0;
                                  rollLog = `${baseRoll}`;
                                } else {
                                  const { rawResults } = await roll3DDiceDetailed("2d20");
                                  const r1 = rawResults[0]?.value || 0;
                                  const r2 = rawResults[1]?.value || 0;
                                  baseRoll = finalCond === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
                                  rollLog = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                                }

                                const totalHit = baseRoll + spellStats.attack;
                                const targetAC = t.ac || 10;
                                const rollFormula = `1d20 ${spellStats.attack >= 0 ? "+" : "-"} ${Math.abs(spellStats.attack)}`;
                                logDetail += `Jet d'attaque 🎲 ${rollFormula} -> ${totalHit} (vs CA ${targetAC}). `;
                                isHit = baseRoll === 20 || totalHit >= targetAC;
                                isCrit = baseRoll === 20;

                              } else if (spellData.dc) {
                                const statName = spellData.dc.dc_type?.name || spellData.dc.dc_type?.index || "wis";
                                const statKey = statName.toLowerCase().substring(0, 3);
                                let targetScore = 10;
                                if (t.stats && t.stats[statKey] !== undefined) targetScore = t.stats[statKey];
                                else if (t[statKey] !== undefined) targetScore = t[statKey];
                                
                                const saveMod = Math.floor((targetScore - 10) / 2);
                                const d20 = groupedSaves.length > 0 ? groupedSaves.shift()! : ((await roll3DDiceDetailed("1d20")).rawResults[0]?.value || 10);
                                const totalSave = d20 + saveMod;
                                
                                logDetail += `JS ${statKey.toUpperCase()} (DD ${spellStats.dc}): 🎲 1d20 ${saveMod >= 0 ? '+' : '-'} ${Math.abs(saveMod)} -> ${totalSave}. `;
                                isHit = totalSave < spellStats.dc;
                              } else {
                                isHit = true;
                              }

                              if (isHit) {
                                if (spellData.damage) {
                                  const rawDamageStr = multiShotConfig ? multiShotConfig(level, chosenSlot).damagePerShot : getScaledDamage(spell, level, chosenSlot);
                                  
                                  const dmgMatch = rawDamageStr?.match(/(\d+)d(\d+)/);
                                  if (dmgMatch) {
                                    let diceCount = parseInt(dmgMatch[1]) * (isCrit ? 2 : 1);
                                    const face = parseInt(dmgMatch[2]);
                                    const bonusMatch = rawDamageStr?.match(/\+\s*(\d+|MOD)/i);
                                    let flatBonus = 0;
                                    if (bonusMatch) flatBonus = bonusMatch[1].toUpperCase() === "MOD" ? spellStats.attack - calculateProficiencyBonus(level) : parseInt(bonusMatch[1]);
                                    
                                    let rawDmg = flatBonus;
                                    if (globalDamage !== null && !isCrit) {
                                       rawDmg = globalDamage;
                                    } else {
                                       rawDmg += await roll3DDice(`${diceCount}d${face}`);
                                    }
                                    
                                    const dmgFormula = `${diceCount}d${face} ${flatBonus >= 0 ? "+" : "-"} ${Math.abs(flatBonus)}`;
                                    damageToApply = applyResistances(rawDmg, damageType, t);
                                    
                                    if (damageToApply === 0) logDetail += `🛡️ Immunisé ! (0 dégât) `;
                                    else if (damageToApply < rawDmg) logDetail += `🩸 Touché (Résistance) : (💥 ${dmgFormula} -> ${damageToApply}) dégâts. `;
                                    else if (damageToApply > rawDmg) logDetail += `🩸 Touché (Vulnérabilité) : (💥 ${dmgFormula} -> ${damageToApply}) dégâts ! `;
                                    else logDetail += isCrit ? `🎯 CRITIQUE (💥 ${dmgFormula} -> ${damageToApply}) ! ` : `🩸 Touché (💥 ${dmgFormula} -> ${damageToApply}). `;

                                    t.hp = Math.max(0, (typeof t.hp === 'object' ? t.hp.current : t.hp) - damageToApply);
                                  }
                                } else {
                                  logDetail += `✨ Succès.`;
                                }

                                if (spellConditionId && CONDITIONS_DB[spellConditionId]) {
                                  const def = CONDITIONS_DB[spellConditionId];
                                  const newCond = { id: def.id, name: def.name, startRound: campaign.combat_state.round || 1, durationRounds: def.duration };
                                  t.active_conditions = [...(t.active_conditions || []), newCond];
                                  logDetail += ` [État: ${def.name}]`;
                                }

                                if (damageToApply > 0 && t.active_conditions?.some((c:any) => c.id === "concentration")) {
                                  const conMod = Math.floor((((t.stats?.con || t.constitution || 10) - 10) / 2));
                                  const dc = Math.max(10, Math.floor(damageToApply / 2));
                                  const roll = await roll3DDice("1d20");
                                  if (roll + conMod < dc) {
                                    t.active_conditions = t.active_conditions.filter((c:any) => c.id !== "concentration");
                                    logDetail += ` 🧠 Perte de concentration (Jet: 1d20 ${conMod >= 0 ? '+' : '-'} ${Math.abs(conMod)} -> ${roll + conMod} vs DD ${dc}) !`;
                                  } else {
                                    logDetail += ` 🧠 Concentration maintenue (Jet: 1d20 ${conMod >= 0 ? '+' : '-'} ${Math.abs(conMod)} -> ${roll + conMod} vs DD ${dc}).`;
                                  }
                                }

                                if (t.is_monster && t.hp <= 0) {
                                  logDetail += ` 💀 MEURT !`;
                                  gainedXp += (t.data?.xp || t.xp || 0);
                                }
                              } else {
                                logDetail += spellData.dc ? `✅ Réussi ! (Esquivé/Résisté)` : `🛡️ Raté (CA: ${t.ac || 10}).`;
                              }

                              updatedCombatants[tIndex] = t;
                              logMsg += logDetail;
                            }

                            if (spellData.concentration === true || spellData.concentration === "true") {
                              const concDef = CONDITIONS_DB["concentration"];
                              const newConc = { id: concDef.id, name: concDef.name, startRound: campaign.combat_state.round || 1, durationRounds: null };
                              handleAddCondition("concentration"); 
                              updatedCombatants = updatedCombatants.map((c: any) => {
                                if (c.id === id) { 
                                  const otherConds = (c.active_conditions || []).filter((e: any) => e.id !== "concentration");
                                  return { ...c, active_conditions: [...otherConds, newConc] };
                                }
                                return c;
                              });
                            }

                            const aliveMonsters = updatedCombatants.filter((c: any) => c.is_monster && c.hp > 0);
                            let newTurnIndex = campaign.combat_state.turn_index;
                            let endTurnLog = "";

                            if (aliveMonsters.length === 0) {
                              endTurnLog = `🏆 Victoire ! FIN DU COMBAT.`;
                              await supabase.from('campaigns').update({
                                combat_state: { ...campaign.combat_state, turn_index: 0, combatants: updatedCombatants },
                                in_combat: false
                              }).eq('id', campaign_id);
                            } else {
                              newTurnIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
                              let safetyCounter = 0;
                              while (updatedCombatants[newTurnIndex]?.is_monster && updatedCombatants[newTurnIndex]?.hp <= 0 && safetyCounter < updatedCombatants.length) {
                                newTurnIndex = (newTurnIndex + 1) % updatedCombatants.length;
                                safetyCounter++;
                              }
                              await supabase.from('campaigns').update({
                                combat_state: { ...campaign.combat_state, turn_index: newTurnIndex, combatants: updatedCombatants }
                              }).eq('id', campaign_id);
                              endTurnLog = `🔔 C'est à ${updatedCombatants[newTurnIndex].name}.`;
                            }

                            if (gainedXp > 0) {
                              const newXp = (xp || 0) + gainedXp;
                              useCharacterStore.setState({ xp: newXp });
                              await supabase.from('characters').update({ xp: newXp }).eq('id', id);
                              logMsg += ` (+${gainedXp} XP)`;
                            }

                            await supabase.from('campaign_logs').insert([
                              { campaign_id, message: logMsg },
                              { campaign_id, message: endTurnLog }
                            ]);
                            
                            setRollCondition('normal');
                            setHasAttacked(true);
                          }}
                          disabled={!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct || spellOutOfRange}
                          className={`text-[10px] font-black px-2 py-1 rounded shadow ${
                            (!isMyTurn || hasAttacked || isBlocked || !condFlags.canAct)
                              ? 'bg-stone-950 text-stone-600 cursor-not-allowed border border-stone-800'
                              : spellOutOfRange ? 'bg-red-950/50 text-red-500 border border-red-900 cursor-not-allowed' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 shadow-[0_0_10px_rgba(153,27,27,0.3)] animate-pulse'
                          }`}
                          title={!condFlags.canAct ? 'Actions bloquées' : spellOutOfRange ? 'Cible hors de portée' : undefined}
                        >
                          {spellOutOfRange ? `TROP LOIN (${spellMaxRange}c)` : 'INCANTER'}
                        </button>
                      )}

                      {(!isCombatSpell || (!campaign?.in_combat && isCombatSpell)) && (
                        <button
                          onClick={async () => {
                            const selectEl = document.getElementById(`slot-select-${spell.id}`) as HTMLSelectElement;
                            const chosenSlot = selectEl ? parseInt(selectEl.value) : spellData.level;
                            castSpell(spell, chosenSlot);
                          }}
                          disabled={isCombatLocked || isBlocked}
                          className={`text-[10px] font-bold px-2 py-1 rounded text-amber-50 shadow ${
                            isCombatLocked || isBlocked
                              ? 'bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700'
                              : 'bg-red-900 border border-red-950 hover:bg-red-800'
                          }`}
                        >
                          Lancer
                        </button>
                      )}
                      <button onClick={async () => { if (window.confirm(`Oublier [${spell.name}] ?`)) removeSpell(spell.id); }} className="text-stone-600 hover:text-red-600 font-black px-1 ml-1 transition-colors">×</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* CARTE INTÉGRÉE ICI (SOUS LES SORTS) */}
      {campaign?.id && (
        <div className="h-[500px] md:h-[600px] mb-8 relative rounded-xl overflow-hidden border border-stone-800 shadow-2xl shadow-stone-950/50">
          <MapTab campaign={campaign} playerId={id || ""} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />
        </div>
      )}

      {/* CARACTÉRISTIQUES */}
      <section>
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {Object.entries(safeStats).map(([statName, score]) => {
            const modifier = calculateModifier(score as number);
            const engineCond = checkAdvantage(activeConditions, `roll.${statName}`);
            const finalCond = combineRollConditions(rollCondition, engineCond);
            const adv = finalCond !== 'normal';

            return (
              <div key={statName} className={`bg-stone-800/50 p-2 md:p-4 rounded-lg text-center border transition-all ${
                adv ? finalCond === 'avantage' ? 'border-amber-500/60' : 'border-red-500/60' : 'border-stone-800 shadow-inner'
              }`}>
                <h3 className="uppercase font-bold font-serif text-stone-400 mb-1 text-xs md:text-base">{statName}</h3>
                {adv && (
                  <p className={`text-[9px] font-black uppercase mb-0.5 ${finalCond === 'avantage' ? 'text-green-400' : 'text-red-400'}`}>
                    {finalCond === 'avantage' ? '▲ AVT' : '▼ DES'}
                  </p>
                )}
                <button
                  onClick={async () => {
                    let baseRoll = 0;
                    let rollLog = "";
                    if (finalCond === 'normal') {
                      const { rawResults } = await roll3DDiceDetailed("1d20");
                      baseRoll = rawResults[0]?.value || 0;
                      rollLog = `${baseRoll}`;
                    } else {
                      const { rawResults } = await roll3DDiceDetailed("2d20");
                      const r1 = rawResults[0]?.value || 0;
                      const r2 = rawResults[1]?.value || 0;
                      baseRoll = finalCond === 'avantage' ? Math.max(r1, r2) : Math.min(r1, r2);
                      rollLog = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                    }
                    const rollFormula = `1d20 ${modifier >= 0 ? "+" : "-"} ${Math.abs(modifier)}`;
                    addDiceLog(`${statName.toUpperCase()} : 🎲 ${rollFormula} -> ${baseRoll + modifier}${finalCond !== 'normal' ? ` (${finalCond})` : ''}`);
                    setRollCondition('normal');
                  }}
                  className="text-2xl md:text-4xl font-black text-amber-100 mb-2 hover:text-amber-400 cursor-pointer"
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