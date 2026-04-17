/**
 * @file page.tsx (Builder)
 * Interface de création de personnage (choix de Race, Classe, Historique, Stats).
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
import { calculateModifier, roll4d6DropLowest, getHitDieType } from "../../lib/dndMath";

/**
 * Les classes et races valides et leur équivalence JSON vers SRD 5e.
 */
const RACES = ["Humain", "Elfe", "Nain", "Halfelin", "Sangdragon", "Tieffelin", "Demi-Orc", "Gnome", "Demi-Elfe"];
const CLASSES = ["Guerrier", "Mage", "Roublard", "Clerc", "Rôdeur", "Paladin", "Barde", "Barbare", "Druide", "Sorcier", "Moine", "Occultiste"];
const BACKGROUNDS = ["Acolyte", "Artisan de guilde", "Charlatan", "Criminel", "Ermite", "Gamin des rues", "Héros du peuple", "Marin", "Noble", "Sage", "Sauvageon", "Soldat"];
const ALIGNMENTS = ["Loyal Bon", "Neutre Bon", "Chaotique Bon", "Loyal Neutre", "Neutre", "Chaotique Neutre", "Loyal Mauvais", "Neutre Mauvais", "Chaotique Mauvais"];

const CLASS_MAP: Record<string, string> = { "Guerrier": "Fighter", "Mage": "Wizard", "Roublard": "Rogue", "Clerc": "Cleric", "Rôdeur": "Ranger", "Paladin": "Paladin", "Barde": "Bard", "Barbare": "Barbarian", "Druide": "Druid", "Sorcier": "Sorcerer", "Moine": "Monk", "Occultiste": "Warlock" };
const RACE_MAP: Record<string, string> = { "Humain": "Human", "Elfe": "Elf", "Nain": "Dwarf", "Halfelin": "Halfling", "Sangdragon": "Dragonborn", "Tieffelin": "Tiefling", "Demi-Orc": "Half-Orc", "Gnome": "Gnome", "Demi-Elfe": "Half-Elf" };

const BACKGROUND_SKILLS: Record<string, string[]> = {
  "Acolyte": ["Perspicacité", "Religion"], "Artisan de guilde": ["Perspicacité", "Persuasion"], "Charlatan": ["Tromperie", "Escamotage"], "Criminel": ["Tromperie", "Discrétion"],
  "Ermite": ["Médecine", "Religion"], "Gamin des rues": ["Escamotage", "Discrétion"], "Héros du peuple": ["Dressage", "Survie"], "Marin": ["Athlétisme", "Perception"],
  "Noble": ["Histoire", "Persuasion"], "Sage": ["Arcanes", "Histoire"], "Sauvageon": ["Athlétisme", "Survie"], "Soldat": ["Athlétisme", "Intimidation"]
};

const ALL_SKILLS = ["Acrobaties", "Arcanes", "Athlétisme", "Discrétion", "Dressage", "Escamotage", "Histoire", "Intimidation", "Investigation", "Médecine", "Nature", "Perception", "Perspicacité", "Persuasion", "Religion", "Représentation", "Survie", "Tromperie"];
const CLASS_SKILL_CHOICES: Record<string, { choose: number, options: string[] }> = {
  "Barbare": { choose: 2, options: ["Dressage", "Athlétisme", "Intimidation", "Nature", "Perception", "Survie"] },
  "Barde": { choose: 3, options: ALL_SKILLS },
  "Clerc": { choose: 2, options: ["Histoire", "Perspicacité", "Médecine", "Persuasion", "Religion"] },
  "Druide": { choose: 2, options: ["Arcanes", "Dressage", "Perspicacité", "Médecine", "Nature", "Perception", "Religion", "Survie"] },
  "Guerrier": { choose: 2, options: ["Acrobaties", "Dressage", "Athlétisme", "Histoire", "Perspicacité", "Intimidation", "Perception", "Survie"] },
  "Mage": { choose: 2, options: ["Arcanes", "Histoire", "Perspicacité", "Investigation", "Médecine", "Religion"] },
  "Moine": { choose: 2, options: ["Acrobaties", "Athlétisme", "Histoire", "Perspicacité", "Religion", "Discrétion"] },
  "Occultiste": { choose: 2, options: ["Arcanes", "Tromperie", "Histoire", "Intimidation", "Investigation", "Nature", "Religion"] },
  "Paladin": { choose: 2, options: ["Athlétisme", "Perspicacité", "Intimidation", "Médecine", "Persuasion", "Religion"] },
  "Rôdeur": { choose: 3, options: ["Dressage", "Athlétisme", "Perspicacité", "Investigation", "Nature", "Perception", "Discrétion", "Survie"] },
  "Roublard": { choose: 4, options: ["Acrobaties", "Athlétisme", "Tromperie", "Perspicacité", "Intimidation", "Investigation", "Perception", "Représentation", "Persuasion", "Escamotage", "Discrétion"] },
  "Sorcier": { choose: 2, options: ["Arcanes", "Tromperie", "Perspicacité", "Intimidation", "Persuasion", "Religion"] }
};

