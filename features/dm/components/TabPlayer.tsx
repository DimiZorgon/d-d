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

  const currentAC = calculateArmorClass(activeChar.stats?.dex || 10, activeChar.inventory?.filter((i: any) => i.isEquipped) || []);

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
    <div className="max-w-4xl animate-in fade-in">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-10 border-b border-stone-800 pb-10 gap-8">
        <div className="flex-1">

          {/* --- DEBUT DE LA ZONE AVATAR + NOM --- */}
          <div className="flex items-center gap-6 mb-6">
            <div className="w-20 h-20 rounded-full overflow-hidden bg-stone-950 border-2 border-stone-800 flex items-center justify-center shrink-0 shadow-inner">
              {activeChar.avatar_url ? (
                <img src={activeChar.avatar_url} className="w-full h-full object-cover grayscale-[0.2] hover:grayscale-0 transition-all" alt="Avatar" />
              ) : (
                <span className="text-3xl">👤</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-4">
                <h1 className="text-4xl font-black text-red-700 font-serif uppercase tracking-tighter">{activeChar.name}</h1>
                {activeChar.is_absent && <span className="bg-stone-800 text-stone-500 text-[10px] px-2 py-1 rounded font-black uppercase tracking-widest border border-stone-700 shadow-sm">Absent 💤</span>}
              </div>
              <p className="text-stone-500 mt-1 font-serif italic text-lg">
                {activeChar.details?.background || 'Aventurier'} • {activeChar.race} • {activeChar.class} • Niveau {currentLevel}
              </p>
            </div>
          </div>
          {/* --- FIN DE LA ZONE AVATAR + NOM --- */}

          <div className="flex gap-4 mb-4">
            <div className="bg-stone-900 border border-red-900/20 px-4 py-2 rounded-xl flex gap-4 text-[11px] shadow-inner">
              <span className="text-red-700 font-black font-serif uppercase tracking-widest">DD Sort : <span className="text-amber-50 font-sans">{spellDC}</span></span>
              <span className="text-stone-800">|</span>
              <span className="text-red-700 font-black font-serif uppercase tracking-widest">Atq Sort : <span className="text-amber-50 font-sans">+{spellAttack}</span></span>
            </div>
            <div className="bg-stone-900 border border-stone-800 rounded-xl px-4 py-1 text-center shadow-md">
              <span className="text-[10px] text-stone-500 font-black uppercase tracking-[0.2em] font-serif">CA</span>
              <p className="text-3xl font-black text-amber-50 font-serif leading-none mt-1">{currentAC}</p>
            </div>
          </div>

          <div className="flex gap-2.5 mt-4">
            <button data-testid="btn-tabplayer-1" onClick={() => togglePlayerAbsence(activeChar.id, activeChar.is_absent)} className="text-[10px] font-black uppercase tracking-widest bg-stone-800 hover:bg-stone-700 text-stone-300 px-4 py-2 rounded-lg border border-stone-700 transition-all active:scale-95 shadow-md">
              {activeChar.is_absent ? "🟢 Présent" : "💤 Absent"}
            </button>
            <button data-testid="btn-tabplayer-2" onClick={() => removePlayer(activeChar.id)} className="text-[10px] font-black uppercase tracking-widest bg-red-950/40 hover:bg-red-900/50 text-red-700 px-4 py-2 rounded-lg border border-red-900/30 transition-all active:scale-95 shadow-md">
              ❌ Expulser
            </button>
          </div>
        </div>

        {/* LA NOUVELLE ZONE XP + OR POUR LE MD */}
        <div className="flex flex-col md:flex-row gap-8 w-full lg:w-auto">
          <div className="flex-1 lg:flex-none flex flex-col justify-center">
            <p className="text-[10px] text-stone-500 uppercase font-black mb-2 tracking-widest font-serif">Expérience</p>
            <div className="flex items-center justify-between lg:justify-end gap-4 mb-2">
              <span className="text-4xl font-black text-amber-500 font-serif tracking-tighter">{currentXp}</span>
              <button data-testid="btn-tabplayer-3"
                onClick={() => {
                  const amountStr = prompt("Combien d'XP à ajouter/retirer ? (Ex: 50 ou -10)");
                  if (amountStr) {
                    const amount = parseInt(amountStr);
                    if (!isNaN(amount)) { handleAddXP(activeChar.id, amount); }
                  }
                }}
                className="bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-amber-900/50 text-stone-300 text-[9px] font-black px-3 py-2 rounded-lg transition-all shadow-lg shrink-0 uppercase tracking-widest"
              >
                ± XP
              </button>
            </div>

            {/* Barre de progression XP visible pour le MD */}
            <div className="w-full lg:w-56 bg-stone-950 rounded-full h-3 overflow-hidden border border-stone-800 shadow-inner ring-1 ring-stone-900">
              <div
                className="bg-amber-600 h-full rounded-full transition-all duration-1000 shadow-[0_0_15px_rgba(217,119,6,0.3)] relative overflow-hidden"
                style={{ width: `${xpPercent}%` }}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
              </div>
            </div>
            <div className="flex justify-between text-[9px] text-stone-600 font-black mt-2 uppercase tracking-widest font-serif">
              <span>NV {currentLevel}</span>
              <span>{nextXp} (NV {currentLevel + 1})</span>
            </div>
          </div>

          <div>
            <p className="text-[10px] text-stone-500 uppercase font-black mb-2 tracking-widest font-serif">Bourse de voyage</p>
            <div className="flex bg-stone-950 p-3 rounded-xl border border-stone-900 gap-3 overflow-x-auto no-scrollbar-mobile shadow-inner">
              {(['pc', 'pa', 'pe', 'po', 'pp'] as const).map(coin => (
                <div key={coin} className="flex flex-col items-center">
                  <span className={`text-[9px] font-black font-serif uppercase mb-1 ${coin === 'po' ? 'text-amber-500' : coin === 'pp' ? 'text-stone-300' : coin === 'pa' ? 'text-stone-400' : coin === 'pe' ? 'text-stone-600 opacity-60' : 'text-orange-900'}`}>{coin}</span>
                  <span className="font-serif font-black text-lg text-amber-50 mb-2 leading-none">{activeChar.currency?.[coin] || 0}</span>
                  <button data-testid="btn-tabplayer-4"
                    onClick={() => {
                      const amountStr = prompt(`Combien de ${coin.toUpperCase()} à ajouter/retirer ?`);
                      if (amountStr) {
                        const amount = parseInt(amountStr);
                        if (!isNaN(amount)) { handleAddCurrency(activeChar.id, coin, amount); }
                      }
                    }}
                    className="text-[9px] font-black bg-stone-800 hover:bg-stone-700 text-stone-400 px-2 py-1 rounded border border-stone-700 transition-colors shadow-sm"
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex justify-between items-center bg-stone-900 border border-stone-800 p-5 rounded-2xl shadow-md">
            <span className="text-[10px] font-black text-red-700 font-serif uppercase tracking-widest">Vitalité Actuelle</span>
            <div className="flex items-center gap-3">
              <button data-testid="btn-tabplayer-5" onClick={() => updateCharacterStat(activeChar.id, 'hp.current', Math.max(0, (activeChar.hp?.current || 0) - 1))} className="bg-stone-950 text-red-700 font-black w-8 h-8 rounded-lg hover:bg-stone-800 transition-colors border border-stone-800 shadow-inner font-sans">-</button>
              <span className="text-3xl font-black text-amber-50 w-12 text-center font-serif">{activeChar.hp?.current || 0}</span>
              <button data-testid="btn-tabplayer-6" onClick={() => updateCharacterStat(activeChar.id, 'hp.current', (activeChar.hp?.current || 0) + 1)} className="bg-stone-950 text-green-700 font-black w-8 h-8 rounded-lg hover:bg-stone-800 transition-colors border border-stone-800 shadow-inner font-sans">+</button>
            </div>
          </div>

          <div className="flex justify-between items-center bg-stone-900 border border-stone-800 p-5 rounded-2xl shadow-md">
            <span className="text-[10px] font-black text-stone-500 font-serif uppercase tracking-widest">Capacité Maximale</span>
            <div className="flex items-center gap-3">
              <button data-testid="btn-tabplayer-7" onClick={() => updateCharacterStat(activeChar.id, 'hp.max', Math.max(1, (activeChar.hp?.max || 1) - 1))} className="bg-stone-950 text-red-700 font-black w-7 h-7 rounded hover:bg-stone-800 transition-colors border border-stone-800 font-sans">-</button>
              <span className="font-serif font-black text-stone-400 w-8 text-center text-xl">{activeChar.hp?.max || 1}</span>
              <button data-testid="btn-tabplayer-8" onClick={() => updateCharacterStat(activeChar.id, 'hp.max', (activeChar.hp?.max || 1) + 1)} className="bg-stone-950 text-green-700 font-black w-7 h-7 rounded hover:bg-stone-800 transition-colors border border-stone-800 font-sans">+</button>
            </div>
          </div>
        </div>

        {activeChar.resources && activeChar.resources.length > 0 && (
          <div className="bg-stone-900 border border-stone-800 p-8 rounded-2xl md:col-span-2 mb-8 mt-10 shadow-2xl">
            <h3 className="text-xs font-black mb-6 flex items-center gap-2 text-stone-500 font-serif uppercase tracking-[0.2em] border-b border-stone-950 pb-4">⚡ Dons & Arcanes de Classe</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {activeChar.resources.map((res: any, idx: number) => (
                <div key={idx} className="bg-stone-950/40 p-4 rounded-xl border border-stone-800 flex justify-between items-center shadow-inner">
                  <span className="text-sm font-bold text-amber-50 font-serif">{res.name}</span>
                  <div className="flex items-center gap-3">
                    <button data-testid="btn-tabplayer-9"
                      onClick={async () => {
                        const newRes = activeChar.resources.map((r: any) => r.id === res.id ? { ...r, current: Math.max(0, r.current - 1) } : r);
                        await updateCharacterStat(activeChar.id, 'resources', newRes);
                      }}
                      className="w-7 h-7 bg-stone-800 hover:bg-stone-700 text-red-700 rounded-lg flex items-center justify-center font-black border border-stone-700 transition-colors font-sans"
                    >-</button>
                    <span className="font-serif text-amber-100 font-black text-lg">{res.current}/{res.max}</span>
                    <button data-testid="btn-tabplayer-10"
                      onClick={async () => {
                        const newRes = activeChar.resources.map((r: any) => r.id === res.id ? { ...r, current: Math.min(r.max, r.current + 1) } : r);
                        await updateCharacterStat(activeChar.id, 'resources', newRes);
                      }}
                      className="w-7 h-7 bg-stone-800 hover:bg-stone-700 text-green-700 rounded-lg flex items-center justify-center font-black border border-stone-700 transition-colors font-sans"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-stone-900 border border-stone-800 p-8 rounded-2xl md:col-span-2 mt-8 shadow-2xl">
          <div className="flex flex-col md:flex-row gap-12">
            <div className="flex-1">
              <h3 className="text-[10px] font-black text-amber-600 mb-4 uppercase tracking-[0.2em] font-serif border-b-2 border-stone-950 pb-2">Inventaire</h3>
              <div className="flex flex-col gap-2">
                {(!activeChar.inventory || activeChar.inventory.length === 0) && <p className="text-xs italic text-stone-600 font-serif">Sac vide...</p>}
                {activeChar.inventory?.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-stone-950/40 px-4 py-2.5 rounded-xl text-xs text-stone-300 border border-stone-800/50 shadow-inner group transition-all">
                    <span className="truncate pr-2 font-serif font-bold group-hover:text-amber-50 transition-colors uppercase tracking-tight">{item.name}</span>
                    <button data-testid="btn-tabplayer-11" onClick={() => removePlayerItem(activeChar.id, item.id, "inventory")} className="text-red-900 hover:text-red-600 font-black px-2 text-xl leading-none transition-colors" title="Confisquer">×</button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex-1">
              <h3 className="text-[10px] font-black text-red-700 mb-4 uppercase tracking-[0.2em] font-serif border-b-2 border-stone-950 pb-2">Grimoire Personnel</h3>
              <div className="flex flex-col gap-2">
                {(!activeChar.spells || activeChar.spells.length === 0) && <p className="text-xs italic text-stone-600 font-serif">Aucun sort mémorisé...</p>}
                {activeChar.spells?.map((spell: any, idx: number) => (
                  <div key={idx} className="flex justify-between items-center bg-stone-950/40 px-4 py-2.5 rounded-xl text-xs text-stone-300 border border-stone-800/50 shadow-inner group transition-all">
                    <span className="truncate pr-2 font-serif font-bold group-hover:text-amber-50 transition-colors uppercase tracking-tight">{spell.name}</span>
                    <button data-testid="btn-tabplayer-12" onClick={() => removePlayerItem(activeChar.id, spell.id, "spells")} className="text-red-900 hover:text-red-600 font-black px-2 text-xl leading-none transition-colors" title="Oublier">×</button>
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