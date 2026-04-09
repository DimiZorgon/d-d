"use client";
import React, { useState } from "react";
import { rollDice, calculateModifier, getHitDieType } from "../../../lib/dndMath";

export default function LevelUpModal({ char, onConfirm }: any) {
  const [rolled, setRolled] = useState(false);
  const [hpGain, setHpGain] = useState(0);
  const hitDie = getHitDieType(char.class);
  const conMod = calculateModifier(char.stats.con);

  const handleRoll = () => {
    const roll = rollDice(hitDie);
    const total = Math.max(1, roll + conMod); // Minimum 1 PV gagné
    setHpGain(total);
    setRolled(true);
  };

  return (
    <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-900 border-2 border-blue-500 rounded-2xl max-w-md w-full p-8 shadow-[0_0_50px_rgba(59,130,246,0.5)] text-center animate-in zoom-in-95">
        <h2 className="text-4xl font-black text-white mb-2">NIVEAU {char.nextLevel} !</h2>
        <p className="text-blue-400 font-bold mb-6 uppercase tracking-widest">Montée de niveau détectée</p>
        
        <div className="bg-slate-800 rounded-xl p-6 mb-8 border border-slate-700">
          <p className="text-slate-300 text-sm mb-4">
            En tant que <span className="text-white font-bold">{char.class}</span>, lancez votre <span className="text-blue-400 font-bold">d{hitDie}</span> pour vos nouveaux PV :
          </p>
          
          {!rolled ? (
            <button 
              onClick={handleRoll}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-xl text-xl shadow-lg transition-transform active:scale-95"
            >
              🎲 LANCER LE DÉ
            </button>
          ) : (
            <div className="animate-in fade-in slide-in-from-bottom-2">
              <div className="text-5xl font-black text-green-400 mb-2">+{hpGain} PV</div>
              <p className="text-xs text-slate-500 font-mono">(Résultat du dé + modif. CON {conMod})</p>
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