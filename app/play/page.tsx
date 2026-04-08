"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCharacterStore } from "../../lib/characterStore";
import { calculateModifier, calculateProficiencyBonus, RollCondition, rollD20Condition, rollDice, calculateArmorClass } from "../../lib/dndMath";
import { supabase } from "../../lib/supabaseClient";

// Type pour la navigation par onglets
type Tab = 'fiche' | 'compendium';

export default function Home() {
  const router = useRouter();

  const { 
    id, campaign_id, name, avatarUrl, setAvatarUrl, level, hp, hitDice, stats, diceLogs, inventory,
    spellSlots, exhaustion, useSpellSlot, setExhaustion,
    xp, setXp, inspiration, toggleInspiration, currency, setCurrency, deathSaves, updateDeathSaves,
    takeDamage, heal, setStat, addDiceLog, shortRest, longRest,
    addItem, removeItem, toggleEquip
  } = useCharacterStore();
  
  // États de l'interface
  const [activeTab, setActiveTab] = useState<Tab>('fiche');
  const [rollCondition, setRollCondition] = useState<RollCondition>('normal');
  
  // États du Compendium
  const [searchTerm, setSearchTerm] = useState("");
  const [compendiumResults, setCompendiumResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Auto-Save en base de données avec 1 seconde de debounce
  useEffect(() => {
    if (!id) return;
    const saveToDB = async () => {
      try {
        await supabase.from('characters').update({
          hp, stats, inventory, xp, currency, /* others as JSON/text based on real schema */
        }).eq('id', id);
      } catch (e) {}
    };
    const timer = setTimeout(saveToDB, 1500);
    return () => clearTimeout(timer);
  }, [id, hp, hitDice, stats, inventory, spellSlots, exhaustion, xp, inspiration, currency, deathSaves]);

  // L'Apparition du MD (Projecteur)
  const [projectorEvent, setProjectorEvent] = useState<{message: string; imageUrl: string} | null>(null);

  useEffect(() => {
    if (!campaign_id) return;
    
    const channel = supabase.channel(`campaign-${campaign_id}`)
      .on('broadcast', { event: 'projector' }, (payload) => {
        setProjectorEvent(payload.payload as any);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [campaign_id]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  // --- CALCULS AUTOMATIQUES ---
  const totalWeight = inventory.reduce((sum, item) => sum + (item.weight || 0), 0);
  const proficiencyBonus = calculateProficiencyBonus(level);
  const initiative = calculateModifier(stats.dex);
  const conModifier = calculateModifier(stats.con);
  
  const equippedItems = inventory.filter(item => item.isEquipped);
  const armorClass = calculateArmorClass(stats.dex, equippedItems);

  // --- RECHERCHE DANS LE COMPENDIUM ---
  const searchCompendium = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm) return;
    setIsSearching(true);
    
    // On récupère TOUTES les infos de l'objet (*)
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .ilike('name', `%${searchTerm}%`)
      .limit(20); // On affiche jusqu'à 20 résultats d'un coup

    if (data) setCompendiumResults(data);
    setIsSearching(false);
  };

  const handleAddItemFromCompendium = async (item: any) => {
    try {
      // On récupère les stats précises depuis l'API publique
      const res = await fetch(`https://www.dnd5eapi.co/api/equipment/${item.index}`);
      const details = await res.json();
      
      addItem({ 
        id: item.id, 
        name: item.name, 
        weight: item.weight || 0, 
        isEquipped: false,
        equipmentCategory: details.equipment_category?.index,
        armorCategory: details.armor_category,
        armorClass: details.armor_class
      });
      addDiceLog(`🎒 ${item.name} a été ajouté à votre sac.`);
      // On bascule automatiquement sur la fiche pour voir l'objet
      setActiveTab('fiche');
    } catch (err) {
      console.error("Erreur d'ajout", err);
    }
  };

  // --- FONCTIONS DE DÉS ET REPOS ---
  const handleStatRoll = (statName: string, score: number) => {
    const modifier = calculateModifier(score);
    const { baseRoll, logDetail } = rollD20Condition(rollCondition);
    const total = baseRoll + modifier;
    const sign = modifier >= 0 ? "+" : "";
    let conditionText = rollCondition === 'normal' ? "" : ` (${rollCondition})`;
    addDiceLog(`${statName.toUpperCase()}${conditionText} : ${logDetail} ${sign}${modifier} = ${total}`);
    if (rollCondition !== 'normal') setRollCondition('normal');
  };

  const handleGenericRoll = (sides: number) => {
    addDiceLog(`Jet de d${sides} : ${rollDice(sides)}`);
  };

  const handleShortRest = () => {
    if (hitDice.current <= 0) return addDiceLog("❌ Repos court impossible : Plus de dés de vie !");
    const roll = rollDice(hitDice.type);
    const healed = Math.max(1, roll + conModifier); 
    shortRest(healed);
    addDiceLog(`⛺ Repos Court : 1d${hitDice.type} (${roll}) + CON (${conModifier}) = ${healed} PV récupérés.`);
  };

  return (
    <div className="bg-slate-950 min-h-screen">
      {/* GLOBAL NAVBAR */}
      <div className="bg-slate-900 border-b border-slate-800 p-4 flex justify-between items-center text-sm shadow-md">
        <button onClick={() => router.push("/dashboard")} className="text-amber-500 hover:text-amber-400 font-bold transition-colors">
          ← Retour à l'Auberge
        </button>
        <button onClick={handleLogout} className="text-slate-400 hover:text-red-500 transition-colors">
          Se déconnecter
        </button>
      </div>

      <main className="text-slate-200 p-4 md:p-8 flex flex-col md:flex-row gap-8">
      
      {/* SECTION PRINCIPALE (FICHE OU COMPENDIUM) */}
      <div className="flex-1 max-w-4xl flex flex-col gap-4">
        
        {/* BARRE DE NAVIGATION (ONGLETS) */}
        <nav className="flex gap-2 bg-slate-800 p-2 rounded-xl shadow border border-slate-700">
          <button 
            onClick={() => setActiveTab('fiche')}
            className={`flex-1 py-3 rounded-lg font-bold text-lg transition-colors ${activeTab === 'fiche' ? 'bg-blue-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}
          >
            Fiche de Personnage
          </button>
          <button 
            onClick={() => setActiveTab('compendium')}
            className={`flex-1 py-3 rounded-lg font-bold text-lg transition-colors ${activeTab === 'compendium' ? 'bg-amber-600 text-white' : 'hover:bg-slate-700 text-slate-400'}`}
          >
            Compendium (Objets)
          </button>
        </nav>

        {/* ========================================= */}
        {/* VUE 1 : LA FICHE DE PERSONNAGE */}
        {/* ========================================= */}
        {activeTab === 'fiche' && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit relative">
            
            <header className="border-b border-slate-600 pb-4 mb-6 flex flex-wrap justify-between items-start gap-4">
              <div className="flex items-center gap-4">
                <div 
                  className="w-20 h-20 rounded-full border-2 border-slate-600 bg-slate-900 shrink-0 overflow-hidden cursor-pointer group relative"
                  onClick={() => {
                    const url = window.prompt("Entrez l'URL de votre nouvel avatar :", avatarUrl);
                    if (url !== null) setAvatarUrl(url);
                  }}
                  title="Changer l'avatar"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover group-hover:opacity-50 transition-opacity" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 font-bold text-xs p-1 text-center group-hover:text-amber-500 transition-colors"><span>Ajouter Avatar</span></div>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-white drop-shadow-md font-bold text-xl">✎</span>
                  </div>
                </div>

                <div>
                  <h1 className="text-3xl font-bold text-red-500 flex items-center gap-3">
                    {name}
                  <button 
                    onClick={toggleInspiration}
                    title="Inspiration"
                    className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm transition-all ${inspiration ? 'bg-yellow-400 border-yellow-200 shadow-[0_0_15px_rgba(250,204,21,0.8)] text-black' : 'bg-slate-700 border-slate-600 text-slate-500'}`}
                  >
                    ✦
                  </button>
                </h1>
                <p className="text-slate-400 flex items-center gap-2">
                  <span>Niveau {level}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-sm">XP:
                    <input 
                      type="number" 
                      value={xp} 
                      onChange={(e) => setXp(parseInt(e.target.value) || 0)}
                      className="w-20 bg-slate-900 border border-slate-700 rounded px-1 ml-1 text-sky-400 focus:outline-none focus:border-sky-400"
                    />
                  </span>
                </p>
              </div>
              </div>
              <div className="flex gap-4 text-center">
                <div className="bg-slate-700 p-2 rounded border border-slate-600 shadow-inner">
                  <p className="text-xs text-slate-400 uppercase font-bold">CA</p>
                  <p className="text-xl font-bold text-sky-400">{armorClass}</p>
                </div>
                <div className="bg-slate-700 p-2 rounded border border-slate-600 shadow-inner">
                  <p className="text-xs text-slate-400 uppercase font-bold">Maîtrise</p>
                  <p className="text-xl font-bold text-blue-400">+{proficiencyBonus}</p>
                </div>
                <div className="bg-slate-700 p-2 rounded border border-slate-600 shadow-inner">
                  <p className="text-xs text-slate-400 uppercase font-bold">Initiative</p>
                  <p className="text-xl font-bold text-amber-400">{initiative >= 0 ? `+${initiative}` : initiative}</p>
                </div>
              </div>
            </header>

            <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-700 p-4 rounded-lg flex flex-col justify-between">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-xl font-bold">Points de Vie</h2>
                  <p className={`text-3xl font-mono ${hp.current === 0 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>{hp.current} <span className="text-lg text-slate-400">/ {hp.max}</span></p>
                </div>
                <div className="flex gap-2 w-full">
                  <button onClick={() => takeDamage(1)} className="flex-1 py-2 bg-red-600 hover:bg-red-700 rounded font-bold transition-transform active:scale-95">-1 PV</button>
                  <button onClick={() => heal(1)} className="flex-1 py-2 bg-green-600 hover:bg-green-700 rounded font-bold transition-transform active:scale-95">+1 PV</button>
                </div>
                
                {/* JETS CONTRE LA MORT (S'affiche si HP = 0) */}
                {hp.current === 0 && (
                  <div className="mt-4 p-3 bg-red-950/50 border border-red-800 rounded-lg">
                    <h3 className="text-sm text-red-400 font-bold uppercase mb-2 text-center tracking-widest">Sauvegarde contre la mort</h3>
                    <div className="flex justify-between text-xs font-bold px-2">
                      <div className="flex flex-col items-center gap-1 text-green-400">
                        <span>SUCCÈS</span>
                        <div className="flex gap-1">
                          {[1,2,3].map(i => (
                            <div onClick={() => updateDeathSaves('successes', deathSaves.successes === i ? i-1 : i)} key={`suc-${i}`} className={`w-4 h-4 rounded-full border cursor-pointer transition-colors ${i <= deathSaves.successes ? 'bg-green-500 border-green-500' : 'bg-transparent border-slate-500'}`} />
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col items-center gap-1 text-red-500">
                        <span>ÉCHECS</span>
                        <div className="flex gap-1">
                          {[1,2,3].map(i => (
                            <div onClick={() => updateDeathSaves('failures', deathSaves.failures === i ? i-1 : i)} key={`fail-${i}`} className={`w-4 h-4 rounded-full border cursor-pointer transition-colors ${i <= deathSaves.failures ? 'bg-red-500 border-red-500' : 'bg-transparent border-slate-500'}`} />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-700 p-4 rounded-lg flex flex-col justify-between border border-amber-700/30">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-xl font-bold text-amber-500">Repos</h2>
                  <div className="text-right">
                    <p className="text-sm text-slate-400">Dés de vie (d{hitDice.type})</p>
                    <p className="text-xl font-mono text-amber-400">{hitDice.current} <span className="text-sm text-slate-400">/ {hitDice.max}</span></p>
                  </div>
                </div>
                <div className="flex gap-2 w-full">
                  <button onClick={handleShortRest} className="flex-1 py-2 bg-amber-700 hover:bg-amber-600 rounded font-bold text-sm">Court (1h)</button>
                  <button onClick={() => { longRest(); addDiceLog(`🏕️ Repos Long effectué.`); }} className="flex-1 py-2 bg-indigo-700 hover:bg-indigo-600 rounded font-bold text-sm">Long (8h)</button>
                </div>
              </div>
            </section>

            {/* INVENTAIRE ACTIF */}
            <section className="mb-8 bg-slate-900/50 p-4 rounded-lg border border-slate-700">
              <div className="flex justify-between items-end mb-4 border-b border-slate-600 pb-2">
                <h2 className="text-xl font-bold text-amber-500">Sac à Dos</h2>
                <p className="text-sm text-slate-400">Poids : <span className="text-white font-mono">{totalWeight}</span> lb</p>
              </div>

              <div className="flex flex-col gap-2">
                {inventory.length === 0 ? (
                  <p className="text-slate-500 italic text-sm text-center py-4">Votre sac est vide. Allez dans le Compendium pour trouver de l'équipement !</p>
                ) : (
                  inventory.map((item) => (
                    <div key={item.id} className={`flex justify-between items-center p-3 rounded border ${item.isEquipped ? 'bg-slate-800 border-amber-500/50 shadow-inner' : 'bg-slate-800 border-slate-600'}`}>
                      <div className="flex items-center gap-3">
                        <button onClick={() => toggleEquip(item.id)} className={`w-6 h-6 rounded border flex items-center justify-center transition-colors ${item.isEquipped ? 'bg-amber-500 border-amber-500 text-slate-900' : 'border-slate-500 text-transparent hover:border-amber-500'}`} title="Équiper/Déséquiper">
                          ✓
                        </button>
                        <span className={item.isEquipped ? 'text-amber-400 font-bold' : 'text-slate-300'}>{item.name}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-xs text-slate-400 font-mono">{item.weight} lb</span>
                        <button onClick={() => removeItem(item.id)} className="text-red-500 hover:text-red-400 text-xl font-bold" title="Jeter">×</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              
              {/* PORTE MONNAIE */}
              <div className="mt-4 p-3 bg-slate-950/50 rounded-lg flex justify-around items-center border border-slate-700">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-yellow-600 border border-yellow-400" title="Pièces d'Or (PO)"></div>
                  <input type="number" value={currency.gp} onChange={(e) => setCurrency('gp', parseInt(e.target.value) || 0)} className="w-16 bg-transparent text-white font-mono focus:outline-none border-b border-transparent focus:border-yellow-500" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-slate-400 border border-slate-300" title="Pièces d'Argent (PA)"></div>
                  <input type="number" value={currency.sp} onChange={(e) => setCurrency('sp', parseInt(e.target.value) || 0)} className="w-16 bg-transparent text-white font-mono focus:outline-none border-b border-transparent focus:border-slate-400" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-orange-700 border border-orange-500" title="Pièces de Cuivre (PC)"></div>
                  <input type="number" value={currency.cp} onChange={(e) => setCurrency('cp', parseInt(e.target.value) || 0)} className="w-16 bg-transparent text-white font-mono focus:outline-none border-b border-transparent focus:border-orange-500" />
                </div>
              </div>
            </section>

            <section className="mb-4 flex justify-center gap-2">
              <button onClick={() => setRollCondition('desavantage')} className={`px-4 py-1 rounded font-bold text-sm transition-colors ${rollCondition === 'desavantage' ? 'bg-red-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Désavantage</button>
              <button onClick={() => setRollCondition('normal')} className={`px-4 py-1 rounded font-bold text-sm transition-colors ${rollCondition === 'normal' ? 'bg-slate-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Normal</button>
              <button onClick={() => setRollCondition('avantage')} className={`px-4 py-1 rounded font-bold text-sm transition-colors ${rollCondition === 'avantage' ? 'bg-green-600 text-white' : 'bg-slate-700 text-slate-400'}`}>Avantage</button>
            </section>

            {/* SORTS ET ETATS */}
            <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-700 p-4 rounded-lg flex flex-col border border-purple-700/50">
                <h2 className="text-xl font-bold text-purple-400 mb-4">Emplacements de Sorts</h2>
                <div className="space-y-3">
                  {Object.entries(spellSlots).map(([lvl, slot]) => (
                    <div key={lvl} className="flex justify-between items-center">
                      <span className="font-bold text-slate-300">Niv. {lvl}</span>
                      <div className="flex items-center gap-2">
                        {Array.from({ length: slot.max }).map((_, i) => (
                          <div key={i} className={`w-4 h-4 rounded-full border ${i < slot.current ? 'bg-purple-500 border-purple-400' : 'bg-slate-800 border-slate-600'}`}></div>
                        ))}
                        <button 
                          onClick={() => { useSpellSlot(Number(lvl)); addDiceLog(`✨ Sort Niveau ${lvl} lancé !`); }}
                          disabled={slot.current <= 0}
                          className="ml-2 text-xs bg-purple-700 hover:bg-purple-600 px-2 py-1 rounded font-bold disabled:opacity-50"
                        >
                          Lancer
                        </button>
                      </div>
                    </div>
                  ))}
                  {Object.keys(spellSlots).length === 0 && (
                    <p className="text-slate-400 text-sm italic">Aucun emplacement de sort.</p>
                  )}
                </div>
              </div>

              <div className="bg-slate-700 p-4 rounded-lg flex flex-col border border-red-700/50">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-xl font-bold text-red-400">Épuisement</h2>
                  <p className="text-2xl font-mono text-red-500">{exhaustion} <span className="text-sm text-slate-400">/ 6</span></p>
                </div>
                <div className="flex gap-2 w-full mt-auto">
                  <button onClick={() => setExhaustion(exhaustion - 1)} disabled={exhaustion <= 0} className="flex-1 py-2 bg-slate-600 hover:bg-slate-500 rounded font-bold disabled:opacity-50">-</button>
                  <button onClick={() => setExhaustion(exhaustion + 1)} disabled={exhaustion >= 6} className="flex-1 py-2 bg-red-700 hover:bg-red-600 rounded font-bold disabled:opacity-50">+</button>
                </div>
              </div>
            </section>

            <section>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {Object.entries(stats).map(([statName, score]) => {
                  const modifier = calculateModifier(score);
                  return (
                    <div key={statName} className="bg-slate-700 p-4 rounded-lg text-center border border-slate-600 flex flex-col items-center">
                      <h3 className="uppercase font-bold text-slate-400 mb-2">{statName}</h3>
                      <button onClick={() => handleStatRoll(statName, score)} className="text-4xl font-black mb-4 hover:text-blue-400 hover:scale-110 transition-transform cursor-pointer">
                        {modifier >= 0 ? `+${modifier}` : modifier}
                      </button>
                      <div className="flex justify-center items-center gap-3">
                        <button onClick={() => setStat(statName as keyof typeof stats, score - 1)} className="w-8 h-8 bg-slate-600 hover:bg-slate-500 rounded-full font-bold">-</button>
                        <span className="text-xl font-mono w-6">{score}</span>
                        <button onClick={() => setStat(statName as keyof typeof stats, score + 1)} className="w-8 h-8 bg-slate-600 hover:bg-slate-500 rounded-full font-bold">+</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ========================================= */}
        {/* VUE 2 : LE COMPENDIUM */}
        {/* ========================================= */}
        {activeTab === 'compendium' && (
          <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 h-fit">
            <h2 className="text-2xl font-bold text-amber-500 mb-2">L'Armurerie</h2>
            <p className="text-slate-400 mb-6 text-sm">Cherchez des armes, armures ou objets (en anglais, ex: "Leather Armor", "Longsword").</p>
            
            <form onSubmit={searchCompendium} className="flex gap-2 mb-8">
              <input 
                type="text" 
                placeholder="Ex: Shield, Dagger, Potion..." 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)} 
                className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 text-lg focus:outline-none focus:border-amber-500" 
              />
              <button type="submit" disabled={isSearching} className="bg-amber-600 hover:bg-amber-700 px-6 py-3 rounded-lg text-lg font-bold disabled:opacity-50 transition-colors">
                {isSearching ? 'Recherche...' : 'Chercher'}
              </button>
            </form>

            <div className="flex flex-col gap-4">
              {compendiumResults.length === 0 && !isSearching && searchTerm !== "" && (
                <p className="text-slate-500 text-center py-8">Aucun objet trouvé pour "{searchTerm}".</p>
              )}
              
              {compendiumResults.map((item) => (
                <div key={item.id} className="bg-slate-700 p-4 rounded-lg border border-slate-600 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div className="flex-1">
                    <h3 className="text-xl font-bold text-white mb-1">{item.name}</h3>
                    
                    {/* Affichage intelligent des statistiques de l'objet */}
                    <div className="flex flex-wrap gap-2 text-xs font-mono text-slate-300 mb-2">
                      <span className="bg-slate-900 px-2 py-1 rounded">Poids: {item.weight || 0} lb</span>
                      {item.equipment_category?.name && (
                        <span className="bg-blue-900 px-2 py-1 rounded">{item.equipment_category.name}</span>
                      )}
                      {item.damage && item.damage.damage_dice && (
                        <span className="bg-red-900 px-2 py-1 rounded">Dégâts: {item.damage.damage_dice}</span>
                      )}
                    </div>
                    
                    {/* Description de l'objet (si elle existe) */}
                    {item.description && item.description.length > 0 && (
                      <p className="text-sm text-slate-400 italic line-clamp-2">
                        {item.description[0]}
                      </p>
                    )}
                  </div>
                  
                  <button 
                    onClick={() => handleAddItemFromCompendium(item)} 
                    className="bg-green-600 hover:bg-green-500 px-6 py-2 rounded-lg font-bold w-full md:w-auto transition-colors"
                  >
                    + Ajouter
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* COLONNE DROITE : LE JOURNAL ET LA TROUSSE A DÉS FIXES */}
      <div className="w-full md:w-80 flex flex-col gap-4">
        <section className="bg-slate-800 p-4 rounded-xl shadow-2xl border border-slate-700">
          <h2 className="text-sm font-bold text-slate-400 uppercase mb-3 tracking-wider text-center">Trousse à Dés</h2>
          <div className="flex flex-wrap gap-2 justify-center">
            {[4, 6, 8, 10, 12, 20, 100].map((sides) => (
              <button key={sides} onClick={() => handleGenericRoll(sides)} className="w-10 h-10 bg-purple-700 hover:bg-purple-600 rounded-lg font-black text-sm shadow-lg hover:-translate-y-1 transition-transform flex items-center justify-center border border-purple-500">
                d{sides}
              </button>
            ))}
          </div>
        </section>

        <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 flex-1 flex flex-col h-[500px]">
          <h2 className="text-xl font-bold mb-4 border-b border-slate-600 pb-2">Journal de bord</h2>
          <div className="flex flex-col gap-2 overflow-y-auto pr-2 flex-1">
            {diceLogs.length === 0 ? (
              <p className="text-slate-500 italic text-sm">Aucun événement...</p>
            ) : (
              diceLogs.map((log, index) => (
                <div key={index} className={`p-3 rounded font-mono text-sm ${index === 0 ? 'bg-blue-900/50 border border-blue-700 text-blue-200' : 'bg-slate-700 text-slate-300'}`}>
                  {log}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
      {/* MODAL APPARITION DU MD (TABLE VIRTUELLE) */}
      {projectorEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 animate-in fade-in zoom-in duration-300">
          <div className="max-w-4xl w-full bg-slate-900 border-2 border-red-900 rounded-2xl shadow-[0_0_100px_rgba(220,38,38,0.4)] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-red-950 to-orange-950 p-6 text-center border-b border-red-900">
              <h2 className="text-3xl md:text-5xl font-black text-amber-500 uppercase tracking-widest drop-shadow-[0_2px_2px_rgba(0,0,0,1)]">Révélation du Maître</h2>
              <p className="text-red-200 mt-4 text-xl md:text-2xl font-serif italic">"{projectorEvent.message}"</p>
            </div>
            
            {projectorEvent.imageUrl && (
              <div className="relative w-full max-h-[60vh] bg-black flex items-center justify-center overflow-hidden">
                <img src={projectorEvent.imageUrl} alt="Événement" className="max-w-full max-h-full object-contain" />
              </div>
            )}
            
            <div className="p-6 text-center bg-slate-950">
              <button 
                onClick={() => setProjectorEvent(null)}
                className="px-8 py-3 bg-red-800 hover:bg-red-700 text-white font-bold text-xl rounded-xl transition-transform active:scale-95 shadow-lg"
              >
                Faire face à son destin ! (Fermer)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}