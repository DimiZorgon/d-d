/**
 * @file SheetConditions.tsx
 * Affichage et gestion des conditions actives sur le personnage.
 */
import React, { useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { CONDITIONS_DB, filterActiveConditions, getConditionFlags, getRemainingRounds } from "../../../../lib/conditionEngine";

export default function SheetConditions({
  characterStore,
  currentRound,
  addDiceLog,
  id
}: any) {
  const { name, conditions } = characterStore;
  const activeConditions = filterActiveConditions(conditions || [], currentRound);
  const condFlags = getConditionFlags(activeConditions);
  const [selectedCondDesc, setSelectedCondDesc] = useState<string | null>(null);

  const handleAddCondition = async (conditionId: string) => {
    if (!conditionId) return;
    const def = CONDITIONS_DB[conditionId];
    if (!def) return;
    const newCondition = { id: def.id, name: def.name, startRound: currentRound, durationRounds: def.duration };
    const currentConditions = characterStore.conditions || [];
    if (currentConditions.some((c: any) => c.id === conditionId)) return;
    const updated = [...currentConditions, newCondition];
    characterStore.setState({ conditions: updated });
    if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
    addDiceLog(`⚠️ [${name}] est maintenant : ${def.icon || ''} ${def.name}`);
  };

  const handleRemoveCondition = async (idx: number) => {
    const updated = conditions.filter((_: any, i: number) => i !== idx);
    characterStore.setState({ conditions: updated });
    if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
  };

  return (
    <section className="min-w-0 bg-stone-950/80 p-4 rounded-lg border border-stone-800 mb-8 relative backdrop-blur-md shadow-inner">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-3 border-b border-stone-800 pb-2">
        <h2 className="text-lg sm:text-xl font-bold font-serif text-amber-400">États & Conditions</h2>
        <div className="flex min-w-0 w-full md:w-auto gap-2">
          <select data-testid="select-sheetconditions-3" id="conditionSelect" className="min-w-0 flex-1 bg-stone-950 border border-stone-800 text-stone-300 text-xs rounded p-1">
            <option value="">-- Ajouter --</option>
            {Object.values(CONDITIONS_DB).map((c: any) => (<option key={c.id} value={c.id}>{c.icon} {c.name}</option>))}
          </select>
          <button data-testid="btn-sheetconditions-1"
            onClick={() => { const s = document.getElementById('conditionSelect') as HTMLSelectElement; handleAddCondition(s.value); s.value = ""; }}
            className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 text-[10px] font-black px-2 py-1 rounded"
          >
            APPLIQUER
          </button>
        </div>
      </div>

      {activeConditions.length > 0 && (
        <div data-testid="div-sheetconditions-flags"  className="flex flex-wrap gap-1.5 mb-3">
          {!condFlags.canAct && <span data-testid="span-sheetconditions-no-action"  className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">⛔ Actions bloquées</span>}
          {!condFlags.canMove && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300">🚫 Mouvement impossible</span>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {activeConditions.length === 0 ? (
          <span className="text-stone-500 text-sm italic">Aucune condition active.</span>
        ) : (
          activeConditions.map((cond: any, idx: number) => {
            const def = CONDITIONS_DB[cond.id];
            if (!def) return null;
            const remaining = getRemainingRounds(cond, currentRound);
            return (
              <div
                key={idx}
                onClick={() => setSelectedCondDesc(selectedCondDesc === cond.id ? null : cond.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm border cursor-help transition-all ${selectedCondDesc === cond.id ? 'bg-amber-900/50 border-amber-600 text-amber-100' : 'bg-stone-900 border-amber-900/50 text-amber-400 hover:border-amber-500'}`} data-testid={`div-set-selected-cond-desc-${cond.id || cond.name || Math.random().toString(36).substring(7)}`}
              >
                <span>{def.icon}</span>
                <span className="font-bold">{cond.name}</span>
                {remaining !== null && <span className="text-[9px] font-mono font-black px-1 py-0.5 rounded bg-stone-950 text-stone-500">{remaining}R</span>}
                <button data-testid="btn-sheetconditions-2" onClick={(e) => { e.stopPropagation(); handleRemoveCondition(idx); }} className="text-stone-500 hover:text-red-500 ml-1 font-black">×</button>
              </div>
            );
          })
        )}
      </div>

      {selectedCondDesc && (() => {
        const def = CONDITIONS_DB[selectedCondDesc];
        return def ? (
          <div className="mt-4 p-4 bg-stone-950/80 border border-amber-900/40 rounded-xl text-xs text-stone-300 animate-in slide-in-from-top-2 shadow-2xl backdrop-blur-md">
            <p className="font-black text-amber-500 mb-2 font-serif uppercase tracking-widest">{def.icon} {def.name}</p>
            <p className="leading-relaxed italic">{def.description}</p>
          </div>
        ) : null;
      })()}
    </section>
  );
}
