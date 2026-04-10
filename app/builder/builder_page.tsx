"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
// 🔴 IMPORTATION DES FONCTIONS DE dndMath.ts
import { calculateModifier, roll4d6DropLowest, getHitDieType } from "../../lib/dndMath";

const RACES = ["Humain", "Elfe", "Nain", "Halfelin", "Sangdragon", "Tieffelin", "Demi-Orc", "Gnome", "Demi-Elfe"];
const CLASSES = ["Guerrier", "Mage", "Roublard", "Clerc", "Rôdeur", "Paladin", "Barde", "Barbare", "Druide", "Sorcier", "Moine", "Occultiste"];
const BACKGROUNDS = ["Acolyte", "Artisan de guilde", "Charlatan", "Criminel", "Ermite", "Gamin des rues", "Héros du peuple", "Marin", "Noble", "Sage", "Sauvageon", "Soldat"];
const ALIGNMENTS = ["Loyal Bon", "Neutre Bon", "Chaotique Bon", "Loyal Neutre", "Neutre", "Chaotique Neutre", "Loyal Mauvais", "Neutre Mauvais", "Chaotique Mauvais"];

const STATS = [
  { key: 'str', label: 'Force' }, { key: 'dex', label: 'Dextérité' }, { key: 'con', label: 'Constitution' },
  { key: 'int', label: 'Intelligence' }, { key: 'wis', label: 'Sagesse' }, { key: 'cha', label: 'Charisme' }
] as const;

