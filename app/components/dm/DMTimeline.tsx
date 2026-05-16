/**
 * @file DMTimeline.tsx
 * Composant listant l'initiative de combat vue par l'œil du Maître de Jeu (MD).
 */
import React from "react";
import { CONDITIONS_DB, getRemainingRounds } from "../../../lib/conditionEngine";

export default function DMTimeline({
  campaign,
  dmTargetId,
  setDmTargetId,
  nextTurn,
  updateMonsterHp,
  setCombatantHp,
  removeMonster,
  toggleMonsterVisibility,
  openMonsterDetail,
  characters, // Données en temps réel des joueurs !
  handleToggleAdvantage
}: any) {
  if (!campaign?.combat_state?.combatants || campaign.combat_state.combatants.length === 0) return null;
  if (!campaign.in_combat) return null;

  return (
    <div className="w-full bg-stone-950 border-2 border-red-900 shadow-[0_0_40px_rgba(0,0,0,0.6)] backdrop-blur-sm rounded-2xl p-4 flex flex-col gap-4">
      <div className="flex justify-between items-center border-b border-stone-900 pb-4">
        <div className="flex flex-col items-center justify-center bg-stone-900 border border-red-900/40 shadow-inner px-5 py-1.5 rounded-xl">
           <span className="text-[10px] font-black text-stone-500 uppercase tracking-[0.2em] font-serif mb-0.5">Round</span>
           <span className="text-3xl font-black text-amber-50 leading-none font-serif">{campaign.combat_state.round || 1}</span>
        </div>
        <span className="text-red-700 font-black text-lg uppercase tracking-[0.4em] font-serif opacity-90 drop-shadow-lg">Timeline</span>
        <button data-testid="btn-dmtimeline-1" onClick={nextTurn} className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-2.5 px-8 rounded-xl text-xs shadow-2xl transition-all active:scale-95 uppercase tracking-[0.2em]">
          Suivant ➔
        </button>
      </div>
      
      <div data-testid="div-dmtimeline-combatants"  className="flex gap-4 items-center overflow-x-auto custom-scrollbar pb-12 pt-2 px-2">
        {campaign.combat_state.combatants.map((c: any, index: number) => {
          const isCurrentTurn = index === campaign.combat_state.turn_index;
          const isTargeted = c.id === dmTargetId;
          
          // --- SYNCHRONISATION MAGIQUE DES PV ---
          const isPlayer = !c.is_monster;
          const syncedChar = isPlayer && characters ? characters.find((char: any) => char.id === c.id) : null;
          
          let displayHp = 0;
          if (isPlayer && syncedChar) {
             // On force la valeur en direct pour les joueurs
             displayHp = typeof syncedChar.hp === 'object' ? (syncedChar.hp.current || 0) : (syncedChar.hp || 0);
          } else {
             // On utilise le snapshot pour les monstres
             displayHp = typeof c.hp === 'object' ? (c.hp?.current || 0) : (c.hp ?? 0);
          }
          // ---------------------------------------

          return (
            <div 
              key={c.id} 
              onClick={() => setDmTargetId(c.id === dmTargetId ? null : c.id)}
              className={`relative flex flex-col gap-2 p-4 rounded-2xl min-w-[200px] shrink-0 border-2 transition-all cursor-pointer select-none hover:z-50 shadow-lg ${
                isCurrentTurn ? 'bg-stone-900 border-red-700 shadow-[0_0_30px_rgba(153,27,27,0.3)] scale-105 z-10' : 'bg-stone-900/60 border-stone-800 hover:border-stone-700 hover:bg-stone-900'
              } ${isTargeted ? 'ring-2 ring-amber-500 ring-offset-4 ring-offset-stone-950' : ''}`} data-testid={`div-set-dm-target-id-${c.id || c.name || Math.random().toString(36).substring(7)}`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className={`font-black text-sm truncate pr-2 flex items-center gap-2 font-serif uppercase tracking-tight transition-colors ${c.is_monster ? 'text-red-600' : 'text-amber-600'}`}>
                  {c.is_hidden && <span title="Caché aux joueurs">🙈</span>} {c.name}
                </span>
                <span className="bg-stone-950 text-stone-500 text-[10px] px-2 py-0.5 rounded border border-stone-800 font-mono shadow-inner">
                  {c.initiative}
                </span>
                <div className="flex gap-1 ml-2">
                  <button data-testid="btn-dmtimeline-2" 
                    onClick={(e) => { e.stopPropagation(); handleToggleAdvantage(c.id, 'avantage'); }}
                    className={`w-6 h-6 flex items-center justify-center rounded text-[8px] font-black border transition-all ${c.forced_condition === 'avantage' ? 'bg-green-600 border-green-400 text-white shadow-[0_0_10px_rgba(34,197,94,0.5)]' : 'bg-stone-900 border-stone-800 text-green-500 hover:border-green-700'}`}
                    title="Forcer Avantage"
                  >
                    AVT
                  </button>
                  <button data-testid="btn-dmtimeline-3" 
                    onClick={(e) => { e.stopPropagation(); handleToggleAdvantage(c.id, 'desavantage'); }}
                    className={`w-6 h-6 flex items-center justify-center rounded text-[8px] font-black border transition-all ${c.forced_condition === 'desavantage' ? 'bg-red-600 border-red-400 text-white shadow-[0_0_10px_rgba(220,38,38,0.5)]' : 'bg-stone-900 border-stone-800 text-red-500 hover:border-red-700'}`}
                    title="Forcer Désavantage"
                  >
                    DES
                  </button>
                </div>
              </div>

              <div data-testid="div-dmtimeline-conditions"  className="flex flex-wrap gap-1.5 min-h-[22px]">
                {(Array.isArray(c.active_conditions) ? c.active_conditions : []).map((cond: any, i: number) => {
                  const def = CONDITIONS_DB[cond.id];
                  if (!def) return null;
                  const remaining = getRemainingRounds(cond, campaign.combat_state.round || 1);
                  return (
                    <div key={i} onClick={(e) => e.stopPropagation()} className="group relative flex items-center justify-center w-6 h-6 bg-stone-950 border border-stone-800 rounded shadow-inner text-sm cursor-pointer hover:scale-110 transition-transform" data-testid={`div-stop-propagation-${c.id || c.name || Math.random().toString(36).substring(7)}`}>
                      {def.icon}
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-3 w-64 p-4 bg-stone-900 border border-stone-800 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.8)] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-[100] pointer-events-none backdrop-blur-md">
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-stone-800"></div>
                        <div className="flex justify-between items-start border-b border-stone-950 pb-2 mb-2">
                          <p className="font-black text-amber-500 text-xs leading-none font-serif uppercase tracking-widest">{def.icon} {def.name}</p>
                          <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded shadow-sm ${remaining !== null && remaining <= 2 ? 'bg-red-900 border border-red-950 text-amber-50' : 'bg-stone-950 text-stone-500'}`}>
                            {remaining !== null ? `${remaining} R` : '∞'}
                          </span>
                        </div>
                        <p className="text-[10px] text-stone-400 leading-relaxed font-serif italic whitespace-normal text-left">{def.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {c.is_monster ? (
                <div className="flex items-center justify-between gap-1 mt-3 pt-3 border-t border-stone-800/50 transition-all">
                  <div className="flex gap-1.5">
                    <button data-testid="btn-dmtimeline-4" onClick={(e) => { e.stopPropagation(); openMonsterDetail(c); }} className="bg-stone-800 hover:bg-stone-700 text-stone-300 text-[9px] font-black px-2 py-1.5 rounded border border-stone-700 transition-all uppercase tracking-widest shadow-sm hover:border-amber-900/50" title="Inspecter">🔍</button>
                    <button data-testid="btn-dmtimeline-5" onClick={(e) => { e.stopPropagation(); toggleMonsterVisibility(c.id); }} className="bg-stone-800 hover:bg-stone-700 text-stone-300 text-[9px] font-black px-2 py-1.5 rounded border border-stone-700 transition-all shadow-sm hover:border-amber-900/50" title={c.is_hidden ? "Révéler" : "Cacher"}>{c.is_hidden ? '🙈' : '👁️'}</button>
                  </div>
                  <div className="flex items-center bg-stone-950 rounded-lg p-0.5 border border-stone-800 shadow-inner">
                    <button data-testid="btn-dmtimeline-6" onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-700 font-black w-6 h-6 flex items-center justify-center hover:bg-stone-800 rounded-md transition-colors font-sans">-</button>
                    <input data-testid="input-dmtimeline-11" type="number" value={displayHp} onChange={(e) => setCombatantHp(c.id, parseInt(e.target.value) || 0)} onClick={(e) => e.stopPropagation()} className={`w-10 text-center bg-transparent border-none outline-none font-mono font-black text-[11px] ${displayHp <= 0 ? 'text-red-700' : 'text-amber-100'} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-colors`} />
                    <button data-testid="btn-dmtimeline-7" onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-700 font-black w-6 h-6 flex items-center justify-center hover:bg-stone-800 rounded-md transition-colors font-sans">+</button>
                  </div>
                  {displayHp <= 0 && <button data-testid="btn-dmtimeline-8" onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="text-red-900 hover:text-red-600 transition-colors font-black p-1 hover:bg-red-900/10 rounded" title="Bannir">❌</button>}
                </div>
              ) : (
                <div className="mt-3 pt-3 border-t border-stone-800/50 flex justify-between items-center text-[10px] text-stone-500 font-black font-serif uppercase tracking-tight">
                  <span>CA: {c.ac || 10}</span>
                  {/* --- NOUVEAU CONTRÔLE DE PV POUR LES JOUEURS --- */}
                  <div className="flex items-center bg-stone-950 rounded-lg p-0.5 border border-stone-800 shadow-inner">
                    <button data-testid="btn-dmtimeline-9" onClick={(e) => { e.stopPropagation(); setCombatantHp(c.id, displayHp - 1); }} className="text-red-700 font-black w-6 h-6 flex items-center justify-center hover:bg-stone-800 rounded-md transition-colors font-sans">-</button>
                    <input data-testid="input-dmtimeline-12" 
                       type="number" 
                       value={displayHp} 
                       onChange={(e) => setCombatantHp(c.id, parseInt(e.target.value) || 0)}
                       onClick={(e) => e.stopPropagation()}
                       className={`w-10 text-center bg-transparent border-none outline-none font-mono font-black text-[11px] ${displayHp <= 0 ? 'text-red-600' : 'text-amber-100'} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-colors`}
                    />
                    <button data-testid="btn-dmtimeline-10" onClick={(e) => { e.stopPropagation(); setCombatantHp(c.id, displayHp + 1); }} className="text-green-700 font-black w-6 h-6 flex items-center justify-center hover:bg-stone-800 rounded-md transition-colors font-sans">+</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}