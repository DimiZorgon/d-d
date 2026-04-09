"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
import { roll4d6DropLowest } from "../../lib/dndMath";

const RACES = ["Humain", "Elfe", "Nain", "Halfelin", "Sangdragon", "Tieffelin", "Demi-Orc", "Gnome", "Demi-Elfe"];
const CLASSES = ["Guerrier", "Mage", "Roublard", "Clerc", "Rôdeur", "Paladin", "Barde", "Barbare", "Druide", "Sorcier", "Moine", "Occultiste"];
const BACKGROUNDS = ["Acolyte", "Artisan de guilde", "Charlatan", "Criminel", "Ermite", "Gamin des rues", "Héros du peuple", "Marin", "Noble", "Sage", "Sauvageon", "Soldat"];
const ALIGNMENTS = ["Loyal Bon", "Neutre Bon", "Chaotique Bon", "Loyal Neutre", "Neutre", "Chaotique Neutre", "Loyal Mauvais", "Neutre Mauvais", "Chaotique Mauvais"];

const STATS = [
  { key: 'str', label: 'Force' }, { key: 'dex', label: 'Dextérité' }, { key: 'con', label: 'Constitution' },
  { key: 'int', label: 'Intelligence' }, { key: 'wis', label: 'Sagesse' }, { key: 'cha', label: 'Charisme' }
] as const;