export default function Builder() {
  const router = useRouter();
  const setCharStore = useCharacterStore(state => state.loadCharacter);

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [race, setRace] = useState(RACES[0]);
  const [charClass, setCharClass] = useState(CLASSES[0]);
  const [background, setBackground] = useState(BACKGROUNDS[0]);
  const [alignment, setAlignment] = useState(ALIGNMENTS[4]);

  const [rolledScores, setRolledScores] = useState<number[]>([]);
  const [assignments, setAssignments] = useState<Record<string, number | null>>({
    str: null, dex: null, con: null, int: null, wis: null, cha: null
  });

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleRollStats = () => {
    // 🔴 UTILISATION DE TA FONCTION (on récupère juste 'total')
    const scores = Array.from({ length: 6 }, () => roll4d6DropLowest().total);
    setRolledScores(scores.sort((a, b) => b - a)); // Trie du plus grand au plus petit
    setAssignments({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
  };

  const handleAssign = (statKey: string, scoreIndex: number) => {
    setAssignments(prev => {
      const newAssignments = { ...prev };
      Object.keys(newAssignments).forEach(key => {
        if (newAssignments[key] === scoreIndex) newAssignments[key] = null;
      });
      newAssignments[statKey] = scoreIndex;
      return newAssignments;
    });
  };

  const allAssigned = rolledScores.length === 6 && Object.values(assignments).every(v => v !== null);

  const handleSave = async () => {
    if (!name || !allAssigned) return setErrorMsg("Veuillez remplir toutes les informations et assigner vos caractéristiques.");
    setIsSaving(true);
    setErrorMsg("");

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    const finalStats = {
      str: rolledScores[assignments.str as number],
      dex: rolledScores[assignments.dex as number],
      con: rolledScores[assignments.con as number],
      int: rolledScores[assignments.int as number],
      wis: rolledScores[assignments.wis as number],
      cha: rolledScores[assignments.cha as number]
    };

    // 🔴 UTILISATION DE TA FONCTION POUR LE DÉ DE VIE
    const hitDie = getHitDieType(charClass);
    const startingHp = hitDie + calculateModifier(finalStats.con);

    const newChar = {
      user_id: user.id,
      name,
      race,
      class: charClass,
      level: 1,
      xp: 0,
      hp: { current: startingHp, max: startingHp },
      hit_dice: { current: 1, max: 1, type: hitDie },
      stats: finalStats,
      currency: { pc: 0, pa: 0, pe: 0, po: 10, pp: 0 },
      details: { background, alignment },
      inventory: [{ id: "start-pack", name: "Pack d'aventurier", weight: 10, isEquipped: false, description: ["Équipement de base."] }],
      spells: [],
      spell_slots: {},
      resources: [],
      death_saves: { successes: 0, failures: 0 }
    };

    const { data, error } = await supabase.from('characters').insert([newChar]).select().single();

    if (error) {
      setErrorMsg(error.message);
      setIsSaving(false);
    } else {
      setCharStore(data);
      router.push('/play');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-red-500/30">
      <div className="max-w-4xl mx-auto pt-12 pb-24 px-4 sm:px-6 relative z-10">
        <header className="mb-12 text-center">
          <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-br from-red-500 to-amber-500 tracking-tighter mb-4">
            Forgez votre Destin
          </h1>
          <p className="text-slate-400 text-lg">Étape {step} sur 2 : {step === 1 ? 'Identité & Origines' : 'Attributs & Capacités'}</p>
        </header>

        <div className="bg-slate-900/80 backdrop-blur-md rounded-3xl border border-slate-800 shadow-2xl overflow-hidden">
          {/* Step 1 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 1 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Nom du Personnage</label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)}  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all"/>
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Race</label>
                  <select value={race} onChange={e => setRace(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all cursor-pointer">
                    {RACES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Classe</label>
                  <select value={charClass} onChange={e => setCharClass(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all cursor-pointer">
                    {CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Historique</label>
                  <select value={background} onChange={e => setBackground(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all cursor-pointer">
                    {BACKGROUNDS.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Alignement</label>
                  <select value={alignment} onChange={e => setAlignment(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all cursor-pointer">
                    {ALIGNMENTS.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
              </div>
            </div>
            
            <div className="mt-12 flex justify-end">
              <button disabled={!name} onClick={() => setStep(2)} className="bg-red-600 hover:bg-red-500 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                Suivant ➔
              </button>
            </div>
          </div>

          {/* Step 2 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 2 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="flex items-center gap-4 mb-8">
              <button onClick={() => setStep(1)} className="text-slate-400 hover:text-white font-bold px-4 py-2 bg-slate-800 rounded-lg">
                ← Retour
              </button>
              <h2 className="text-2xl font-black text-white">Génération des Caractéristiques</h2>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 md:p-8 mb-8 text-center">
              <p className="text-slate-400 mb-6 max-w-2xl mx-auto">Lancez les dés pour déterminer vos caractéristiques innées (Méthode 4d6). Répartissez ensuite ces scores selon la classe que vous avez choisie.</p>
              
              {rolledScores.length === 0 ? (
                <button onClick={handleRollStats} className="bg-amber-600 hover:bg-amber-500 text-white px-8 py-4 rounded-xl font-black text-xl shadow-[0_0_20px_rgba(217,119,6,0.4)] transition-all hover:scale-105 active:scale-95">
                  🎲 LANCER LES DÉS (4d6)
                </button>
              ) : (
                <div className="animate-in zoom-in-95 duration-300">
                  <div className="flex flex-wrap justify-center gap-3 mb-8">
                    {rolledScores.map((score, idx) => {
                      const isAssigned = Object.values(assignments).includes(idx);
                      return (
                        <div key={idx} className={`w-16 h-16 md:w-20 md:h-20 flex items-center justify-center rounded-xl text-2xl md:text-3xl font-black font-mono transition-all duration-500 ${isAssigned ? 'bg-slate-800 text-slate-600 border border-slate-700 scale-95' : 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg border-2 border-amber-300/30'}`}>
                          {score}
                        </div>
                      );
                    })}
                    <button onClick={handleRollStats} className="ml-4 text-xs font-bold text-slate-500 hover:text-white underline underline-offset-4 self-end mb-2">Relancer</button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-left">
                    {STATS.map(stat => (
                      <div key={stat.key} className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-300">{stat.label}</label>
                        <select 
                          value={assignments[stat.key] !== null ? assignments[stat.key]! : ""} 
                          onChange={(e) => handleAssign(stat.key, parseInt(e.target.value))}
                          className="bg-slate-950 border border-slate-600 rounded-lg p-2 text-white focus:border-amber-500 outline-none"
                        >
                          <option value="" disabled>-- Choisir --</option>
                          {rolledScores.map((score, idx) => {
                            const usedBy = Object.entries(assignments).find(([k, v]) => v === idx && k !== stat.key);
                            if (usedBy) return null;
                            return <option key={idx} value={idx}>{score}</option>
                          })}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="bg-slate-900 p-8 border-t border-slate-700 text-center">
          {errorMsg && <p className="text-red-400 font-bold mb-4 bg-red-900/20 p-2 rounded">{errorMsg}</p>}
          <button
            onClick={handleSave}
            disabled={isSaving}
            className={`w-full md:w-auto px-12 py-4 text-xl font-black rounded-xl transition-all ${allAssigned && name ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(22,163,74,0.4)] hover:scale-105' : 'bg-slate-700 cursor-not-allowed text-slate-500'}`}
          >
            {isSaving ? "Invocation en cours..." : "Entrer dans la Légende"}
          </button>
          <div className="mt-4">
            <button onClick={() => router.push('/dashboard')} className="text-slate-500 hover:text-slate-300 text-sm font-bold underline underline-offset-4">Retour au menu principal</button>
          </div>
        </div>
      </div>
    </main>
  );
}