const REVERSE_SKILL_MAP: Record<string, string> = {
  "Acrobaties": "Skill: Acrobatics", "Arcanes": "Skill: Arcana", "Athlétisme": "Skill: Athletics", "Discrétion": "Skill: Stealth", "Dressage": "Skill: Animal Handling", "Escamotage": "Skill: Sleight of Hand",
  "Histoire": "Skill: History", "Intimidation": "Skill: Intimidation", "Investigation": "Skill: Investigation", "Médecine": "Skill: Medicine", "Nature": "Skill: Nature", "Perception": "Skill: Perception",
  "Perspicacité": "Skill: Insight", "Persuasion": "Skill: Persuasion", "Religion": "Skill: Religion", "Représentation": "Skill: Performance", "Survie": "Skill: Survival", "Tromperie": "Skill: Deception"
};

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
  
  //  : AVATAR
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [rolledScores, setRolledScores] = useState<number[]>([]);
  const [assignments, setAssignments] = useState<Record<string, number | null>>({
    str: null, dex: null, con: null, int: null, wis: null, cha: null
  });

  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleRollStats = () => {
    const scores = Array.from({ length: 6 }, () => roll4d6DropLowest().total);
    setRolledScores(scores.sort((a, b) => b - a));
    setAssignments({ str: null, dex: null, con: null, int: null, wis: null, cha: null });
  };

  const handleAssign = (statKey: string, scoreIndex: number) => {
    setAssignments(prev => {
      const newAssignments = { ...prev };
      Object.keys(newAssignments).forEach(key => { if (newAssignments[key] === scoreIndex) newAssignments[key] = null; });
      newAssignments[statKey] = scoreIndex;
      return newAssignments;
    });
  };

  const allAssigned = rolledScores.length === 6 && Object.values(assignments).every(v => v !== null);
  
  const bgSkills = BACKGROUND_SKILLS[background] || [];
  const classChoiceData = CLASS_SKILL_CHOICES[charClass];
  const availableClassOptions = classChoiceData.options.filter(s => !bgSkills.includes(s));

  const toggleSkill = (skill: string) => {
    setSelectedSkills(prev => {
      if (prev.includes(skill)) return prev.filter(s => s !== skill);
      if (prev.length >= classChoiceData.choose) return prev; 
      return [...prev, skill];
    });
  };

  const handleGoToStep3 = () => {
    setSelectedSkills([]); 
    setStep(3);
  };

  const handleSave = async () => {
    if (selectedSkills.length < classChoiceData.choose) return setErrorMsg(`Veuillez choisir ${classChoiceData.choose} compétences.`);
    setIsSaving(true);
    setErrorMsg("");

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return router.push("/login");

    let avatar_url = "";
    if (avatarFile) {
      const fileExt = avatarFile.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, avatarFile);
      if (!uploadError) {
        const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
        avatar_url = publicUrlData.publicUrl;
      }
    }

    const englishClass = CLASS_MAP[charClass] || charClass;
    const englishRace = RACE_MAP[race] || race;
    
    const { data: classRow } = await supabase.from('srd_compendium').select('data').eq('type', 'Classes').ilike('name', englishClass).single();
    const { data: raceRow } = await supabase.from('srd_compendium').select('data').eq('type', 'Races').ilike('name', englishRace).single();

    const classData = classRow?.data;
    const raceData = raceRow?.data;

    let finalStats: Record<string, number> = {
      str: rolledScores[assignments.str as number],
      dex: rolledScores[assignments.dex as number],
      con: rolledScores[assignments.con as number],
      int: rolledScores[assignments.int as number],
      wis: rolledScores[assignments.wis as number],
      cha: rolledScores[assignments.cha as number]
    };

    if (raceData?.ability_bonuses) {
      raceData.ability_bonuses.forEach((ab: any) => {
        const statKey = ab.ability_score.index.toLowerCase();
        if (finalStats[statKey] !== undefined) finalStats[statKey] += ab.bonus;
      });
    }

    const hitDie = getHitDieType(charClass);
    const startingHp = hitDie + calculateModifier(finalStats.con);

    let inventory = [];
    if (classData?.starting_equipment) {
      inventory = classData.starting_equipment.map((se: any, idx: number) => ({
        id: `start-${idx}`,
        name: se.equipment?.name || "Objet de classe",
        weight: 0, 
        isEquipped: false, 
        description: [`Quantité: ${se.quantity}`],
        data: se.equipment 
      }));
    }
    if (inventory.length === 0) inventory.push({ id: "start-pack", name: "Pack d'aventurier", weight: 10, isEquipped: false, description: ["Équipement de base."] });

    const proficiencies: string[] = [];
    if (classData?.proficiencies) proficiencies.push(...classData.proficiencies.map((p: any) => p.name));
    if (raceData?.starting_proficiencies) proficiencies.push(...raceData.starting_proficiencies.map((p: any) => p.name));
    
    const allChosenSkills = [...bgSkills, ...selectedSkills];
    allChosenSkills.forEach(skill => {
        const apiName = REVERSE_SKILL_MAP[skill];
        if (apiName && !proficiencies.includes(apiName)) proficiencies.push(apiName);
    });

    const savingThrows = classData?.saving_throws ? classData.saving_throws.map((st: any) => st.name) : [];
    const speed = raceData?.speed || 30;
    const languages = raceData?.languages ? raceData.languages.map((l: any) => l.name) : ["Common"];

    const newChar = {
      user_id: user.id,
      name, race, class: charClass,
      avatar_url, // ON SAUVEGARDE L'AVATAR ICI
      level: 1, xp: 0,
      hp: { current: startingHp, max: startingHp },
      hit_dice: { current: 1, max: 1, type: hitDie },
      stats: finalStats,
      currency: { pc: 0, pa: 0, pe: 0, po: 10, pp: 0 },
      details: { background, alignment, speed, languages, proficiencies, savingThrows },
      inventory,
      spells: [], spell_slots: {}, resources: [],
      death_saves: { successes: 0, failures: 0 }
    };

    const { data, error } = await supabase.from('characters').insert([newChar]).select().single();

    if (error) { setErrorMsg(error.message); setIsSaving(false); } 
    else { setCharStore(data); router.push(`/play?id=${data.id}`); }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-red-500/30">
      <div className="max-w-4xl mx-auto pt-12 pb-24 px-4 sm:px-6 relative z-10">
        <header className="mb-12 text-center">
          <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-br from-red-500 to-amber-500 tracking-tighter mb-4">
            Forgez votre Destin
          </h1>
          <p className="text-slate-400 text-lg">Étape {step} sur 3 : {step === 1 ? 'Identité' : step === 2 ? 'Attributs' : 'Compétences'}</p>
        </header>

        <div className="bg-slate-900/80 backdrop-blur-md rounded-3xl border border-slate-800 shadow-2xl overflow-hidden">
          
          {/* ÉTAPE 1 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 1 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/*  : MODULE D'AVATAR */}
              <div className="col-span-1 md:col-span-2 flex items-center gap-6 bg-slate-950 p-6 rounded-xl border border-slate-700 shadow-inner">
                <div className="w-20 h-20 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-600 flex items-center justify-center shrink-0">
                  {avatarPreview ? <img src={avatarPreview} className="w-full h-full object-cover" alt="Preview" /> : <span className="text-3xl">👤</span>}
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Portrait du Héros (Optionnel)</label>
                  <input type="file" accept="image/*" onChange={handleAvatarChange} className="text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-bold file:bg-red-900/30 file:text-red-400 hover:file:bg-red-900/50 cursor-pointer transition-colors" />
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Nom du Personnage</label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Gimli, Legolas..." className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-lg focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all placeholder:text-slate-700"/>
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
              <button disabled={!name} onClick={() => setStep(2)} className="bg-red-600 hover:bg-red-500 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed">Suivant </button>
            </div>
          </div>

          {/* ÉTAPE 2 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 2 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="flex items-center gap-4 mb-8">
              <button onClick={() => setStep(1)} className="text-slate-400 hover:text-white font-bold px-4 py-2 bg-slate-800 rounded-lg">← Retour</button>
              <h2 className="text-2xl font-black text-white">Génération des Caractéristiques</h2>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 md:p-8 mb-8 text-center">
              <p className="text-slate-400 mb-6 max-w-2xl mx-auto">Lancez les dés (4d6) et répartissez vos scores.</p>
              {rolledScores.length === 0 ? (
                <button onClick={handleRollStats} className="bg-amber-600 hover:bg-amber-500 text-white px-8 py-4 rounded-xl font-black text-xl shadow-[0_0_20px_rgba(217,119,6,0.4)] transition-all hover:scale-105 active:scale-95">🎲 LANCER LES DÉS</button>
              ) : (
                <div className="animate-in zoom-in-95 duration-300">
                  <div className="flex flex-wrap justify-center gap-3 mb-8">
                    {rolledScores.map((score, idx) => {
                      const isAssigned = Object.values(assignments).includes(idx);
                      return (
                        <div key={idx} className={`w-16 h-16 md:w-20 md:h-20 flex items-center justify-center rounded-xl text-2xl md:text-3xl font-black font-mono transition-all duration-500 ${isAssigned ? 'bg-slate-800 text-slate-600 border border-slate-700 scale-95' : 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg border-2 border-amber-300/30'}`}>{score}</div>
                      );
                    })}
                    <button onClick={handleRollStats} className="ml-4 text-xs font-bold text-slate-500 hover:text-white underline underline-offset-4 self-end mb-2">Relancer</button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-left">
                    {STATS.map(stat => (
                      <div key={stat.key} className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-300">{stat.label}</label>
                        <select value={assignments[stat.key] !== null ? assignments[stat.key]! : ""} onChange={(e) => handleAssign(stat.key, parseInt(e.target.value))} className="bg-slate-950 border border-slate-600 rounded-lg p-2 text-white focus:border-amber-500 outline-none">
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
            <div className="mt-12 flex justify-end">
              <button disabled={!allAssigned} onClick={handleGoToStep3} className={`px-8 py-3 rounded-xl font-bold shadow-lg transition-all ${allAssigned ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-slate-800 text-slate-600 cursor-not-allowed'}`}>Suivant ➔</button>
            </div>
          </div>

          {/* ÉTAPE 3 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 3 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="flex items-center gap-4 mb-8">
              <button onClick={() => setStep(2)} className="text-slate-400 hover:text-white font-bold px-4 py-2 bg-slate-800 rounded-lg">← Retour</button>
              <h2 className="text-2xl font-black text-white">Choix des Maîtrises</h2>
            </div>
            
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 md:p-8 mb-8">
              <div className="mb-8 border-b border-slate-800 pb-6">
                <h3 className="text-amber-500 font-bold mb-3 uppercase text-sm">Liées à votre Historique ({background})</h3>
                <div className="flex gap-3">
                  {bgSkills.map((skill, idx) => (
                    <div key={idx} className="bg-slate-800 border border-amber-500/30 px-4 py-2 rounded-lg text-amber-100 font-bold flex items-center gap-2">
                      <span className="text-emerald-500">✔</span> {skill}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-purple-400 font-bold mb-2 uppercase text-sm">Liées à votre Classe ({charClass})</h3>
                <p className="text-slate-400 text-sm mb-4">Choisissez <span className="text-white font-black">{classChoiceData.choose}</span> compétence(s) parmi les suivantes :</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {availableClassOptions.map(skill => {
                    const isSelected = selectedSkills.includes(skill);
                    const isMaxReached = selectedSkills.length >= classChoiceData.choose && !isSelected;
                    return (
                      <button
                        key={skill}
                        onClick={() => toggleSkill(skill)}
                        disabled={isMaxReached}
                        className={`text-left px-4 py-3 rounded-lg border transition-all ${isSelected ? 'bg-purple-900/50 border-purple-500 text-white' : isMaxReached ? 'bg-slate-900 border-slate-800 text-slate-600 opacity-50 cursor-not-allowed' : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'}`}
                      >
                        {skill}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="text-center">
              {errorMsg && <p className="text-red-400 font-bold mb-4 bg-red-900/20 p-2 rounded">{errorMsg}</p>}
              <button
                onClick={handleSave}
                disabled={isSaving || selectedSkills.length < classChoiceData.choose}
                className={`w-full md:w-auto px-12 py-4 text-xl font-black rounded-xl transition-all ${(selectedSkills.length === classChoiceData.choose) ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(22,163,74,0.4)] hover:scale-105' : 'bg-slate-700 cursor-not-allowed text-slate-500'}`}
              >
                {isSaving ? "Invocation en cours..." : "Entrer dans la Légende"}
              </button>
              <div className="mt-4">
                <button onClick={() => router.push('/dashboard')} className="text-slate-500 hover:text-slate-300 text-sm font-bold underline underline-offset-4">Retour au menu principal</button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}