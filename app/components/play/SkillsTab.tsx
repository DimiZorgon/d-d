import React from "react";
import { calculateModifier, rollD20Condition } from "../../../lib/dndMath";
import { SKILLS } from "./constants";

export default function SkillsTab({
  safeStats,
  rollCondition,
  setRollCondition,
  addDiceLog,
}: any) {
  return (
    <div className="bg-slate-800 p-4 md:p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in w-full overflow-hidden">
      <h2 className="text-2xl font-black mb-6 text-emerald-500 border-b border-slate-600 pb-2">Les Compétences</h2>
      
      <section className="mb-6 flex justify-center gap-2">
        <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
        <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
        <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
        {SKILLS.map(skill => {
          const statScore = safeStats[skill.stat as keyof typeof safeStats];
          const modifier = calculateModifier(statScore);
          const sign = modifier >= 0 ? '+' : '';
          return (
            <div key={skill.name} className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-emerald-500/50 transition-colors w-full gap-2">
              <div className="flex-1 min-w-0">
                <span className="font-bold text-slate-200 truncate block sm:inline">{skill.name}</span>
                <span className="text-[10px] sm:text-xs text-slate-500 uppercase sm:ml-2 font-mono">({skill.stat})</span>
              </div>
              <button 
                onClick={() => {
                  const { baseRoll, logDetail } = rollD20Condition(rollCondition);
                  const total = baseRoll + modifier;
                  addDiceLog(`🎲 ${skill.name} : ${logDetail} ${sign}${modifier} = ${total}`);
                  setRollCondition('normal');
                }} 
                className="bg-slate-800 hover:bg-emerald-600 text-emerald-400 hover:text-white px-4 py-1.5 rounded-lg font-black transition-colors border border-slate-600 shadow flex-shrink-0"
              >
                {sign}{modifier}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  );
}