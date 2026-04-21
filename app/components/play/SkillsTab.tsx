/**
 * @file SkillsTab.tsx
 * L'onglet affichant les compétences du personnage (Acrobaties, Athlétisme, etc.) ainsi que son interface de lancer de dés.
 */
import React from "react";
import { calculateModifier, calculateProficiencyBonus } from "../../../lib/dndMath";
import { useDiceRoller } from "../DiceProvider";
import { SKILLS } from "./constants";
import { useCharacterStore } from "../../../lib/characterStore";

// Dictionnaire pour lier les compétences FR (interface) aux proficiencies EN (API 5e)
const SKILL_MAP: Record<string, string> = {
  "Acrobaties": "Acrobatics", "Arcanes": "Arcana", "Athlétisme": "Athletics", 
  "Discrétion": "Stealth", "Dressage": "Animal Handling", "Escamotage": "Sleight of Hand", 
  "Histoire": "History", "Intimidation": "Intimidation", "Investigation": "Investigation", 
  "Médecine": "Medicine", "Nature": "Nature", "Perception": "Perception", 
  "Perspicacité": "Insight", "Persuasion": "Persuasion", "Religion": "Religion", 
  "Représentation": "Performance", "Survie": "Survival", "Tromperie": "Deception"
};

/**
 * Affichage des compétences avec calcul temps réel du bonus (caractéristique + maîtrise).
 *
 * @param props.safeStats - Un tableau sécurisé des stats calculées à ce tour.
 * @param props.rollCondition - Le modificateur physique courant choisi ("normal", "avantage", "desavantage").
 * @param props.setRollCondition - Change la condition pour le prochain tirage manuel.
 * @param props.addDiceLog - Log un message contenant le total du lancer.
 * @returns Le panneau contenant les badges cliquables de compétences.
 */
export default function SkillsTab({
  safeStats,
  rollCondition,
  setRollCondition,
  addDiceLog,
}: any) {
  
  // On récupère le niveau et les maîtrises du joueur !
  const { level, details } = useCharacterStore();
  const { roll3DDiceDetailed } = useDiceRoller();
  const proficiencies = details?.proficiencies || [];
  const profBonus = calculateProficiencyBonus(level || 1);

  return (
    <div className="bg-slate-800 p-4 md:p-6 rounded-xl shadow-2xl border border-slate-700 h-fit animate-in fade-in w-full overflow-hidden">
      <header className="mb-6 border-b border-slate-600 pb-4 flex justify-between items-center">
        <h2 className="text-2xl font-black text-emerald-500">Les Compétences</h2>
        <div className="bg-slate-900 px-3 py-1 rounded text-sm text-slate-300 font-bold border border-slate-700">
          Bonus de Maîtrise : <span className="text-emerald-400">+{profBonus}</span>
        </div>
      </header>
      
      <section className="mb-6 flex justify-center gap-2">
        <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
        <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
        <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
        {SKILLS.map(skill => {
          const statScore = safeStats[skill.stat as keyof typeof safeStats];
          const baseModifier = calculateModifier(statScore);
          
          // Vérification magique : Le joueur maîtrise-t-il cette compétence ?
          const apiSkillName = SKILL_MAP[skill.name] || skill.name;
          const isProficient = proficiencies.some((p: string) => p.includes(apiSkillName));
          
          const totalModifier = baseModifier + (isProficient ? profBonus : 0);
          const sign = totalModifier >= 0 ? '+' : '';

          return (
            <div key={skill.name} className={`flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border transition-colors w-full gap-2 ${isProficient ? 'border-emerald-500/50' : 'border-slate-700 hover:border-slate-500'}`}>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                {/* Petite étoile si maîtrisé */}
                <span className={`w-3 h-3 rounded-full border flex-shrink-0 ${isProficient ? 'bg-emerald-500 border-emerald-400' : 'bg-slate-800 border-slate-600'}`}></span>
                <span className={`font-bold truncate block sm:inline ${isProficient ? 'text-white' : 'text-slate-300'}`}>{skill.name}</span>
                <span className="text-[10px] sm:text-xs text-slate-500 uppercase sm:ml-2 font-mono">({skill.stat})</span>
              </div>
              <button 
                onClick={async () => {
                  let logDetail = "";
                  let baseRoll = 0;
                  
                  if (rollCondition === 'normal') {
                    const { rawResults } = await roll3DDiceDetailed("1d20");
                    baseRoll = rawResults[0]?.value || 0;
                    logDetail = `${baseRoll}`;
                  } else {
                    const { rawResults } = await roll3DDiceDetailed("2d20");
                    const r1 = rawResults[0]?.value || 0;
                    const r2 = rawResults[1]?.value || 0;
                    if (rollCondition === 'avantage') {
                       baseRoll = Math.max(r1, r2);
                       logDetail = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                    } else {
                       baseRoll = Math.min(r1, r2);
                       logDetail = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                    }
                  }

                  const total = baseRoll + totalModifier;
                  addDiceLog(`🎲 ${skill.name} : ${logDetail} ${sign}${totalModifier} = ${total}`);
                  setRollCondition('normal');
                }} 
                className={`px-4 py-1.5 rounded-lg font-black transition-colors border shadow flex-shrink-0 ${isProficient ? 'bg-emerald-900/50 hover:bg-emerald-600 text-emerald-400 hover:text-white border-emerald-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white border-slate-600'}`}
              >
                {sign}{totalModifier}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}