"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
import { roll4d6DropLowest } from "../../lib/dndMath";

const RACES = ["Humain", "Elfe", "Nain", "Halfelin", "Sangdragon", "Tieffelin", "Demi-Orc"];
const CLASSES = ["Guerrier", "Mage", "Roublard", "Clerc", "Rôdeur", "Paladin", "Barde"];
const STATS = [
  { key: 'str', label: 'Force' },
  { key: 'dex', label: 'Dextérité' },
  { key: 'con', label: 'Constitution' },
  { key: 'int', label: 'Intelligence' },
  { key: 'wis', label: 'Sagesse' },
  { key: 'cha', label: 'Charisme' }
] as const;

export default function CharacterBuilder() {
  const router = useRouter();
  const { loadCharacter } = useCharacterStore();

  const [name, setName] = useState("");
  const [race, setRace] = useState(RACES[0]);
  const [charClass, setCharClass] = useState(CLASSES[0]);
  const [avatarUrl, setAvatarUrl] = useState("");

  const [rolledScores, setRolledScores] = useState<number[]>([]);
  const [rollsLogs, setRollsLogs] = useState<number[][]>([]);
  // Store the index of the rolledScores array that is mapped to each stat
  const [assignments, setAssignments] = useState<Record<string, number | null>>({
    str: null, dex: null, con: null, int: null, wis: null, cha: null
  });

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleRollStats = () => {
    const scores: number[] = [];
    const logs: number[][] = [];
    for (let i = 0; i < 6; i++) {
        const result = roll4d6DropLowest();
        scores.push(result.total);
        logs.push(result.rolls);
    }
    // Sort descending for easier assignment
    const indexedScores = scores.map((val, idx) => ({ val, logs: logs[idx] })).sort((a,b) => b.val - a.val);
    
    setRolledScores(indexedScores.map(x => x.val));
    setRollsLogs(indexedScores.map(x => x.logs));
    setAssignments({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
  };

  const handleAssign = (statKey: string, indexStr: string) => {
    const newIdx = indexStr === "" ? null : parseInt(indexStr);
    
    setAssignments(prev => {
      const next = { ...prev };
      // If we are assigning a new index, check if some other stat has it
      if (newIdx !== null) {
        for (const [k, v] of Object.entries(next)) {
          if (v === newIdx) next[k] = null;
        }
      }
      next[statKey] = newIdx;
      return next;
    });
  };

  const allAssigned = Object.values(assignments).every(v => v !== null) && rolledScores.length === 6;

  const handleSave = async () => {
    setErrorMsg("");
    if (!name.trim()) {
      setErrorMsg("Veuillez choisir un nom pour votre héros.");
      return;
    }
    if (!allAssigned) {
      setErrorMsg("Veuillez assigner toutes vos caractéristiques.");
      return;
    }

    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Vous devez être connecté.");

      const finalStats = {
        str: rolledScores[assignments.str!],
        dex: rolledScores[assignments.dex!],
        con: rolledScores[assignments.con!],
        int: rolledScores[assignments.int!],
        wis: rolledScores[assignments.wis!],
        cha: rolledScores[assignments.cha!]
      };

      // Base HP for level 1 (simplified default based on class max hit die + Con Mod)
      // Usually would be dynamic but let's default to a safe 10 for now if not computed perfectly
      const conMod = Math.floor((finalStats.con - 10) / 2);
      const baseHp = 10 + conMod; 

      const newChar = {
        user_id: user.id,
        name,
        race,
        class: charClass,
        avatar_url: avatarUrl,
        level: 1,
        hp: { current: baseHp, max: baseHp },
        stats: finalStats,
        inventory: []
      };

      const { data, error } = await supabase
        .from('characters')
        .insert([newChar])
        .select()
        .single();

      if (error) throw error;

      // Load in Zustand
      loadCharacter({
        name: data.name,
        avatarUrl: data.avatar_url || "",
        level: data.level,
        race: data.race,
        class: data.class,
        hp: data.hp,
        stats: data.stats,
        inventory: data.inventory || [],
      });

      router.push("/play");

    } catch (err: any) {
      setErrorMsg(err.message || "Erreur de création.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-900 text-slate-200 py-10 px-4">
      <div className="max-w-4xl mx-auto bg-slate-800 rounded-2xl shadow-2xl overflow-hidden border border-slate-700">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-700 to-red-800 p-8 text-center text-white">
          <h1 className="text-4xl font-black uppercase tracking-widest drop-shadow-lg">
            Création de Héros
          </h1>
          <p className="opacity-80 mt-2 font-medium">Forgez votre légende</p>
        </div>

        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-12">
          
          {/* Left Column: Basics */}
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-amber-500 mb-4 border-b border-slate-600 pb-1">1. Identité</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-1 text-slate-300">Nom du personnage</label>
                  <input 
                    type="text" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 transition-colors"
                    placeholder="Ex: Gandalf, Drizzt..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1 text-slate-300">Avatar (Lien Image URL)</label>
                  <div className="flex gap-4 items-center">
                    <div className="w-16 h-16 rounded-full bg-slate-900 border-2 border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="Avatar Preview" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-slate-500 text-xs text-center border-dashed border">Pas<br/>d&apos;image</span>
                      )}
                    </div>
                    <input 
                      type="url" 
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 transition-colors text-sm"
                      placeholder="https://imgur.com/votre-image.jpg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1 text-slate-300">Race</label>
                  <select 
                    value={race} 
                    onChange={(e) => setRace(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 transition-colors"
                  >
                    {RACES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1 text-slate-300">Classe</label>
                  <select 
                    value={charClass} 
                    onChange={(e) => setCharClass(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-amber-500 transition-colors"
                  >
                    {CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Stats */}
          <div className="space-y-6">
            <div>
              <div className="flex justify-between items-center mb-4 border-b border-slate-600 pb-1">
                <h2 className="text-xl font-bold text-amber-500">2. Caractéristiques</h2>
                <button 
                  onClick={handleRollStats}
                  className="bg-slate-700 hover:bg-slate-600 text-amber-400 text-sm font-bold py-1 px-3 rounded shadow transition-colors"
                >
                  {rolledScores.length > 0 ? "Relancer les dés" : "Lancer 4d6 (x6)"}
                </button>
              </div>

              {rolledScores.length === 0 ? (
                <div className="text-center p-8 bg-slate-900 rounded-xl border border-dashed border-slate-700 text-slate-500">
                  <p>Cliquez sur le bouton ci-dessus pour générer vos 6 scores de caractéristiques.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Visualisation des scores */}
                  <div className="flex flex-wrap gap-2 justify-center">
                    {rolledScores.map((score, i) => {
                      const isUsed = Object.values(assignments).includes(i);
                      return (
                        <div key={i} className={`relative flex flex-col items-center justify-center w-16 h-16 rounded-lg font-bold text-xl border-2 transition-all ${isUsed ? 'bg-slate-800 border-slate-600 opacity-50' : 'bg-slate-700 border-amber-600 text-amber-400 shadow-[0_0_10px_rgba(217,119,6,0.3)]'}`}>
                          {score}
                          <span className="text-[0.6rem] font-normal text-slate-400 mt-0.5 absolute bottom-1">
                            {rollsLogs[i].map(d => d).join('+')}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  {/* Assignation */}
                  <div className="grid grid-cols-2 gap-4">
                    {STATS.map(stat => (
                      <div key={stat.key} className="flex flex-col bg-slate-900 p-3 rounded-lg border border-slate-700">
                        <label className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">
                          {stat.label}
                        </label>
                        <select
                          value={assignments[stat.key] !== null ? assignments[stat.key]?.toString() : ""}
                          onChange={(e) => handleAssign(stat.key, e.target.value)}
                          className="bg-slate-800 text-white font-bold p-2 text-center rounded border border-slate-600 focus:outline-none focus:border-amber-500"
                        >
                          <option value="">--</option>
                          {rolledScores.map((score, idx) => {
                            const usedBy = Object.entries(assignments).find(([k, v]) => v === idx && k !== stat.key);
                            if (usedBy) return null; // Hide if another stat is using it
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

        {/* Footer / Submit */}
        <div className="bg-slate-900 p-8 border-t border-slate-700 text-center">
          {errorMsg && <p className="text-red-400 font-bold mb-4">{errorMsg}</p>}
          <button
            onClick={handleSave}
            disabled={isSaving}
            className={`w-full md:w-auto px-12 py-4 text-xl font-black rounded-xl transition-all ${allAssigned && name ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(22,163,74,0.4)] hover:scale-105' : 'bg-slate-700 cursor-not-allowed text-slate-500'}`}
          >
            {isSaving ? "Invocation en cours..." : "Entrer dans la Légende"}
          </button>
          <div className="mt-4">
            <button onClick={() => router.push('/dashboard')} className="text-slate-500 hover:text-slate-300 text-sm font-medium">
              Annuler et retourner à la sélection
            </button>
          </div>
        </div>

      </div>
    </main>
  );
}