export default function CharacterBuilder() {
  const router = useRouter();
  const { loadCharacter } = useCharacterStore();

  // 1. Identité
  const [name, setName] = useState("");
  const [race, setRace] = useState(RACES[0]);
  const [charClass, setCharClass] = useState(CLASSES[0]);
  const [background, setBackground] = useState(BACKGROUNDS[0]);
  const [alignment, setAlignment] = useState(ALIGNMENTS[4]); // Neutre par défaut
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // 2. Physique & Mental
  const [details, setDetails] = useState({
    age: "", height: "", weight: "", eyes: "", skin: "", hair: "",
    traits: "", ideals: "", bonds: "", flaws: ""
  });

  // 3. Stats
  const [rolledScores, setRolledScores] = useState<number[]>([]);
  const [rollsLogs, setRollsLogs] = useState<number[][]>([]);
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
    const indexedScores = scores.map((val, idx) => ({ val, logs: logs[idx] })).sort((a,b) => b.val - a.val);
    setRolledScores(indexedScores.map(x => x.val));
    setRollsLogs(indexedScores.map(x => x.logs));
    setAssignments({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
  };

  const handleAssign = (statKey: string, indexStr: string) => {
    const newIdx = indexStr === "" ? null : parseInt(indexStr);
    setAssignments(prev => {
      const next = { ...prev };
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

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setIsUploadingAvatar(true);
      setErrorMsg("");
      if (!event.target.files || event.target.files.length === 0) throw new Error("Vous devez sélectionner une image.");

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `hero-${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, file);
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
      setAvatarUrl(data.publicUrl);
    } catch (error: any) {
      setErrorMsg("Erreur lors de l'upload : " + error.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg("");
    if (!name.trim()) return setErrorMsg("Veuillez choisir un nom pour votre héros.");
    if (!allAssigned) return setErrorMsg("Veuillez assigner toutes vos caractéristiques.");

    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Vous devez être connecté.");

      const finalStats = {
        str: rolledScores[assignments.str!], dex: rolledScores[assignments.dex!],
        con: rolledScores[assignments.con!], int: rolledScores[assignments.int!],
        wis: rolledScores[assignments.wis!], cha: rolledScores[assignments.cha!]
      };

      const conMod = Math.floor((finalStats.con - 10) / 2);
      const baseHp = 10 + conMod; 

      const newChar = {
        user_id: user.id,
        name, race, class: charClass, avatar_url: avatarUrl,
        level: 1,
        hp: { current: baseHp, max: baseHp },
        stats: finalStats,
        inventory: [],
        xp: 0,
        currency: { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
        spells: [], spell_slots: {},
        details: { background, alignment, ...details }
      };

      const { data, error } = await supabase.from('characters').insert([newChar]).select().single();
      if (error) throw error;

      // Remise à zéro absolue du Store pour éviter les "fantômes"
      loadCharacter({
        id: data.id, name: data.name, avatarUrl: data.avatar_url || "",
        level: data.level, race: data.race, class: data.class,
        hp: data.hp, stats: data.stats,
        inventory: [], spells: [], spellSlots: {},
        currency: { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
        xp: 0, hitDice: { max: 1, current: 1, type: 8 }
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
      <div className="max-w-6xl mx-auto bg-slate-800 rounded-2xl shadow-2xl overflow-hidden border border-slate-700">
        
        <div className="bg-gradient-to-r from-amber-700 to-red-800 p-8 text-center text-white">
          <h1 className="text-4xl font-black uppercase tracking-widest drop-shadow-lg">Création de Héros</h1>
          <p className="opacity-80 mt-2 font-medium">Forgez votre légende selon les règles de D&D</p>
        </div>

        <div className="p-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
          
          {/* COLONNE GAUCHE : IDENTITÉ & LORE */}
          <div className="space-y-8">
            
            {/* IDENTITÉ */}
            <div>
              <h2 className="text-xl font-bold text-amber-500 mb-4 border-b border-slate-600 pb-1">1. Identité & Origines</h2>
              <div className="space-y-4">
                
                <div className="flex gap-4 items-center bg-slate-900 border border-slate-600 rounded-lg p-3">
                  <div className="w-16 h-16 rounded-full bg-slate-800 border-2 border-slate-600 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                    {avatarUrl ? <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : <span className="text-slate-500 text-xs">Avatar</span>}
                  </div>
                  <div className="flex-1">
                    <input type="file" id="hero-avatar" accept="image/*" onChange={handleAvatarUpload} disabled={isUploadingAvatar} className="hidden" />
                    <label htmlFor="hero-avatar" className={`cursor-pointer w-full flex items-center justify-center bg-slate-800 border border-slate-600 hover:border-amber-500 hover:text-amber-400 rounded-lg px-4 py-2 text-sm font-bold ${isUploadingAvatar ? 'opacity-50' : 'text-slate-300'}`}>
                      {isUploadingAvatar ? '⏳ Envoi...' : '📁 Uploader un portrait'}
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Nom du personnage</label>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:border-amber-500" placeholder="Ex: Drizzt Do'Urden" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Race</label>
                    <select value={race} onChange={(e) => setRace(e.target.value)} className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:border-amber-500">
                      {RACES.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Classe</label>
                    <select value={charClass} onChange={(e) => setCharClass(e.target.value)} className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:border-amber-500">
                      {CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Historique</label>
                    <select value={background} onChange={(e) => setBackground(e.target.value)} className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:border-amber-500">
                      {BACKGROUNDS.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Alignement</label>
                    <select value={alignment} onChange={(e) => setAlignment(e.target.value)} className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 focus:outline-none focus:border-amber-500 text-xs">
                      {ALIGNMENTS.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                </div>

              </div>
            </div>

            {/* APPARENCE PHYSIQUE */}
            <div>
              <h2 className="text-xl font-bold text-amber-500 mb-4 border-b border-slate-600 pb-1">2. Apparence Physique</h2>
              <div className="grid grid-cols-3 gap-3">
                {['age', 'height', 'weight'].map(key => (
                  <div key={key}>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">{key === 'age' ? 'Âge' : key === 'height' ? 'Taille' : 'Poids'}</label>
                    <input type="text" value={(details as any)[key]} onChange={e => setDetails({...details, [key]: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-1.5 focus:border-amber-500 text-sm" />
                  </div>
                ))}
                {['eyes', 'skin', 'hair'].map(key => (
                  <div key={key}>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">{key === 'eyes' ? 'Yeux' : key === 'skin' ? 'Peau' : 'Cheveux'}</label>
                    <input type="text" value={(details as any)[key]} onChange={e => setDetails({...details, [key]: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-1.5 focus:border-amber-500 text-sm" />
                  </div>
                ))}
              </div>
            </div>
            
            {/* MENTAL */}
            <div>
              <h2 className="text-xl font-bold text-amber-500 mb-4 border-b border-slate-600 pb-1">3. Profil Psychologique</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Traits de personnalité</label>
                  <textarea value={details.traits} onChange={e => setDetails({...details, traits: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded p-2 focus:border-amber-500 text-xs h-16 custom-scrollbar" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Idéaux</label>
                  <textarea value={details.ideals} onChange={e => setDetails({...details, ideals: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded p-2 focus:border-amber-500 text-xs h-16 custom-scrollbar" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Liens</label>
                  <textarea value={details.bonds} onChange={e => setDetails({...details, bonds: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded p-2 focus:border-amber-500 text-xs h-16 custom-scrollbar" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Défauts</label>
                  <textarea value={details.flaws} onChange={e => setDetails({...details, flaws: e.target.value})} className="w-full bg-slate-900 border border-slate-600 rounded p-2 focus:border-amber-500 text-xs h-16 custom-scrollbar" />
                </div>
              </div>
            </div>

          </div>

          {/* COLONNE DROITE : STATS */}
          <div className="space-y-6">
            <div>
              <div className="flex justify-between items-center mb-4 border-b border-slate-600 pb-1">
                <h2 className="text-xl font-bold text-amber-500">4. Caractéristiques</h2>
                <button onClick={handleRollStats} className="bg-slate-700 hover:bg-slate-600 text-amber-400 text-xs font-bold py-1.5 px-3 rounded shadow transition-colors">
                  {rolledScores.length > 0 ? "Relancer les dés" : "Lancer 4d6 (x6)"}
                </button>
              </div>

              {rolledScores.length === 0 ? (
                <div className="text-center p-8 bg-slate-900 rounded-xl border border-dashed border-slate-700 text-slate-500">
                  <p>Cliquez sur le bouton pour générer vos 6 scores de caractéristiques.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-wrap gap-2 justify-center">
                    {rolledScores.map((score, i) => {
                      const isUsed = Object.values(assignments).includes(i);
                      return (
                        <div key={i} className={`relative flex flex-col items-center justify-center w-16 h-16 rounded-lg font-bold text-xl border-2 transition-all ${isUsed ? 'bg-slate-800 border-slate-600 opacity-50' : 'bg-slate-700 border-amber-600 text-amber-400 shadow-[0_0_10px_rgba(217,119,6,0.3)]'}`}>
                          {score}
                          <span className="text-[0.6rem] font-normal text-slate-400 mt-0.5 absolute bottom-1">{rollsLogs[i].join('+')}</span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {STATS.map(stat => (
                      <div key={stat.key} className="flex flex-col bg-slate-900 p-3 rounded-lg border border-slate-700">
                        <label className="text-xs font-bold uppercase text-slate-400 tracking-wider mb-2">{stat.label}</label>
                        <select
                          value={assignments[stat.key] !== null ? assignments[stat.key]?.toString() : ""}
                          onChange={(e) => handleAssign(stat.key, e.target.value)}
                          className="bg-slate-800 text-white font-bold p-2 text-center rounded border border-slate-600 focus:outline-none focus:border-amber-500"
                        >
                          <option value="">--</option>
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
            <button onClick={() => router.push('/dashboard')} className="text-slate-500 hover:text-slate-300 text-sm font-medium">
              Annuler et retourner à l'Auberge
            </button>
          </div>
        </div>

      </div>
    </main>
  );
}