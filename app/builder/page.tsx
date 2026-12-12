/**
 * @file page.tsx (Builder)
 * Interface de création de personnage (choix de Race, Classe, Historique, Stats).
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
import { roll4d6DropLowest } from "../../lib/dndMath";

/**
 * Les classes et races valides et leur équivalence JSON vers SRD 5e.
 */
const RACES = ["Humain", "Elfe", "Nain", "Halfelin", "Sangdragon", "Tieffelin", "Demi-Orc", "Gnome", "Demi-Elfe"];
const CLASSES = ["Guerrier", "Mage", "Roublard", "Clerc", "Rôdeur", "Paladin", "Barde", "Barbare", "Druide", "Sorcier", "Moine", "Occultiste"];
const BACKGROUNDS = ["Acolyte", "Artisan de guilde", "Charlatan", "Criminel", "Ermite", "Gamin des rues", "Héros du peuple", "Marin", "Noble", "Sage", "Sauvageon", "Soldat"];
const ALIGNMENTS = ["Loyal Bon", "Neutre Bon", "Chaotique Bon", "Loyal Neutre", "Neutre", "Chaotique Neutre", "Loyal Mauvais", "Neutre Mauvais", "Chaotique Mauvais"];

const CLASS_MAP: Record<string, string> = { "Guerrier": "Fighter", "Mage": "Wizard", "Roublard": "Rogue", "Clerc": "Cleric", "Rôdeur": "Ranger", "Paladin": "Paladin", "Barde": "Bard", "Barbare": "Barbarian", "Druide": "Druid", "Sorcier": "Sorcerer", "Moine": "Monk", "Occultiste": "Warlock" };
const RACE_MAP: Record<string, string> = { "Humain": "Human", "Elfe": "Elf", "Nain": "Dwarf", "Halfelin": "Halfling", "Sangdragon": "Dragonborn", "Tieffelin": "Tiefling", "Demi-Orc": "Half-Orc", "Gnome": "Gnome", "Demi-Elfe": "Half-Elf" };

