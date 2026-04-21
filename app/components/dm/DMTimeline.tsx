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
  characters // Données en temps réel des joueurs !
}: any) {
  if (!campaign?.combat_state?.combatants || campaign.combat_state.combatants.length === 0) return null;
  if (!campaign.in_combat) return null;

  return (
    <div className="w-full bg-slate-950 border-2 border-red-900/80 rounded-2xl p-4 flex flex-col gap-4 shadow-[0_0_20px_rgba(0,0,0,0.5)]">
      <div className="flex justify-between items-center border-b border-red-900/50 pb-4">
        <div className="flex flex-col items-center justify-center bg-slate-900 border border-red-900/50 px-4 py-1 rounded-lg">
           <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Round</span>
           <span className="text-2xl font-black text-white leading-none">{campaign.combat_state.round || 1}</span>
        </div>
        <span className="text-red-500 font-black text-lg uppercase tracking-widest opacity-80">Timeline</span>
        <button onClick={nextTurn} className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-6 rounded-lg text-sm shadow-lg transition-transform active:scale-95">
          SUIVANT ➔
        </button>
      </div>
      
      <div className="flex gap-4 items-center overflow-x-auto custom-scrollbar pb-12 pt-2 px-2">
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
              className={`relative flex flex-col gap-2 p-3 rounded-xl min-w-[180px] shrink-0 border-2 transition-all cursor-pointer select-none hover:z-50 ${
                isCurrentTurn ? 'bg-slate-800 border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)] scale-105 z-10' : 'bg-slate-900 border-slate-700 hover:border-slate-500 hover:bg-slate-800'
              } ${isTargeted ? 'ring-2 ring-yellow-400 ring-offset-2 ring-offset-slate-950' : ''}`}
            >
              <div className="flex justify-between items-start mb-1">
                <span className={`font-black text-base truncate pr-2 flex items-center gap-1 ${c.is_monster ? 'text-red-400' : 'text-sky-400'}`}>
                  {c.is_hidden && <span title="Caché aux joueurs">🙈</span>} {c.name}
                </span>
                <span className="bg-slate-950 text-slate-400 text-xs px-2 py-0.5 rounded border border-slate-700 font-mono shadow-inner">
                  {c.initiative}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 min-h-[22px]">
                {(Array.isArray(c.active_conditions) ? c.active_conditions : []).map((cond: any, i: number) => {
                  const def = CONDITIONS_DB[cond.id];
                  if (!def) return null;
                  const remaining = getRemainingRounds(cond, campaign.combat_state.round || 1);
                  return (
                    <div key={i} onClick={(e) => e.stopPropagation()} className="group relative flex items-center justify-center w-6 h-6 bg-slate-950 border border-slate-700 rounded shadow-sm text-sm cursor-pointer hover:scale-110 transition-transform">
                      {def.icon}
                      <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-56 p-3 bg-slate-900 border border-slate-600 rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-[100] pointer-events-none">
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-slate-600"></div>
                        <div className="flex justify-between items-start border-b border-slate-700 pb-1 mb-2">
                          <p className="font-black text-sky-400 text-sm leading-none">{def.icon} {def.name}</p>
                          <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded ${remaining !== null && remaining <= 2 ? 'bg-red-900/80 text-red-300' : 'bg-slate-800 text-slate-400'}`}>
                            {remaining !== null ? `${remaining} R` : '∞'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-300 leading-relaxed font-medium whitespace-normal text-left">{def.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {c.is_monster ? (
                <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-slate-700/50">
                  <div className="flex gap-1">
                    <button onClick={(e) => { e.stopPropagation(); openMonsterDetail(c); }} className="bg-blue-900/50 hover:bg-blue-700 text-blue-300 text-xs font-bold px-2 py-1 rounded-md border border-blue-700/50 transition-colors">🔍 STATS</button>
                    <button onClick={(e) => { e.stopPropagation(); toggleMonsterVisibility(c.id); }} className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold px-2 py-1 rounded-md border border-slate-600 transition-colors" title={c.is_hidden ? "Révéler aux joueurs" : "Cacher aux joueurs"}>{c.is_hidden ? '🙈' : '👁️'}</button>
                  </div>
                  <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-700">
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, -1); }} className="text-red-500 font-black w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded-md">-</button>
                    <input type="number" value={displayHp} onChange={(e) => setCombatantHp(c.id, parseInt(e.target.value) || 0)} onClick={(e) => e.stopPropagation()} className={`w-10 text-center bg-transparent border-none outline-none font-mono font-black text-xs ${displayHp <= 0 ? 'text-red-600' : 'text-white'} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`} />
                    <button onClick={(e) => { e.stopPropagation(); updateMonsterHp(c.id, 1); }} className="text-green-500 font-black w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded-md">+</button>
                  </div>
                  {displayHp <= 0 && <button onClick={(e) => { e.stopPropagation(); removeMonster(c.id); }} className="text-xs text-red-500 font-black p-1 hover:bg-red-950/50 rounded" title="Retirer du combat">❌</button>}
                </div>
              ) : (
                <div className="mt-2 pt-2 border-t border-slate-700/50 flex justify-between items-center text-xs text-slate-500 font-bold">
                  <span>CA: {c.ac || 10}</span>
                  {/* --- NOUVEAU CONTRÔLE DE PV POUR LES JOUEURS --- */}
                  <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-700">
                    <button onClick={(e) => { e.stopPropagation(); setCombatantHp(c.id, displayHp - 1); }} className="text-red-500 font-black w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded-md">-</button>
                    <input 
                       type="number" 
                       value={displayHp} 
                       onChange={(e) => setCombatantHp(c.id, parseInt(e.target.value) || 0)}
                       onClick={(e) => e.stopPropagation()}
                       className={`w-10 text-center bg-transparent border-none outline-none font-mono font-black text-xs ${displayHp <= 0 ? 'text-red-600' : 'text-sky-400'} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                    />
                    <button onClick={(e) => { e.stopPropagation(); setCombatantHp(c.id, displayHp + 1); }} className="text-green-500 font-black w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded-md">+</button>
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