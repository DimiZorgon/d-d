import React from "react";
import { calculateModifier, calculateProficiencyBonus } from "../../../lib/dndMath";

export default function TabPlayer({
  activeChar,
  togglePlayerAbsence,
  removePlayer,
  handleAddXP,
  handleAddCurrency,
  updateCharacterStat,
  removePlayerItem
}: any) {
  if (!activeChar) return null;

  // -- CALCUL DES STATS MAGIQUES POUR LE MD --
  const profBonus = calculateProficiencyBonus(activeChar.level || 1);
  const charClass = (activeChar.class || 'guerrier').toLowerCase();
  
  let spellAttr = 'int';
  if (['clerc', 'druide', 'rôdeur', 'moine'].includes(charClass)) spellAttr = 'wis';
  if (['paladin', 'barde', 'sorcier', 'occultiste', 'warlock'].includes(charClass)) spellAttr = 'cha';
  
  const spellMod = calculateModifier(activeChar.stats?.[spellAttr] || 10);
  const spellDC = 8 + profBonus + spellMod;
  const spellAttack = profBonus + spellMod;

  return (
    <div className="max-w-4xl">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 border-b border-slate-800 pb-6 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-4xl font-black text-red-500">{activeChar.name}</h1>
            {activeChar.is_absent && <span className="bg-slate-700 text-slate-300 text-xs px-2 py-1 rounded font-bold uppercase tracking-widest">Absent 💤</span>}
          </div>
          <p className="text-slate-400 mb-2">{activeChar.race} • {activeChar.class} • Niveau {activeChar.level}</p>
          
          {/* 🔴 L'AFFICHAGE POUR LE MD DES STATS MAGIQUES */}
          <div className="flex gap-4 mb-3">
            <div className="bg-purple-900/30 border border-purple-800/50 px-3 py-1 rounded flex gap-3 text-sm">
              <span className="text-purple-400 font-black">DD Sort : <span className="text-white">{spellDC}</span></span>
              <span className="text-purple-800">|</span>
              <span className="text-purple-400 font-black">Atq Sort : <span className="text-white">+{spellAttack}</span></span>
            </div>
            <div className="bg-slate-800 border border-slate-700 px-3 py-1 rounded text-sm text-slate-300 font-bold">
              CA : <span className="text-white">{activeChar.armorClass || 10}</span>
            </div>
          </div>
          
          <div className="flex gap-2 mt-3">
            <button onClick={() => togglePlayerAbsence(activeChar.id, activeChar.is_absent)} className="text-xs bg-slate-800 hover:bg-slate-700 text-white px-3 py-1 rounded border border-slate-700 transition-colors">
              {activeChar.is_absent ? "🟢 Marquer comme Présent" : "💤 Marquer comme Absent"}
            </button>
            <button onClick={() => removePlayer(activeChar.id)} className="text-xs bg-red-900/50 hover:bg-red-800 text-red-200 px-3 py-1 rounded border border-red-900 transition-colors">
              ❌ Expulser de la campagne
            </button>
          </div>
        </div>
        
        {/* XP + OR */}
        <div className="flex gap-6 text-right">
          <div>
            <p className="text-xs text-slate-500 uppercase font-black mb-1">Expérience</p>
            <div className="flex items-center gap-2">
              <span className="text-3xl font-mono font-bold text-blue-400">{activeChar.xp}</span>
              <button 
                onClick={() => handleAddXP(activeChar.id, activeChar.xp, activeChar.name)} 
                className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg transition-colors shadow-lg"
              >
                + XP
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-black mb-1">Bourse du joueur</p>
            <div className="flex bg-slate-950 p-2 rounded-lg border border-slate-800 gap-3">
              {(['pc', 'pa', 'pe', 'po', 'pp'] as const).map(coin => (
                <div key={coin} className="flex flex-col items-center">
                  <span className={`text-[10px] font-black uppercase ${coin==='po'?'text-yellow-400':coin==='pp'?'text-slate-100':coin==='pa'?'text-slate-300':coin==='pe'?'text-blue-200':'text-orange-400'}`}>{coin}</span>
                  <span className="font-mono text-sm text-white mb-1">{activeChar.currency?.[coin] || 0}</span>
                  <button 
                    onClick={() => handleAddCurrency(activeChar.id, activeChar.currency, activeChar.name, coin)} 
                    className="text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-0.5 rounded border border-slate-600"
                  >
                    ±
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </header>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-200">❤️ Points de Vie</h3>
          <div className="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-slate-800 mb-4">
            <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.max(0, activeChar.hp.current - 1) } })} className="w-12 h-12 bg-red-900/40 text-red-500 rounded-lg text-2xl font-black">-</button>
            <div className="text-center">
              <span className="text-4xl font-mono font-black text-white">{activeChar.hp?.current || 0}</span>
              <span className="text-slate-600 text-xl ml-2">/ {activeChar.hp?.max || 0}</span>
            </div>
            <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.min(activeChar.hp.max, activeChar.hp.current + 1) } })} className="w-12 h-12 bg-green-900/40 text-green-500 rounded-lg text-2xl font-black">+</button>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl md:col-span-2">
          <div className="flex gap-4">
            <div className="flex-1">
              <h3 className="text-sm font-bold text-amber-500 mb-2 uppercase">Sac à dos</h3>
              <div className="flex flex-col gap-1">
                {activeChar.inventory?.length === 0 && <p className="text-xs italic text-slate-600">Vide</p>}
                {activeChar.inventory?.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-slate-800 px-2 py-1.5 rounded text-xs text-slate-200">
                    <span className="truncate pr-2">{item.name}</span>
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
                  <div key={idx} className="flex justify-between items-center bg-slate-800 px-2 py-1.5 rounded text-xs text-slate-200">
                    <span className="truncate pr-2">{spell.name}</span>
                    <button onClick={() => removePlayerItem(activeChar.id, idx, 'spells')} className="text-red-500 font-bold px-1">X</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}