function createAvatarFileName(fileExt: string | undefined): string {
  return `${Date.now()}-${Math.random()}.${fileExt}`;
}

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

    // 🛡️ SÉCURITÉ DE L'AVATAR CÔTÉ CLIENT
    if (avatarFile) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(avatarFile.type)) {
        setErrorMsg("🔒 Sécurité : Seules les images JPG, PNG et WEBP sont autorisées.");
        setIsSaving(false);
        return;
      }
      if (avatarFile.size > 2 * 1024 * 1024) {
        setErrorMsg("Le fichier est trop lourd. (Limite : 2 Mo)");
        setIsSaving(false);
        return;
      }

      const fileExt = avatarFile.name.split('.').pop();
      const fileName = createAvatarFileName(fileExt);
      const { error: uploadError } = await supabase.storage.from('avatars').upload(fileName, avatarFile, {
        contentType: avatarFile.type // Force le type MIME pour la sécurité backend
      });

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

    const finalStats: Record<string, number> = {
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

    // Récupération de la campagne en cours si on vient d'un lien d'invitation
    const pendingCampaignId = typeof window !== 'undefined' ? localStorage.getItem('pendingCampaignJoin') : null;

    // 🛡️ L'OBJET PAYLOAD POUR LE SERVEUR
    const payload = {
      name: name.trim(),
      race: race,
      class: charClass,
      avatar_url: avatar_url,
      stats: finalStats,
      currency: { pc: 0, pa: 0, pe: 0, po: 10, pp: 0 },
      campaign_id: pendingCampaignId || null,
      details: {
        background,
        alignment,
        speed,
        languages,
        proficiencies,
        savingThrows
      },
      inventory: inventory
    };

    // 🛡️ APPEL RPC : Le serveur SQL va refaire les calculs de PV et filtrer la triche
    const { data: newCharId, error: rpcError } = await supabase.rpc('create_secure_character', {
      char_data: payload
    });

    if (rpcError) {
      console.error("Erreur RPC :", rpcError);
      setErrorMsg("Échec de l'incantation : " + rpcError.message);
      setIsSaving(false);
      return;
    }

    // Redirection
    if (pendingCampaignId) {
      if (typeof window !== 'undefined') localStorage.removeItem('pendingCampaignJoin');
      router.push(`/play`);
    } else {
      router.push(`/dashboard`);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 text-stone-200 font-sans selection:bg-red-900/40">
      <div className="max-w-4xl mx-auto pt-12 pb-24 px-4 sm:px-6 relative z-10">
        <header className="mb-12 text-center">
          <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-br from-red-700 to-amber-600 tracking-tighter mb-4 font-serif uppercase drop-shadow-md">
            Forgez votre Destin
          </h1>
          <p className="text-stone-500 text-lg font-serif italic">Étape {step} sur 3 : {step === 1 ? 'Identité du Héros' : step === 2 ? 'Attributs Héroïques' : 'Compétences de Légende'}</p>
        </header>

        <div className="bg-stone-900/90 backdrop-blur-md rounded-[2.5rem] border border-stone-800 shadow-[0_20px_80px_rgba(0,0,0,0.6)] overflow-hidden">

          {/* ÉTAPE 1 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 1 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

              <div className="col-span-1 md:col-span-2 flex items-center gap-8 bg-stone-950/50 p-6 rounded-2xl border border-stone-800 shadow-inner">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-stone-900 border-2 border-stone-800 flex items-center justify-center shrink-0 shadow-lg">
                  {avatarPreview ? <img src={avatarPreview} className="w-full h-full object-cover grayscale-[0.2]" alt="Preview" /> : <span className="text-4xl opacity-50">👤</span>}
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-3 font-serif">Portrait du Héros</label>
                  <input data-testid="input-page-10" type="file" accept="image/*" onChange={handleAvatarChange} className="text-xs text-stone-500 file:mr-4 file:py-2 file:px-6 file:rounded-full file:border-0 file:text-[10px] file:font-black file:uppercase file:tracking-widest file:bg-red-950/40 file:text-red-700 hover:file:bg-red-900/30 file:transition-all cursor-pointer transition-colors" />
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-2 font-serif ml-1">Nom du Personnage</label>
                  <input data-testid="input-page-11" type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Ex: Gimli, Legolas..." className="w-full bg-stone-950 border border-stone-800 rounded-2xl px-5 py-3.5 text-amber-50 text-lg focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all placeholder:text-stone-800" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-2 font-serif ml-1">Race</label>
                  <select data-testid="select-page-12" value={race} onChange={e => setRace(e.target.value)} className="w-full bg-stone-950 border border-stone-800 rounded-2xl px-5 py-3.5 text-amber-50 text-lg focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all cursor-pointer">
                    {RACES.map(r => <option key={r} value={r} className="bg-stone-900">{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-2 font-serif ml-1">Classe</label>
                  <select data-testid="select-page-13" value={charClass} onChange={e => setCharClass(e.target.value)} className="w-full bg-stone-950 border border-stone-800 rounded-2xl px-5 py-3.5 text-amber-50 text-lg focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all cursor-pointer">
                    {CLASSES.map(c => <option key={c} value={c} className="bg-stone-900">{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-2 font-serif ml-1">Historique</label>
                  <select data-testid="select-page-14" value={background} onChange={e => setBackground(e.target.value)} className="w-full bg-stone-950 border border-stone-800 rounded-2xl px-5 py-3.5 text-amber-50 text-lg focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all cursor-pointer">
                    {BACKGROUNDS.map(b => <option key={b} value={b} className="bg-stone-900">{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-2 font-serif ml-1">Alignement</label>
                  <select data-testid="select-page-15" value={alignment} onChange={e => setAlignment(e.target.value)} className="w-full bg-stone-950 border border-stone-800 rounded-2xl px-5 py-3.5 text-amber-50 text-lg focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all cursor-pointer">
                    {ALIGNMENTS.map(a => <option key={a} value={a} className="bg-stone-900">{a}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="mt-12 flex justify-end">
              <button data-testid="btn-page-1" disabled={!name} onClick={() => setStep(2)} className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 px-10 py-4 rounded-xl font-black shadow-2xl transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed uppercase tracking-[0.2em] text-xs">Vers les Attributs ➔</button>
            </div>
          </div>

          {/* ÉTAPE 2 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 2 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="flex items-center gap-6 mb-10">
              <button data-testid="btn-page-2" onClick={() => setStep(1)} className="text-stone-500 hover:text-stone-300 font-black uppercase tracking-widest text-[10px] font-serif transition-colors">← Retour</button>
              <h2 className="text-3xl font-black text-amber-100 font-serif">Attributs Héroïques</h2>
            </div>
            <div className="bg-stone-950/60 border border-stone-800 rounded-3xl p-6 md:p-10 mb-8 text-center shadow-inner backdrop-blur-sm">
              <p className="text-stone-500 text-sm italic font-serif mb-8 max-w-2xl mx-auto">Lancez les dés divins (4d6 en retirant le plus faible) et répartissez vos scores pour définir votre puissance.</p>
              {rolledScores.length === 0 ? (
                <button data-testid="btn-page-3" onClick={handleRollStats} className="bg-amber-700 border border-amber-900 hover:bg-amber-600 text-amber-50 px-10 py-5 rounded-2xl font-black text-xl shadow-[0_0_40px_rgba(217,119,6,0.2)] transition-all hover:scale-105 active:scale-95 uppercase tracking-widest font-serif">🎲 Lancer les Dés</button>
              ) : (
                <div className="animate-in zoom-in-95 duration-300">
                  <div className="flex flex-wrap justify-center gap-3 mb-8">
                    {rolledScores.map((score, idx) => {
                      const isAssigned = Object.values(assignments).includes(idx);
                      return (
                        <div key={idx} className={`w-16 h-16 md:w-20 md:h-20 flex items-center justify-center rounded-2xl text-2xl md:text-4xl font-black font-serif transition-all duration-500 ${isAssigned ? 'bg-stone-900 text-stone-700 border border-stone-800 scale-90' : 'bg-gradient-to-br from-red-700 to-amber-600 text-amber-50 shadow-[0_10px_30px_rgba(0,0,0,0.4)] border-2 border-amber-400/30 ring-2 ring-amber-900/20'}`}>{score}</div>
                      );
                    })}
                    <button data-testid="btn-page-4" onClick={handleRollStats} className="ml-6 text-[10px] font-black text-stone-600 hover:text-red-700 uppercase tracking-widest transition-colors font-serif self-end mb-4">Révoquer le Sort</button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-6 text-left">
                    {STATS.map(stat => (
                      <div key={stat.key} className="bg-stone-950/40 p-5 rounded-2xl border border-stone-800 flex flex-col gap-3 shadow-inner">
                        <label className="text-[10px] font-black text-stone-500 uppercase tracking-widest font-serif ml-1">{stat.label}</label>
                        <select data-testid="select-page-16" value={assignments[stat.key] !== null ? assignments[stat.key]! : ""} onChange={(e) => handleAssign(stat.key, parseInt(e.target.value))} className="bg-stone-950 border border-stone-800 rounded-xl p-3 text-amber-50 focus:border-red-900 transition-all outline-none font-black text-lg">
                          <option value="" disabled className="bg-stone-900">-- Nulle --</option>
                          {rolledScores.map((score, idx) => {
                            const usedBy = Object.entries(assignments).find(([k, v]) => v === idx && k !== stat.key);
                            if (usedBy) return null;
                            return <option key={idx} value={idx} className="bg-stone-900">Score: {score}</option>
                          })}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-12 flex justify-end">
              <button data-testid="btn-page-5" disabled={!allAssigned} onClick={handleGoToStep3} className={`px-10 py-4 rounded-xl font-black shadow-2xl transition-all uppercase tracking-[0.2em] text-xs active:scale-95 ${allAssigned ? 'bg-red-900 border border-red-950 text-amber-50 hover:bg-red-800' : 'bg-stone-800 text-stone-600 border border-stone-900 cursor-not-allowed opacity-30'}`}>Suivant ➔</button>
            </div>
          </div>

          {/* ÉTAPE 3 */}
          <div className={`p-8 md:p-12 transition-all duration-500 ${step === 3 ? 'block opacity-100' : 'hidden opacity-0'}`}>
            <div className="flex items-center gap-6 mb-10">
              <button data-testid="btn-page-6" onClick={() => setStep(2)} className="text-stone-500 hover:text-stone-300 font-black uppercase tracking-widest text-[10px] font-serif transition-colors">← Retour</button>
              <h2 className="text-3xl font-black text-amber-100 font-serif">Compétences de Légende</h2>
            </div>

            <div className="bg-stone-950/60 border border-stone-800 rounded-3xl p-6 md:p-10 mb-8 shadow-inner backdrop-blur-sm">
              <div className="mb-10 border-b border-stone-900 pb-8">
                <h3 className="text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-5 font-serif">Maîtrises d&apos;Origine ({background})</h3>
                <div className="flex flex-wrap gap-4">
                  {bgSkills.map((skill, idx) => (
                    <div key={idx} className="bg-stone-900 border border-amber-900/40 px-5 py-3 rounded-2xl text-amber-100 font-black text-sm flex items-center gap-3 shadow-md font-serif">
                      <span className="text-red-700">✦</span> {skill}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] mb-4 font-serif">Aptitudes de Classe ({charClass})</h3>
                <p className="text-stone-500 text-sm italic font-serif mb-6">Choisissez <span className="text-amber-500 font-black not-italic">{classChoiceData.choose}</span> talents parmi les parchemins de votre ordre :</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {availableClassOptions.map(skill => {
                    const isSelected = selectedSkills.includes(skill);
                    const isMaxReached = selectedSkills.length >= classChoiceData.choose && !isSelected;
                    return (
                      <button data-testid="btn-page-7"
                        key={skill}
                        onClick={() => toggleSkill(skill)}
                        disabled={isMaxReached}
                        className={`text-left px-5 py-4 rounded-2xl border-2 transition-all font-serif font-black uppercase tracking-tight text-xs active:scale-95 ${isSelected ? 'bg-red-900/40 border-red-900 text-amber-50 shadow-[0_0_20px_rgba(153,27,27,0.2)]' : isMaxReached ? 'bg-stone-950 border-stone-900 text-stone-700 opacity-30 cursor-not-allowed' : 'bg-stone-950 border-stone-800 text-stone-500 hover:border-stone-700'}`}
                      >
                        {skill}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="text-center mt-10">
              {errorMsg && <p className="text-red-500 font-black mb-6 bg-red-900/10 p-4 border border-red-900/30 rounded-2xl font-serif italic">{errorMsg}</p>}
              <button data-testid="btn-page-8"
                onClick={handleSave}
                disabled={isSaving || selectedSkills.length < classChoiceData.choose}
                className={`w-full md:w-auto px-16 py-5 text-xl font-black rounded-2xl transition-all shadow-2xl active:scale-95 uppercase tracking-[0.4em] font-serif ${(selectedSkills.length === classChoiceData.choose) ? 'bg-red-900 border border-red-950 text-amber-50 hover:bg-red-800 hover:scale-105' : 'bg-stone-800 border border-stone-900 text-stone-700 cursor-not-allowed opacity-30 shadow-none'}`}
              >
                {isSaving ? "Rituel en cours..." : "Entrer dans la Légende"}
              </button>
              <div className="mt-10">
                <button data-testid="btn-page-9" onClick={() => router.push('/dashboard')} className="text-stone-600 hover:text-stone-400 text-[10px] uppercase font-black tracking-widest font-serif transition-colors">← Abandonner la Création</button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}