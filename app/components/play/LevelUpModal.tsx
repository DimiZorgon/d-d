/**
 * @file LevelUpModal.tsx
 * Modale de félicitations qui s'affiche lors d'une montée de niveau, permettant de lancer ou prendre la moyenne pour augmenter les PV.
 */
"use client";
import React, { useState } from "react";
import { calculateModifier, getHitDieType } from "../../../lib/dndMath";
import { useDiceRoller } from "../DiceProvider";

/**
 * Modale permettant au joueur de valider son gain de points de vie maximums lors d'un passage au niveau supérieur.
 *
 * @param props.char - Le state du personnage.
 * @param props.onConfirm - Callback appelé avec la valeur gagnée s'il accepte la montée de niveau.
 * @param props.onCancel - Callback pour fermer la modale et annuler.
 * @returns La modale affichée en surimpression.
 */
export default function LevelUpModal({ char, onConfirm, onCancel }: any) {
  const [rolled, setRolled] = useState(false);
  const [hpGain, setHpGain] = useState(0);
  
  const hitDie = getHitDieType(char.class);
  const conMod = calculateModifier(char.stats.con);
  
  const averageBase = (hitDie / 2) + 1;
  const averageGain = Math.max(1, averageBase + conMod);
  const { roll3DDice } = useDiceRoller();

  /** Effectue le jet de dés pour augmenter les PV aléatoirement */
  const handleRoll = async () => {
    const roll = await roll3DDice(`1d${hitDie}`);
    const total = Math.max(1, roll + conMod);
    setHpGain(total);
    setRolled(true);
  };

  /** Prends le score de PV garanti, fixé en moyenne */
  const handleTakeAverage = () => {
    setHpGain(averageGain);
    setRolled(true);
  };

  return (
    <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-900 border-2 border-blue-500 rounded-2xl max-w-md w-full p-8 shadow-[0_0_50px_rgba(59,130,246,0.5)] text-center animate-in zoom-in-95 relative">
        
        {!rolled && (
          <button 
            onClick={onCancel} 
            className="absolute top-4 right-4 text-slate-500 hover:text-white font-black text-xl"
          >
            ×
          </button>
        )}

        <h2 className="text-4xl font-black text-white mb-2">NIVEAU {char.nextLevel} !</h2>
        <p className="text-blue-400 font-bold mb-6 uppercase tracking-widest">Montée de niveau détectée</p>
        
        <div className="bg-slate-800 rounded-xl p-6 mb-8 border border-slate-700">
          <p className="text-slate-300 text-sm mb-4">
            En tant que <span className="text-white font-bold">{char.class}</span>, déterminez vos nouveaux points de vie maximum :
          </p>
          
          {!rolled ? (
            <div className="flex flex-col gap-3">
              <button 
                onClick={handleRoll}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-xl text-lg shadow-lg transition-transform active:scale-95 flex flex-col items-center justify-center"
              >
                <span>🎲 TENTER LA CHANCE</span>
                <span className="text-xs font-normal opacity-80">(Lancer 1d{hitDie} + {conMod} CON)</span>
              </button>
              
              <div className="text-slate-500 font-bold text-xs">OU</div>
              
              <button 
                onClick={handleTakeAverage}
                className="w-full bg-slate-700 hover:bg-slate-600 border border-slate-500 text-white font-black py-3 rounded-xl text-sm shadow transition-transform active:scale-95"
              >
                🛡️ PRENDRE LA MOYENNE (+{averageGain} PV)
              </button>
            </div>
          ) : (
            <div className="animate-in fade-in slide-in-from-bottom-2">
              <div className="text-5xl font-black text-green-400 mb-2">+{hpGain} PV</div>
              <p className="text-xs text-slate-400 font-bold">Vos emplacements de sorts ont également été mis à jour !</p>
            </div>
          )}
        </div>

        {rolled && (
          <button 
            onClick={() => onConfirm(hpGain)}
            className="w-full bg-green-600 hover:bg-green-500 text-white font-black py-3 rounded-lg transition-colors"
          >
            ACCEPTER LES CHANGEMENTS
          </button>
        )}
      </div>
    </div>
  );
}