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
    class: characterClass,
    updateCurrency, shortRest, longRest, toggleEquip, removeItem, removeSpell, castSpell, addDiceLog
  } = useCharacterStore();

  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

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

      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* POINTS DE VIE (Version Compacte) */}
        <div className="bg-slate-700 p-4 rounded-lg flex justify-between items-center border border-slate-600 shadow-inner">
          <div>
            <h2 className="text-lg font-bold text-slate-300 mb-1">Points de Vie</h2>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">
              État de santé
            </p>
          </div>
          <div className="text-right">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1)/4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-slate-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        {/* REPOS (Version Compacte & Informative) */}
        <div className="flex gap-2 w-full">
            {/* BOUTON REPOS COURT */}
            <button 
              disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0} 
              onClick={async () => { 
                if((hitDice?.current || 0) > 0) { 
                  const h = Math.max(1, rollDice(hitDice?.type || 8) + calculateModifier(safeStats.con)); 
                  const newHpValue = Math.min(hp?.max || 10, (hp?.current || 0) + h);
                  const newHitDiceValue = Math.max(0, (hitDice?.current || 1) - 1);

                  shortRest(h); 
                  
                  if (id) {
                    await supabase.from('characters').update({ 
                      hp: { max: hp?.max || 10, current: newHpValue }, 
                      hit_dice: { max: hitDice?.max || 1, current: newHitDiceValue, type: hitDice?.type || 8 }
                    }).eq('id', id);
                  }
                  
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

            {/* BOUTON REPOS LONG */}
            <button 
              disabled={campaign?.in_combat} 
              onClick={async () => { 
                const maxHp = hp?.max || 10;
                const maxHitDice = hitDice?.max || 1;
                
                const restoredSlots = { ...spellSlots };
                Object.keys(restoredSlots).forEach((lvl) => restoredSlots[Number(lvl)].current = restoredSlots[Number(lvl)].max);

                longRest(); 
                
                if (id) {
                  await supabase.from('characters').update({ 
                    hp: { max: maxHp, current: maxHp }, 
                    hit_dice: { max: maxHitDice, current: maxHitDice, type: hitDice?.type || 8 }, 
                    spell_slots: restoredSlots 
                  }).eq('id', id);
                }
                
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
                      onClick={async () => {
                        toggleEquip(item.id);
                        const updatedInv = inventory.map((i: any) => i.id === item.id ? { ...i, isEquipped: !i.isEquipped } : i);
                        if (id) {
                          await supabase.from('characters').update({ inventory: updatedInv }).eq('id', id);
                        }
                      }} 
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
                        const updatedInv = inventory.filter((i: any) => i.id !== item.id);
                        if (id) {
                          await supabase.from('characters').update({ inventory: updatedInv }).eq('id', id);
                        }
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
                      <button 
                        onClick={async () => {
                          const confirm = window.confirm(`Voulez-vous vraiment oublier le sort [${spell.name}] ?`);
                          if (!confirm) return;
                          removeSpell(spell.id);
                          const updatedSpells = spells.filter((s: any) => s.id !== spell.id);
                          if (id) {
                            await supabase.from('characters').update({ spells: updatedSpells }).eq('id', id);
                          }
                        }} 
                        className="text-slate-500 hover:text-red-500 font-bold px-1"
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