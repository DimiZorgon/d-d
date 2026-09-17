/**
 * @file SkillsTab.tsx
 * L'onglet affichant les compétences du personnage (Acrobaties, Athlétisme, etc.) ainsi que son interface de lancer de dés.
 */
import React from "react";
import { calculateModifier, calculateProficiencyBonus } from "../../../lib/dndMath";
import { checkAdvantage, combineRollConditions } from "../../../lib/conditionEngine";
import { useDiceRoller } from "../../../app/components/DiceProvider";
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
  forcedCond
}: any) {
  
  // On récupère le niveau et les maîtrises du joueur !
  const { level, details, conditions } = useCharacterStore();
  const { roll3DDiceDetailed } = useDiceRoller();
  const proficiencies = details?.proficiencies || [];
  const activeConditions = conditions || [];
  const profBonus = calculateProficiencyBonus(level || 1);

  return (
    <div className="bg-stone-900/90 p-4 md:p-6 rounded-xl shadow-2xl border border-stone-800 h-fit animate-in fade-in w-full overflow-hidden backdrop-blur-md">
      <header className="mb-6 border-b border-stone-800 pb-4 flex justify-between items-center">
        <h2 className="text-2xl font-black font-serif text-green-600">Les Compétences</h2>
        <div className="bg-stone-950 px-3 py-1 rounded text-sm text-stone-400 font-bold border border-stone-800 shadow-inner">
          Bonus de Maîtrise : <span className="text-green-500">+{profBonus}</span>
        </div>
      </header>
      
      <section className="mb-6 flex justify-center gap-2">
        <button data-testid="btn-skillstab-1" onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded-lg font-bold text-sm transition-all ${rollCondition === 'desavantage' ? 'bg-red-900 text-amber-50 shadow-lg border border-red-950' : 'bg-stone-800 text-stone-500 border border-stone-700'}`}>Désavantage</button>
        <button data-testid="btn-skillstab-2" onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded-lg font-bold text-sm transition-all ${rollCondition === 'normal' ? 'bg-stone-700 text-amber-50 shadow-inner border border-stone-600' : 'bg-stone-800 text-stone-500 border border-stone-700'}`}>Normal</button>
        <button data-testid="btn-skillstab-3" onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded-lg font-bold text-sm transition-all ${rollCondition === 'avantage' ? 'bg-green-900 text-amber-50 shadow-lg border border-green-950' : 'bg-stone-800 text-stone-500 border border-stone-700'}`}>Avantage</button>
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

          const engineCond = checkAdvantage(activeConditions, `roll.${skill.stat}`);
          let finalCond = rollCondition;
          if (rollCondition === 'normal') {
            finalCond = combineRollConditions(engineCond, forcedCond || 'normal');
          }

          return (
            <div key={skill.name} className={`flex justify-between items-center bg-stone-950/40 p-3 rounded-lg border transition-all w-full gap-2 ${isProficient ? 'border-green-900/50 shadow-[0_0_10px_rgba(34,197,94,0.1)]' : 'border-stone-800 hover:border-stone-700 shadow-inner'}`}>
              <div className="flex-1 min-w-0 flex items-center gap-2">
                {/* Petite étoile si maîtrisé */}
                <span className={`w-3 h-3 rounded-full border flex-shrink-0 ${isProficient ? 'bg-green-600 border-green-400 shadow-[0_0_5px_rgba(34,197,94,0.5)]' : 'bg-stone-900 border-stone-800'}`}></span>
                <span className={`font-bold truncate font-serif block sm:inline ${isProficient ? 'text-amber-100' : 'text-stone-300'}`}>{skill.name}</span>
                <span className="text-[10px] sm:text-xs text-stone-500 uppercase sm:ml-2 font-mono">({skill.stat})</span>
              </div>
              <button data-testid="btn-skillstab-4" 
                onClick={async () => {
                  let logDetail = "";
                  let baseRoll = 0;
                  
                  if (finalCond === 'normal') {
                    const { rawResults } = await roll3DDiceDetailed("1d20");
                    baseRoll = rawResults[0]?.value || 0;
                    logDetail = `${baseRoll}`;
                  } else {
                    const { rawResults } = await roll3DDiceDetailed("2d20");
                    const r1 = rawResults[0]?.value || 0;
                    const r2 = rawResults[1]?.value || 0;
                    if (finalCond === 'avantage') {
                       baseRoll = Math.max(r1, r2);
                       logDetail = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                    } else {
                       baseRoll = Math.min(r1, r2);
                       logDetail = `[${r1}, ${r2}] -> on garde ${baseRoll}`;
                    }
                  }

                  const total = baseRoll + totalModifier;
                  const rollFormula = `1d20 ${totalModifier >= 0 ? "+" : "-"} ${Math.abs(totalModifier)}`;
                  addDiceLog(`🎲 ${skill.name} : ${rollFormula} -> ${total}${finalCond !== 'normal' ? ` (${finalCond})` : ''}`);
                  setRollCondition('normal');
                }} 
                className={`px-4 py-1.5 rounded-lg font-black transition-all border shadow flex-shrink-0 ${isProficient ? 'bg-green-900/40 hover:bg-green-800 text-green-400 hover:text-amber-50 border-green-800' : 'bg-stone-900 hover:bg-stone-800 text-stone-500 hover:text-amber-100 border-stone-800'}`}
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
