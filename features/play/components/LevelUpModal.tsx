/**
 * @file LevelUpModal.tsx
 * Modale de félicitations qui s'affiche lors d'une montée de niveau, permettant de lancer ou prendre la moyenne pour augmenter les PV.
 */
"use client";
import React, { useState } from "react";
import { calculateModifier, getHitDieType } from "../../../lib/dndMath";
import { useDiceRoller } from "../../../app/components/DiceProvider";

const XP_THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];

export default function LevelUpModal({ char, onConfirm, onCancel }: any) {
  const [rolled, setRolled] = useState(false);
  const [hpGain, setHpGain] = useState(0);
  
  const hitDie = getHitDieType(char.class);
  const conMod = calculateModifier(char.stats.con);
  
  const currentLevel = Number(char.level) || 1;
  const currentXp = Number(char.xp) || 0;
  let targetLevel = currentLevel;
  
  if (char.nextLevel) {
    targetLevel = Number(char.nextLevel);
  } else {
    while (targetLevel < 20 && currentXp >= XP_THRESHOLDS[targetLevel]) {
      targetLevel++;
    }
  }
  
  const levelsGained = Math.max(1, targetLevel - currentLevel);
  const averageBase = (hitDie / 2) + 1;
  const averageGain = Math.max(1, averageBase + conMod) * levelsGained;
  const { roll3DDice } = useDiceRoller();

  /** Effectue le jet de dés multiplié par le nombre de niveaux passés */
  const handleRoll = async () => {
    const roll = await roll3DDice(`${levelsGained}d${hitDie}`);
    const total = Math.max(levelsGained, roll + (conMod * levelsGained));
    setHpGain(total);
    setRolled(true);
  };

  /** Prends le score de PV garanti, fixé en moyenne */
  const handleTakeAverage = () => {
    setHpGain(averageGain);
    setRolled(true);
  };

  return (
    <div className="fixed inset-0 bg-stone-950/90 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-stone-900 border-2 border-red-900 rounded-2xl max-w-md w-full p-8 shadow-[0_0_50px_rgba(153,27,27,0.3)] text-center animate-in zoom-in-95 relative">
        
        {!rolled && (
          <button data-testid="btn-levelupmodal-1" onClick={onCancel} className="absolute top-4 right-4 text-stone-500 hover:text-amber-100 font-black text-xl">
            ×
          </button>
        )}

        <h2 className="text-4xl font-black font-serif text-amber-100 mb-2">NIVEAU {targetLevel} !</h2>
        <p className="text-amber-400 font-bold mb-6 uppercase tracking-widest">
          {levelsGained > 1 ? `Saut de ${levelsGained} niveaux détecté` : "Montée de niveau détectée"}
        </p>
        
        <div className="bg-stone-950/80 rounded-xl p-6 mb-8 border border-stone-800 shadow-inner">
          <p className="text-stone-300 text-sm mb-4">
            En tant que <span className="text-amber-400 font-bold">{char.class}</span>, déterminez vos nouveaux points de vie maximum :
          </p>
          
          {!rolled ? (
            <div className="flex flex-col gap-3">
              <button data-testid="btn-levelupmodal-2" 
                onClick={handleRoll}
                className="w-full bg-red-900 border-2 border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl text-lg shadow-lg transition-transform active:scale-95 flex flex-col items-center justify-center"
              >
                <span>🎲 TENTER LA CHANCE</span>
                <span className="text-xs font-normal opacity-80">(Lancer {levelsGained}d{hitDie} + {conMod * levelsGained} CON)</span>
              </button>
              
              <div className="text-stone-500 font-bold text-xs">OU</div>
              
              <button data-testid="btn-levelupmodal-3" 
                onClick={handleTakeAverage}
                className="w-full bg-stone-800 border border-stone-700 hover:border-amber-700 text-stone-300 font-black py-3 rounded-xl text-sm shadow transition-transform active:scale-95"
              >
                🛡️ PRENDRE LA MOYENNE (+{averageGain} PV)
              </button>
            </div>
          ) : (
            <div className="animate-in fade-in slide-in-from-bottom-2">
              <div className="text-5xl font-black text-amber-400 mb-2">+{hpGain} PV</div>
              <p className="text-xs text-stone-400 font-bold">Vos emplacements de sorts ont également été mis à jour !</p>
            </div>
          )}
        </div>

        {rolled && (
          <button data-testid="btn-levelupmodal-4" 
            onClick={() => onConfirm(hpGain)}
            className="w-full bg-amber-700 border border-stone-800 hover:bg-amber-600 text-amber-50 font-black py-3 rounded-lg transition-colors shadow-lg"
          >
            ACCEPTER LES CHANGEMENTS
          </button>
        )}
      </div>
    </div>
  );
}
