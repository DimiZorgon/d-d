import React from "react";
import { useCharacterStore, Currency } from "../../../lib/characterStore";
import { calculateModifier, rollD20Condition, rollDice, calculateProficiencyBonus, calculateArmorClass } from "../../../lib/dndMath";
import { supabase } from "../../../lib/supabaseClient";
import { XP_THRESHOLDS } from "./constants";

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
  handleUseItem,
  handleWeaponAttack,
}: any) {
  const { 
    name, level, hp, hitDice, stats, inventory, spells, currency, xp, spellSlots, 
    class: characterClass, deathSaves, rollDeathSave, getSpellStats, classResources, updateResource, 
    updateCurrency, shortRest, longRest, toggleEquip, removeItem, removeSpell, castSpell, addDiceLog
  } = useCharacterStore();

  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const spellStats = getSpellStats();

  const handleDeathSaveClick = async () => {
    if (campaign?.in_combat && !isMyTurn) return alert("Attendez votre tour !");
    
    await rollDeathSave();
    
    if (campaign?.in_combat) {
      setHasAttacked(true);
    }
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
          <p className="text-slate-400 mb-8 text-center italic">Vous êtes aux portes de la mort. Lancez un jet de sauvegarde à votre tour.</p>

          <div className="flex gap-12 mb-8">
            <div className="flex flex-col items-center gap-2">
              <span className="text-green-500 font-bold uppercase tracking-widest text-sm">Succès</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => (
                  <div key={`succ-${i}`} className={`w-8 h-8 rounded-full border-2 transition-all ${deathSaves.successes >= i ? 'bg-green-500 border-green-500 shadow-[0_0_10px_rgba(34,197,94,0.8)]' : 'bg-slate-900 border-green-900'}`}></div>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <span className="text-red-500 font-bold uppercase tracking-widest text-sm">Échecs</span>
              <div className="flex gap-3">
                {[1, 2, 3].map(i => (
                  <div key={`fail-${i}`} className={`w-8 h-8 rounded-full border-2 transition-all ${deathSaves.failures >= i ? 'bg-red-500 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]' : 'bg-slate-900 border-red-900'}`}></div>
                ))}
              </div>
            </div>
          </div>

          {deathSaves.successes >= 3 ? (
            <div className="bg-green-900/30 text-green-400 font-bold px-8 py-4 rounded-lg border border-green-600 animate-in zoom-in-95">STABILISÉ (Attendez d'être soigné)</div>
          ) : deathSaves.failures >= 3 ? (
            <div className="bg-red-950 text-red-500 font-black px-12 py-6 rounded-lg border border-red-700 text-3xl animate-in zoom-in-95">MORT</div>
          ) : (
            <button 
              onClick={handleDeathSaveClick} 
              disabled={campaign?.in_combat && hasAttacked} 
              className={`font-black px-8 py-4 rounded-xl text-xl shadow-[0_0_20px_rgba(185,28,28,0.5)] transition-all ${campaign?.in_combat && hasAttacked ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-red-700 hover:bg-red-600 text-white active:scale-95'}`}
            >
               LANCER LE JET DE MORT
            </button>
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
              <div className="flex justify-between text-[10px] text-slate-400 font-black mb-1">
                <span>XP: {xp}</span>
                <span>Prochain: {XP_THRESHOLDS[level] || "Max"}</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-700 shadow-inner">
                <div 
                  className="bg-blue-500 h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(59,130,246,0.8)]" 
                  style={{ 
                    width: `${Math.min(100, Math.max(0, ((xp - XP_THRESHOLDS[level - 1]) / ((XP_THRESHOLDS[level] || XP_THRESHOLDS[19]) - XP_THRESHOLDS[level - 1])) * 100))}%` 
                  }}
                ></div>
              </div>
            </div>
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
                <input type="number" value={currency?.[coin] || 0} onChange={(e) => updateCurrency(coin, Number(e.target.value))} className="w-10 bg-transparent text-center font-mono text-sm focus:outline-none focus:bg-slate-700 rounded text-slate-200" />
              )}
            </div>
          ))}
        </div>
      </header>

      <div className="mb-6">
        <div className="bg-slate-900 p-3 rounded-lg border border-blue-900/30">
          <div className="flex justify-between items-center mb-1">
             <p className="text-[10px] text-blue-400 font-bold uppercase">Ressource de Classe</p>
             <button onClick={() => {
                const newName = window.prompt("Nom de la ressource (ex: Ki, Rage...) :", classResources.label);
                const newMax = parseInt(window.prompt("Maximum :", classResources.max.toString()) || "0");
                if(newName && !isNaN(newMax)) {
                  updateResource(newMax); 
                  useCharacterStore.setState(s => ({ classResources: { label: newName, current: newMax, max: newMax } }));
                }
             }} className="text-[10px] text-slate-500 hover:text-blue-400">⚙️ Éditer</button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-300">{classResources.label}</span>
            <div className="flex items-center gap-2">
              <input 
                type="number" 
                value={classResources.current} 
                onChange={(e) => updateResource(parseInt(e.target.value))}
                className="w-12 bg-slate-800 text-center font-bold text-lg rounded text-white border border-slate-700"
              />
              <span className="text-slate-500 font-bold">/ {classResources.max}</span>
            </div>
          </div>
        </div>
      </div>

      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-700 p-4 rounded-lg flex justify-between items-center border border-slate-600 shadow-inner">
          <div>
            <h2 className="text-lg font-bold text-slate-300 mb-1">Points de Vie</h2>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">État de santé</p>
          </div>
          <div className="text-right">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-slate-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
            <button 
              disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0} 
              onClick={async () => { 
                if((hitDice?.current || 0) > 0) { 
                  const h = Math.max(1, rollDice(hitDice?.type || 8) + calculateModifier(safeStats.con)); 
                  shortRest(h); 
                  if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: `⛺ ${name} prend un Repos Court (1h) et récupère ${h} PV.` });
                } 
              }} 
              className="flex-1 flex flex-col items-center justify-center py-2 px-1 bg-amber-700 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg shadow-lg transition-all active:scale-95 border border-amber-500/30"
            >
              <span className="font-black text-sm">REPOS COURT</span>
              <span className="text-[10px] text-amber-200 font-bold mb-1">1 heure</span>
              <div className="bg-black/30 px-2 py-0.5 rounded text-xs font-mono text-amber-100">
                Dés : {hitDice?.current || 0}/{hitDice?.max || 1} (d{hitDice?.type || 8})
              </div>
            </button>

            <button 
              disabled={campaign?.in_combat} 
              onClick={async () => { 
                longRest(); 
                if (campaign_id) await supabase.from('campaign_logs').insert({ campaign_id, message: `🏕️ ${name} prend un Repos Long (8h). Santé, Dés de vie et Sorts restaurés !` });
              }} 
              className="flex-1 flex flex-col items-center justify-center py-2 px-1 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg shadow-lg transition-all active:scale-95 border border-indigo-500/30"
            >
              <span className="font-black text-sm">REPOS LONG</span>
              <span className="text-[10px] text-indigo-200 font-bold mb-1">8 heures</span>
              <div className="bg-black/30 px-2 py-0.5 rounded text-xs font-mono text-indigo-100">
                Restauration totale
              </div>
            </button>
          </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <section className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
          <div className="flex justify-between items-end mb-4 border-b border-slate-600 pb-2">
            <h2 className="text-xl font-bold text-amber-500">Sac à Dos</h2>
            <p className="text-sm text-slate-400">{totalWeight} lb</p>
          </div>
          <div className="flex flex-col gap-2">
            {inventory.map((item: any) => (
              <div key={item.id} className={`flex flex-col p-2 rounded border ${item.isEquipped ? 'bg-slate-800 border-red-500/50' : 'bg-slate-800 border-slate-600'}`}>
                <div className="flex justify-between items-center w-full">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={async () => { toggleEquip(item.id); }} 
                      className={`w-5 h-5 flex items-center justify-center rounded border text-xs ${item.isEquipped ? 'bg-red-600 border-red-600 text-white' : 'border-slate-500 text-transparent'}`}
                    >
                      ⚔️
                    </button>
                    <span onClick={() => setSelectedDetail(item)} className={`cursor-pointer hover:underline text-sm ${item.isEquipped ? 'text-red-400 font-bold' : 'text-slate-300'}`}>{item.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {(item.properties?.healing_dice || item.name.toLowerCase().includes("potion") || item.description?.join(" ").toLowerCase().includes("soin") || item.description?.join(" ").toLowerCase().includes("guéri")) && (
                      <button 
                        onClick={() => handleUseItem(item)} 
                        disabled={campaign?.in_combat && hasAttacked}
                        className={`text-[10px] font-black px-2 py-1 rounded shadow ${campaign?.in_combat && hasAttacked ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-green-600 hover:bg-green-500 text-white'}`}
                      >
                        UTILISER
                      </button>
                    )}
                    
                    {item.isEquipped && item.damage && campaign?.in_combat && (
                      <button 
                        onClick={() => handleWeaponAttack(item)} 
                        disabled={hasAttacked}
                        className={`text-[10px] font-black px-2 py-1 rounded shadow ${hasAttacked ? 'bg-slate-700 text-slate-500 cursor-not-allowed' : 'bg-red-600 hover:bg-red-500 text-white animate-pulse'}`}
                      >
                        {hasAttacked ? "ATTENTE" : "ATTAQUER"}
                      </button>
                    )}
                    <button 
                      onClick={async () => {
                        const confirm = window.confirm(`Voulez-vous vraiment jeter [${item.name}] ?`);
                        if (!confirm) return;
                        removeItem(item.id);
                        addDiceLog(`🗑️ Vous avez jeté [${item.name}].`);
                      }} 
                      className="text-slate-500 hover:text-red-500 font-bold px-2"
                    >
                      ×
                    </button>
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
              {Object.entries(spellSlots).map(([lvl, slot]: [string, any]) => (
                <div key={lvl} className="flex flex-col items-center bg-slate-800 px-2 py-1 rounded border border-slate-600">
                  <span className="text-[10px] text-purple-300 font-bold">Niv {lvl}</span>
                  <div className="text-xs font-mono text-purple-400">{slot.current}/{slot.max}</div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2">
            {spells.map((spell: any) => {
              const isCombatLocked = campaign_id && !campaign?.in_combat && spell.level > 0;
              
              let hitCondition = null;
              if (spell.dc?.dc_type?.name) {
                hitCondition = `🛡️ JS : ${spell.dc.dc_type.name} (DD ${spellStats.dc})`;
              } else if (spell.damage && !spell.dc) {
                hitCondition = `🎯 Atq : +${spellStats.attack}`;
              } else if (spell.heal_at_slot_level || (spell.description && spell.description.join(" ").toLowerCase().includes("soigne"))) {
                hitCondition = `💚 Soin`;
              }

              return (
                <div key={spell.id} className="flex flex-col p-2 rounded border bg-slate-800 border-slate-600">
                  <div className="flex justify-between items-center w-full">
                    <div className="flex items-center gap-3">
                      <span className="bg-purple-900/50 text-purple-300 text-[10px] px-1.5 py-0.5 rounded font-bold">L{spell.level}</span>
                      <span onClick={() => setSelectedDetail(spell)} className="cursor-pointer hover:underline text-sm text-slate-300 hover:text-purple-400 font-bold">{spell.name}</span>
                    </div>
                    
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {hitCondition && (
                        <span className="text-[10px] text-purple-300 bg-purple-900/40 px-2 py-1 rounded border border-purple-700/50 whitespace-nowrap">
                          {hitCondition}
                        </span>
                      )}

                      {spell.damage && campaign?.in_combat && targetId && !isCombatLocked && (
                         <button onClick={async () => {
                           if (hp?.current <= 0) return alert("💀 Vous êtes inconscient !");
                           if (!isMyTurn) return alert("Ce n'est pas votre tour !");
                           
                           const target = campaign?.combat_state?.combatants?.find((c: any) => c.id === targetId);
                           if (!target) return;

                           castSpell(spell);
                           let logMsg = `🔥 ${name} incante [${spell.name}] sur ${target.name}. `;
                           
                           let updatedCombatants = [...campaign.combat_state.combatants];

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
                                for(let i=0; i<diceCount; i++) damage += Math.floor(Math.random() * face) + 1;
                                
                                logMsg += baseRoll === 20 ? `🎯 CRITIQUE ! Dégâts : ${damage} 🩸.` : `🩸 Touché ! Dégâts : ${damage}.`;
                                
                                updatedCombatants = updatedCombatants.map((c:any) => {
                                  if(c.id === targetId) {
                                     if(c.is_monster) {
                                         return { ...c, hp: Math.max(0, c.hp - damage) }
                                     } else {
                                         const currentHp = c.hp?.current || 0;
                                         return { ...c, hp: { ...c.hp, current: Math.max(0, currentHp - damage) } };
                                     }
                                  }
                                  return c;
                                });

                                if(!target.is_monster) {
                                   const { data: charData } = await supabase.from('characters').select('hp').eq('id', targetId).single();
                                   if(charData) await supabase.from('characters').update({ hp: { ...charData.hp, current: Math.max(0, charData.hp.current - damage) } }).eq('id', targetId);
                                }
                              } else {
                                logMsg += `🛡️ Raté ! (CA de la cible : ${targetAC}).`;
                              }
                           } else if (spell.dc) {
                             logMsg += `🛡️ La cible doit réussir un Jet de ${spell.dc.dc_type.name} (DD ${spellStats.dc}) !`;
                           }
                           
                           const nextIndex = (campaign.combat_state.turn_index + 1) % updatedCombatants.length;
                           const nextActor = updatedCombatants[nextIndex];
                           logMsg += ` 🔔 Fin du tour, c'est à ${nextActor.name}.`;

                           const newState = { 
                               ...campaign.combat_state, 
                               turn_index: nextIndex, 
                               combatants: updatedCombatants 
                            };
                           
                           // 🔴 ALARME ICI AUSSI
                           const { error } = await supabase.from('campaigns').update({ combat_state: newState }).eq('id', campaign_id);
                           if (error) alert("🚨 Erreur d'enregistrement du sort : " + error.message);

                           await supabase.from('campaign_logs').insert({ campaign_id, message: logMsg });
                           setHasAttacked(true);
                         }} className="bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-black px-2 py-1 rounded shadow">INCANTER</button>
                      )}
                      
                      {(!spell.damage || !campaign?.in_combat) && (
                        <button onClick={() => castSpell(spell)} disabled={isCombatLocked} className={`text-[10px] font-bold px-2 py-1 rounded text-white shadow ${isCombatLocked ? 'bg-slate-700 opacity-50 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-500'}`} title={isCombatLocked ? "Seulement utilisable en combat" : "Lancer"}>
                          {isCombatLocked ? '🔒' : 'Lancer'}
                        </button>
                      )}
                      <button 
                        onClick={async () => {
                          const confirm = window.confirm(`Voulez-vous vraiment oublier le sort [${spell.name}] ?`);
                          if (!confirm) return;
                          removeSpell(spell.id);
                        }} 
                        className="text-slate-500 hover:text-red-500 font-bold px-1 ml-1"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="mb-4 flex justify-center gap-2">
        <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
        <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
        <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
      </section>
      
      <section>
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {Object.entries(safeStats).map(([statName, score]) => {
            const modifier = calculateModifier(score as number);
            return (
              <div key={statName} className="bg-slate-700 p-2 md:p-4 rounded-lg text-center border border-slate-600">
                <h3 className="uppercase font-bold text-slate-400 mb-1 text-xs md:text-base">{statName}</h3>
                <button onClick={() => {
                  const { baseRoll } = rollD20Condition(rollCondition);
                  addDiceLog(`${statName.toUpperCase()} : ${baseRoll} ${modifier >= 0 ? "+" : ""}${modifier} = ${baseRoll + modifier}`);
                  setRollCondition('normal');
                }} className="text-2xl md:text-4xl font-black text-slate-100 mb-2 hover:text-blue-400 cursor-pointer">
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