/**
 * @file TabPlayer.tsx
 * L'onglet Maître de Jeu d'une fiche de joueur spécifique, incluant des macros d'attribution de ressources (XP, Or).
 */
import React, { useState } from "react";
import { calculateModifier, calculateProficiencyBonus, calculateArmorClass } from "../../../lib/dndMath";

/**
 * Table d'XP D&D 5e pour l'affichage de la progression.
 */
const XP_THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];

/**
 * Composant de supervision de la Fiche Personnage par le MD.
 * Permet donner de l'XP, modifier unitairement ses stats, le kicker de la partie, gérer son niveau d'absentéisme.
 *
 * @param props.activeChar - Le clone local DB de l'utilisateur visé.
 * @param props.togglePlayerAbsence - Flag pour marquer l'utilisateur Absent temporairement de la partie/timeline.
 * @param props.removePlayer - Déconnecter ou supprimer le personnage de la campagne.
 * @param props.handleAddXP - Méthode incrémentant la valeur Expérience.
 * @param props.handleAddCurrency - Méthode d'affectation monétaire au jour.
 * @param props.updateCharacterStat - Surcharge de caractéristiques absolues (ex: STR 12 -\> 16) d'un joueur par MD.
 * @param props.removePlayerItem - Le MD confisque un accessoire de son inventaire.
 * @returns Interface de surveillance active du Profil.
 */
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

  // -- CALCUL DES STATS MAGIQUES --
  const profBonus = calculateProficiencyBonus(activeChar.level || 1);
  const charClass = (activeChar.class || 'guerrier').toLowerCase();
  
  let spellAttr = 'int';
  if (['clerc', 'druide', 'rôdeur', 'moine'].includes(charClass)) spellAttr = 'wis';
  if (['paladin', 'barde', 'sorcier', 'occultiste', 'warlock'].includes(charClass)) spellAttr = 'cha';

  const currentAC = calculateArmorClass(activeChar.stats?.dex || 10, activeChar.inventory?.filter((i:any) => i.isEquipped) || []);
  
  const spellMod = calculateModifier(activeChar.stats?.[spellAttr] || 10);
  const spellDC = 8 + profBonus + spellMod;
  const spellAttack = profBonus + spellMod;

  // -- CALCUL DE LA PROGRESSION XP --
  const currentXp = activeChar.xp || 0; // Sécurité fallback à 0
  const currentLevel = activeChar.level || 1;
  const nextXp = XP_THRESHOLDS[currentLevel] || XP_THRESHOLDS[19]; // Palier du prochain niveau
  const prevXp = XP_THRESHOLDS[currentLevel - 1] || 0; // Palier du niveau actuel
  const xpPercent = Math.min(100, Math.max(0, ((currentXp - prevXp) / (nextXp - prevXp)) * 100));

  return (
    <div className="max-w-4xl">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 border-b border-slate-800 pb-6 gap-6">
        <div className="flex-1">
          
          {/* --- DEBUT DE LA ZONE AVATAR + NOM --- */}
          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-600 flex items-center justify-center shrink-0">
              {activeChar.avatar_url ? (
                <img src={activeChar.avatar_url} className="w-full h-full object-cover" alt="Avatar" />
              ) : (
                <span className="text-2xl">👤</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-4xl font-black text-red-500">{activeChar.name}</h1>
                {activeChar.is_absent && <span className="bg-slate-700 text-slate-300 text-xs px-2 py-1 rounded font-bold uppercase tracking-widest">Absent 💤</span>}
              </div>
              <p className="text-slate-400 mt-1">
                {activeChar.details?.background || 'Aventurier'} • {activeChar.race} • {activeChar.class} • Niveau {currentLevel}
              </p>
            </div>
          </div>
          {/* --- FIN DE LA ZONE AVATAR + NOM --- */}
          
          <div className="flex gap-4 mb-3">
            <div className="bg-purple-900/30 border border-purple-800/50 px-3 py-1 rounded flex gap-3 text-sm">
              <span className="text-purple-400 font-black">DD Sort : <span className="text-white">{spellDC}</span></span>
              <span className="text-purple-800">|</span>
              <span className="text-purple-400 font-black">Atq Sort : <span className="text-white">+{spellAttack}</span></span>
            </div>
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 text-center">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">CA</span>
              <p className="text-3xl font-black text-white">{currentAC}</p>
            </div>
          </div>
          
          <div className="flex gap-2 mt-3">
            <button onClick={() => togglePlayerAbsence(activeChar.id, activeChar.is_absent)} className="text-xs bg-slate-800 hover:bg-slate-700 text-white px-3 py-1 rounded border border-slate-700 transition-colors">
              {activeChar.is_absent ? "🟢 Marquer comme Présent" : "💤 Marquer comme Absent"}
            </button>
            <button onClick={() => removePlayer(activeChar.id)} className="text-xs bg-red-900/50 hover:bg-red-800 text-red-200 px-3 py-1 rounded border border-red-900 transition-colors">
              ❌ Expulser
            </button>
          </div>
        </div>
        
        {/* LA NOUVELLE ZONE XP + OR POUR LE MD */}
        <div className="flex flex-col md:flex-row gap-6 w-full lg:w-auto">
          <div className="flex-1 lg:flex-none flex flex-col justify-center">
            <p className="text-xs text-slate-500 uppercase font-black mb-1">Expérience</p>
            <div className="flex items-center justify-between lg:justify-end gap-3 mb-1">
              <span className="text-3xl font-mono font-bold text-blue-400">{currentXp}</span>
              <button 
                onClick={() => {
                  // Prompt the DM for the XP amount
                  const amountStr = prompt("Combien d'XP à ajouter/retirer ? (Ex: 50 ou -10)");
                  if (amountStr) {
                    const amount = parseInt(amountStr);
                    if (!isNaN(amount)) {
                       handleAddXP(activeChar.id, amount);
                    }
                  }
                }} 
                className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold px-2 py-1.5 rounded-lg transition-colors shadow-lg shrink-0"
              >
                ± XP
              </button>
            </div>
            
            {/* Barre de progression XP visible pour le MD */}
            <div className="w-full lg:w-48 bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-700 shadow-inner">
              <div 
                className="bg-blue-500 h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(59,130,246,0.8)]" 
                style={{ width: `${xpPercent}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[9px] text-slate-500 font-bold mt-1 uppercase">
              <span>Nv {currentLevel}</span>
              <span>{nextXp} (Nv {currentLevel + 1})</span>
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500 uppercase font-black mb-1">Bourse</p>
            <div className="flex bg-slate-950 p-2 rounded-lg border border-slate-800 gap-2 overflow-x-auto no-scrollbar-mobile">
              {(['pc', 'pa', 'pe', 'po', 'pp'] as const).map(coin => (
                <div key={coin} className="flex flex-col items-center">
                  <span className={`text-[10px] font-black uppercase ${coin==='po'?'text-yellow-400':coin==='pp'?'text-slate-100':coin==='pa'?'text-slate-300':coin==='pe'?'text-blue-200':'text-orange-400'}`}>{coin}</span>
                  <span className="font-mono text-sm text-white mb-1">{activeChar.currency?.[coin] || 0}</span>
                  <button 
                    onClick={() => {
                       // Prompt the DM for the coin amount
                       const amountStr = prompt(`Combien de ${coin.toUpperCase()} à ajouter/retirer ?`);
                       if (amountStr) {
                         const amount = parseInt(amountStr);
                         if (!isNaN(amount)) {
                            // Call handleAddCurrency with correct arguments: id, coinType, amount
                            handleAddCurrency(activeChar.id, coin, amount);
                         }
                       }
                    }} 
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
      
      <div className="flex flex-col gap-3">
              <div className="flex justify-between items-center bg-slate-900 p-3 rounded-xl border border-red-900/50">
                <span className="text-sm font-bold text-red-500">PV Actuels</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => updateCharacterStat(activeChar.id, 'hp.current', Math.max(0, (activeChar.hp?.current || 0) - 1))} className="bg-slate-800 text-red-500 font-black px-3 py-1 rounded hover:bg-slate-700">-</button>
                  <span className="text-2xl font-black text-white w-12 text-center">{activeChar.hp?.current || 0}</span>
                  <button onClick={() => updateCharacterStat(activeChar.id, 'hp.current', (activeChar.hp?.current || 0) + 1)} className="bg-slate-800 text-green-500 font-black px-3 py-1 rounded hover:bg-slate-700">+</button>
                </div>
              </div>
              
              <div className="flex justify-between items-center bg-slate-900 p-3 rounded-xl border border-slate-700">
                <span className="text-sm font-bold text-slate-400">PV Max</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => updateCharacterStat(activeChar.id, 'hp.max', Math.max(1, (activeChar.hp?.max || 1) - 1))} className="bg-slate-800 text-red-500 font-black px-2 py-1 rounded hover:bg-slate-700">-</button>
                  <span className="font-mono text-slate-300 w-8 text-center">{activeChar.hp?.max || 1}</span>
                  <button onClick={() => updateCharacterStat(activeChar.id, 'hp.max', (activeChar.hp?.max || 1) + 1)} className="bg-slate-800 text-green-500 font-black px-2 py-1 rounded hover:bg-slate-700">+</button>
                </div>
              </div>
            </div>
        
        {activeChar.resources && activeChar.resources.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl md:col-span-2 mb-8 mt-6">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-200">⚡ Ressources de Classe</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeChar.resources.map((res: any, idx: number) => (
                <div key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 flex justify-between items-center">
                  <span className="text-sm font-bold text-slate-300">{res.name}</span>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={async () => {
                        // The entire resources array needs to be sent to updateCharacterStat, not just the field string
                        const newRes = activeChar.resources.map((r:any) => r.id === res.id ? { ...r, current: Math.max(0, r.current - 1) } : r);
                        await updateCharacterStat(activeChar.id, 'resources', newRes);
                      }} 
                      className="w-6 h-6 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded flex items-center justify-center font-bold"
                    >-</button>
                    <span className="font-mono text-white font-bold">{res.current}/{res.max}</span>
                    <button 
                      onClick={async () => {
                        const newRes = activeChar.resources.map((r:any) => r.id === res.id ? { ...r, current: Math.min(r.max, r.current + 1) } : r);
                        await updateCharacterStat(activeChar.id, 'resources', newRes);
                      }} 
                      className="w-6 h-6 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded flex items-center justify-center font-bold"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl md:col-span-2 mt-6">
          <div className="flex flex-col md:flex-row gap-8">
            <div className="flex-1">
              <h3 className="text-sm font-bold text-amber-500 mb-3 uppercase border-b border-amber-900/30 pb-2">Sac à dos</h3>
              <div className="flex flex-col gap-1.5">
                {(!activeChar.inventory || activeChar.inventory.length === 0) && <p className="text-xs italic text-slate-600">Vide</p>}
                {activeChar.inventory?.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-slate-800 px-3 py-2 rounded-lg text-xs text-slate-200 border border-slate-700">
                    <span className="truncate pr-2 font-bold">{item.name}</span>
                    <button onClick={() => removePlayerItem(activeChar.id, item.id)} className="text-red-500 hover:text-red-400 font-bold px-2 text-lg leading-none">×</button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-purple-400 mb-3 uppercase border-b border-purple-900/30 pb-2">Grimoire</h3>
              <div className="flex flex-col gap-1.5">
                {(!activeChar.spells || activeChar.spells.length === 0) && <p className="text-xs italic text-slate-600">Vide</p>}
                {activeChar.spells?.map((spell: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-slate-800 px-3 py-2 rounded-lg text-xs text-slate-200 border border-slate-700">
                    <span className="truncate pr-2 font-bold">{spell.name}</span>
                    <button onClick={() => removePlayerItem(activeChar.id, spell.id)} className="text-red-500 hover:text-red-400 font-bold px-2 text-lg leading-none">×</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      
    </div>
  );
}