/**
 * @file SheetDeath.tsx
 * Interface affichée lorsque le personnage est à 0 PV (Jets de sauvegarde contre la mort).
 */
import React from "react";
import { calculateArmorClass, calculateModifier } from "../../../../lib/dndMath";

export default function SheetDeath({
  characterStore,
  campaign,
  isMyTurn,
  hasAttacked,
  roll3DDice,
  handleEndTurn
}: any) {
  const { name, level, hp, hitDice, stats, inventory, deathSaves, rollDeathSave, class: characterClass, id } = characterStore;
  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  const handleDeathSaveClick = async () => {
    if (campaign?.in_combat && !isMyTurn) return;
    const d20 = await roll3DDice("1d20");
    await rollDeathSave(d20);
    if (campaign?.in_combat && handleEndTurn) await handleEndTurn();
  };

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

      <div className="grid grid-cols-3 gap-4 mb-6 relative z-10">
        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 text-center">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">CA</span>
          <p className="text-3xl font-black text-amber-100 mt-1">{calculateArmorClass(safeStats.dex, inventory.filter((i: any) => i.isEquipped))}</p>
        </div>
        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 text-center">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Init</span>
          <p className="text-3xl font-black text-amber-100 mt-1">{calculateModifier(safeStats.dex) >= 0 ? `+${calculateModifier(safeStats.dex)}` : calculateModifier(safeStats.dex)}</p>
        </div>
        <div className="bg-stone-900/80 border border-stone-800 rounded-xl p-4 text-center">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Vitesse</span>
          <p className="text-3xl font-black text-amber-100 mt-1">{characterStore.details?.speed || 30}</p>
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center p-8 bg-stone-950/60 rounded-xl border border-red-900/50 backdrop-blur-sm">
        <h2 className="text-4xl font-black font-serif text-red-600 mb-2 uppercase">Inconscient</h2>
        <div className="flex gap-12 mb-8">
          <div className="flex flex-col items-center gap-2">
            <span className="text-green-500 font-bold text-sm">Succès</span>
            <div className="flex gap-3">
              {[1, 2, 3].map(i => <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.successes >= i ? 'bg-green-500 border-green-500 shadow-lg' : 'bg-stone-900 border-green-900'}`}></div>)}
            </div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-red-500 font-bold text-sm">Échecs</span>
            <div className="flex gap-3">
              {[1, 2, 3].map(i => <div key={i} className={`w-8 h-8 rounded-full border-2 ${deathSaves.failures >= i ? 'bg-red-500 border-red-500 shadow-lg' : 'bg-stone-900 border-red-900'}`}></div>)}
            </div>
          </div>
        </div>

        {deathSaves.successes >= 3 ? (
          <div className="bg-green-900/30 text-green-400 font-bold px-8 py-4 rounded-lg border border-green-600">STABILISÉ</div>
        ) : deathSaves.failures >= 3 ? (
          <div className="bg-red-950 text-red-500 font-black px-12 py-6 rounded-lg border border-red-700 text-3xl">MORT</div>
        ) : (
          <button data-testid="btn-sheetdeath-1"
            onClick={handleDeathSaveClick}
            disabled={campaign?.in_combat && (!isMyTurn || hasAttacked)}
            className={`font-black px-8 py-4 rounded-xl text-xl transition-all ${campaign?.in_combat && hasAttacked ? 'bg-stone-800 text-stone-600 cursor-not-allowed' : 'bg-red-700 hover:bg-red-600 text-white shadow-xl active:scale-95'}`}
          >
            JET DE MORT
          </button>
        )}
      </div>
    </div>
  );
}
