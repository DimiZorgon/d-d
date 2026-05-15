/**
 * @file characterStore.ts
 * État global Zustand gérant l'intégralité d'un personnage de joueur (PV, inventaire, sorts).
 */
import { create } from 'zustand';
import { calculateModifier, calculateMaxSpellSlots, calculateProficiencyBonus } from './dndMath';
import { supabase } from './supabaseClient'; 
import { calculateCharacterResources } from '../app/components/play/resourceCalculator';
import { ActiveCondition } from './conditionEngine';
import { InventoryItem, Spell, Currency, ClassResource } from '../type/types';

/**
 * Interface représentant l'état global du personnage dans le store Zustand.
 */
interface CharacterState {
  id?: string; campaign_id?: string;
  name: string; level: number; race: string; class: string; xp: number; currency: Currency; avatarUrl?: string;
  hp: { current: number; max: number; }; hitDice: { current: number; max: number; type: number; }; 
  stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number; };
  spellSlots: Record<number, { current: number; max: number }>;
  diceLogs: string[]; inventory: InventoryItem[]; spells: Spell[];
  deathSaves: { successes: number; failures: number; }; 
  resources: ClassResource[];
  conditions: ActiveCondition[];
  details: { background?: string; alignment?: string; speed?: number; languages?: string[]; proficiencies?: string[]; savingThrows?: string[]; [key: string]: any; };

  /** Calcule les statistiques de sorts (DD et bonus d'attaque). */
  getSpellStats: () => { dc: number; attack: number; attr: string };
  /** Charge les données d'un personnage depuis Supabase. */
  loadCharacter: (data: Partial<CharacterState>) => void;
  /** Utilise une ressource de classe. */
  useResource: (id: string, amount?: number) => Promise<void>;
  /** Effectue un jet de sauvegarde contre la mort. */
  rollDeathSave: (preRolledD20?: number) => Promise<number>;
  /** Change le nom du personnage. */
  setName: (name: string) => void; 
  /** Change le niveau et recalcule les slots de sorts. */
  setLevel: (level: number) => Promise<void>; 
  /** Change la classe et recalcule les slots. */
  setClass: (c: string) => Promise<void>;
  /** Met à jour l'expérience. */
  setXP: (xp: number) => void; 
  /** Met à jour une monnaie spécifique. */
  updateCurrency: (coinType: keyof Currency, amount: number) => void;
  /** Inflige des dégâts. */
  takeDamage: (amount: number) => void; 
  /** Soigne des PV. */
  heal: (amount: number) => void;
  /** Met à jour une caractéristique. */
  setStat: (stat: keyof CharacterState['stats'], value: number) => void; 
  /** Ajoute une entrée dans le journal des dés. */
  addDiceLog: (log: string) => Promise<void>; 
  /** Simule un repos court. */
  shortRest: (healedAmount: number) => Promise<void>; 
  /** Simule un repos long (PV et slots restaurés). */
  longRest: () => Promise<void>;
  /** Lance un sort et consomme un slot. */
  castSpell: (spell: Spell, slotLevel?: number) => Promise<void>;
  /** Ajoute un objet à l'inventaire. */
  addItem: (item: InventoryItem) => Promise<void>; 
  /** Retire un objet de l'inventaire. */
  removeItem: (id: string) => Promise<void>; 
  /** Équipe ou déséquipe un objet. */
  toggleEquip: (id: string) => Promise<void>;
  /** Apprend un nouveau sort. */
  addSpell: (spell: Spell) => Promise<void>; 
  /** Oublie un sort. */
  removeSpell: (id: string) => Promise<void>;
  /** Recalcule les slots de sorts maximum. */
  recalculateSpellSlots: () => Promise<void>;
  /** Gère le passage de niveau. */
  applyLevelUp: (newLevel: number, hpIncrease: number) => Promise<void>;
  /** Consomme manuellement un slot de sort. */
  consumeSpellSlot: (spellLevel: number) => Promise<boolean>;
  /** Met à jour les informations de profil. */
  updateProfile: (updates: { name?: string; background?: string; avatarUrl?: string }) => Promise<void>;
  /** Met à jour l'état partiel. */
  setState: (updates: Partial<CharacterState>) => void;
  /** Active la Forme Sauvage du druide. */
  wildShape: (beast: any, beastTokenUrl: string | null) => Promise<void>;
  /** Retourne à la forme normale. */
  revertWildShape: () => Promise<void>;
  [key: string]: any; 
}

export const useCharacterStore = create<CharacterState>((set, get) => ({
  name: "Héros", level: 1, race: "Humain", class: "Guerrier", xp: 0, avatarUrl: "",
  currency: { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
  hp: { current: 10, max: 10 }, hitDice: { current: 1, max: 1, type: 10 },
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  spellSlots: {}, diceLogs: [], inventory: [], spells: [],
  deathSaves: { successes: 0, failures: 0 },
  resources: [], conditions: [],
  details: { speed: 30, languages: [], proficiencies: [], savingThrows: [] },

  getSpellStats: () => {
    const s = get();
    const prof = calculateProficiencyBonus(s.level);
    const c = s.class.toLowerCase();
    let attr = 'int'; 
    if (['clerc', 'druide', 'rôdeur', 'moine'].includes(c)) attr = 'wis';
    if (['paladin', 'barde', 'sorcier', 'occultiste', 'warlock'].includes(c)) attr = 'cha';
    const mod = calculateModifier((s.stats as any)[attr] || 10);
    return { dc: 8 + prof + mod, attack: prof + mod, attr: attr.toUpperCase() };
  },

  loadCharacter: (data: any) => set((state) => {
    const ds = data.death_saves !== undefined ? data.death_saves : data.deathSaves !== undefined ? data.deathSaves : state.deathSaves;
    const cond = data.details?.conditions !== undefined ? data.details.conditions : data.conditions !== undefined ? data.conditions : state.conditions;
    let newHp = data.hp !== undefined ? data.hp : state.hp;
    if (typeof newHp === 'number') {
      newHp = { max: newHp, current: newHp };
    }
    const newHitDice = data.hit_dice !== undefined ? data.hit_dice : data.hitDice !== undefined ? data.hitDice : state.hitDice;
    const newLevel = data.level !== undefined ? data.level : state.level;
    const newClass = data.class !== undefined ? data.class : state.class;
    const newStats = data.stats || state.stats;

    const calculatedResources = calculateCharacterResources(newClass, newLevel, newStats);
    const savedResources = data.resources || state.resources || [];
    const normalizeId = (id: string) => id.replace(/-/g, '_').toLowerCase();

    const mergedFromCalc = calculatedResources.map(calcRes => {
      const saved = savedResources.find((r: any) => normalizeId(r.id) === calcRes.id);
      return saved ? { ...calcRes, current: saved.current } : calcRes;
    });
    // Inclure les ressources sauvegardées non couvertes par la classe actuelle (ex: perso multi-classe)
    const extraSaved = savedResources
      .filter((r: any) => !calculatedResources.some(c => c.id === normalizeId(r.id)))
      .map((r: any) => ({ ...r, id: normalizeId(r.id) })); // Normaliser les tirets → underscores
    const mergedResources = [...mergedFromCalc, ...extraSaved];
    const newDetails = {
      speed: 30, languages: [], proficiencies: [], savingThrows: [],
      ...state.details,           
      ...(data.details || {}),   
    };

    const newState = { 
      ...state, ...data,
      avatarUrl: data.avatar_url || data.avatarUrl || state.avatarUrl,
      deathSaves: ds, conditions: cond, hp: newHp, hitDice: newHitDice,
      resources: mergedResources,
      details: newDetails,    
    };
    
    const maxSlots = calculateMaxSpellSlots(newState.class || "Wizard", newState.level || 1);
    const updatedSlots: any = {};
    Object.entries(maxSlots).forEach(([lvl, max]) => {
      const existingData = data.spell_slots || data.spellSlots;
      const existing = existingData ? existingData[Number(lvl)] : state.spellSlots[Number(lvl)];
      updatedSlots[Number(lvl)] = { max, current: existing ? existing.current : max };
    });
    
    newState.spellSlots = updatedSlots;
    return newState;
  }),

  useResource: async (id, amount = 1) => {
    const state = get();
    const res = state.resources.find(r => r.id === id);
    if (!res || res.current < amount) return;
    const newResources = state.resources.map(r => r.id === id ? { ...r, current: r.current - amount } : r);
    set({ resources: newResources });
    if (state.id) await supabase.from('characters').update({ resources: newResources }).eq('id', state.id);
  },

  rollDeathSave: async (preRolledD20?: number) => {
    const state = get();
    if (state.hp.current > 0) return 0;
    if (state.deathSaves.successes >= 3 || state.deathSaves.failures >= 3) return 0;

    const roll = preRolledD20 !== undefined ? preRolledD20 : Math.floor(Math.random() * 20) + 1;
    let { successes, failures } = state.deathSaves;
    let logMsg = `🩸 Jet contre la Mort : ${roll}. `;
    
    if (roll === 20) {
      logMsg += "Succès critique ! Vous reprenez connaissance avec 1 PV !";
      const newHp = { ...state.hp, current: 1 };
      const newDs = { successes: 0, failures: 0 };
      set({ hp: newHp, deathSaves: newDs });
      if (state.id) await supabase.from('characters').update({ hp: newHp, death_saves: newDs }).eq('id', state.id);
      get().addDiceLog(logMsg);
      return roll;
    }
    
    if (roll === 1) { failures += 2; logMsg += "Échec critique ! (2 échecs)"; }
    else if (roll >= 10) { successes += 1; logMsg += "Succès !"; }
    else { failures += 1; logMsg += "Échec !"; }

    const newSucc = Math.min(3, successes);
    const newFail = Math.min(3, failures);

    if (newSucc === 3) {
      logMsg += " Vous vous accrochez à la vie et êtes désormais stabilisé (0 PV).";
      const newDs = { successes: 0, failures: 0 };
      set({ deathSaves: newDs });
      if (state.id) await supabase.from('characters').update({ death_saves: newDs }).eq('id', state.id);
      get().addDiceLog(logMsg);
      return roll;
    }

    if (newFail === 3) logMsg += " Vous avez succombé à vos blessures...";
    const newDs = { successes: newSucc, failures: newFail };
    set({ deathSaves: newDs });
    if (state.id) await supabase.from('characters').update({ death_saves: newDs }).eq('id', state.id);
    get().addDiceLog(logMsg);
    return roll;
  },

  updateProfile: async (updates) => {
    const state = get();
    if (!state.id) return;
    const dbUpdates: any = {}; const stateUpdates: any = {};
    if (updates.name !== undefined) { dbUpdates.name = updates.name; stateUpdates.name = updates.name; }
    if (updates.background !== undefined) { const newDetails = { ...state.details, background: updates.background }; dbUpdates.details = newDetails; stateUpdates.details = newDetails; }
    if (updates.avatarUrl !== undefined) { dbUpdates.avatar_url = updates.avatarUrl; stateUpdates.avatarUrl = updates.avatarUrl; }
    set(stateUpdates);
    await supabase.from('characters').update(dbUpdates).eq('id', state.id);
  },

  setName: (name) => set({ name }),
  setLevel: async (level) => { 
    set({ level }); 
    await get().recalculateSpellSlots(); 
    const state = get();
    if (state.id) await supabase.from('characters').update({ level }).eq('id', state.id);
  },
  setClass: async (c) => { 
    set({ class: c }); 
    await get().recalculateSpellSlots(); 
    const state = get();
    if (state.id) await supabase.from('characters').update({ class: c }).eq('id', state.id);
  },
  setXP: (xp) => set({ xp }),
  updateCurrency: (coinType, amount) => set((state) => ({ currency: { ...state.currency, [coinType]: Math.max(0, amount) } })),
  takeDamage: (amount) => set((state) => ({ hp: { ...state.hp, current: Math.max(0, state.hp.current - amount) } })),
  heal: (amount) => set((state) => ({ hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + amount) }, deathSaves: { successes: 0, failures: 0 } })),
  setStat: (stat, value) => set((state) => ({ stats: { ...state.stats, [stat]: value } })),
  
  
  addDiceLog: async (log) => {
    const state = get();
    if (state.campaign_id) await supabase.from('campaign_logs').insert({ campaign_id: state.campaign_id, message: `[${state.name}] ${log}` });
    else set((s) => ({ diceLogs: [log, ...s.diceLogs].slice(0, 15) }));
  },
  
  shortRest: async (healedAmount) => {
    const state = get();
    if (!state.hitDice || state.hitDice.current <= 0) return;
    const newHp = { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healedAmount) };
    const newHitDice = { ...state.hitDice, current: state.hitDice.current - 1 };
    let newSlots = state.spellSlots;
    if (state.class.toLowerCase() === 'warlock' || state.class.toLowerCase() === 'occultiste') {
      newSlots = { ...state.spellSlots };
      Object.keys(newSlots).forEach((lvl) => newSlots[Number(lvl)].current = newSlots[Number(lvl)].max);
    }
    const newResources = state.resources.map(r => r.recharge === 'short' ? { ...r, current: r.max } : r);
    set({ hp: newHp, hitDice: newHitDice, spellSlots: newSlots, deathSaves: { successes: 0, failures: 0 }, resources: newResources });
    if (state.id) await supabase.from('characters').update({ hp: newHp, hit_dice: newHitDice, spell_slots: newSlots, death_saves: { successes: 0, failures: 0 }, resources: newResources }).eq('id', state.id);
    if (state.campaign_id && healedAmount > 0) {
      await supabase.from('campaign_logs').insert({ campaign_id: state.campaign_id, message: `🛌 **${state.name}** prend un repos court : +**${healedAmount} PV** soignés (${state.hp.current} → ${newHp.current}/${newHp.max}).` });
    }
  },
  
  longRest: async () => {
    const state = get();
    const restoredSlots = { ...state.spellSlots };
    Object.keys(restoredSlots).forEach((lvl) => restoredSlots[Number(lvl)].current = restoredSlots[Number(lvl)].max);
    
    const newHp = state.hp ? { ...state.hp, current: state.hp.max } : { current: 10, max: 10 };
    
    // ⚠️ CORRECTION D&D 5e : On ne récupère que la moitié de ses dés de vie au repos long (minimum 1)
    let newHitDice = state.hitDice;
    if (state.hitDice) {
      const regained = Math.max(1, Math.floor(state.hitDice.max / 2));
      newHitDice = { ...state.hitDice, current: Math.min(state.hitDice.max, state.hitDice.current + regained) };
    } else {
      newHitDice = { current: 1, max: 1, type: 8 };
    }

    const newResources = state.resources.map(r => ({ ...r, current: r.max }));
    set({ hp: newHp, hitDice: newHitDice, spellSlots: restoredSlots, deathSaves: { successes: 0, failures: 0 }, resources: newResources });
    if (state.id) await supabase.from('characters').update({ hp: newHp, hit_dice: newHitDice, spell_slots: restoredSlots, death_saves: { successes: 0, failures: 0 }, resources: newResources }).eq('id', state.id);
    if (state.campaign_id) {
      await supabase.from('campaign_logs').insert({ campaign_id: state.campaign_id, message: `🌙 **${state.name}** prend un repos long : PV restaurés, emplacements de sorts et capacités rechargés, dés de vie partiellement récupérés.` });
    }
  },

  castSpell: async (spell, slotLevel) => {
    const state = get();
    if (spell.level === 0) { get().addDiceLog(`✨ Lance : ${spell.name} (Tour de magie)`); return; }
    const targetSlotLevel = slotLevel || spell.level;
    const slot = state.spellSlots[targetSlotLevel];
    if (!slot || slot.current <= 0) { get().addDiceLog(`❌ Échec : Plus d'emplacement de niveau ${targetSlotLevel} pour ${spell.name}.`); return; }
    const newSlots = { ...state.spellSlots, [targetSlotLevel]: { ...slot, current: slot.current - 1 } };
    set({ spellSlots: newSlots });
    const upcastText = targetSlotLevel > spell.level ? ` (Upcast Niv ${targetSlotLevel})` : '';
    get().addDiceLog(`🔥 Lance : ${spell.name} - Niveau ${spell.level}${upcastText}.`);
    if (state.id) await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', state.id);
  },

  addItem: async (item) => {
    const state = get();
    if (state.inventory.find(i => i.id === item.id)) return;
    const newInventory = [...state.inventory, item];
    set({ inventory: newInventory });
    if (state.id) await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
  },

  removeItem: async (id) => {
    const state = get();
    const newInventory = state.inventory.filter((item) => item.id !== id);
    set({ inventory: newInventory });
    if (state.id) await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
  },

  toggleEquip: async (id) => {
    const state = get();
    const newInventory = state.inventory.map((item) => item.id === id ? { ...item, isEquipped: !item.isEquipped } : item);
    set({ inventory: newInventory });
    if (state.id) await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
  },

  addSpell: async (spell) => {
    const state = get();
    if (state.spells.find(s => s.id === spell.id)) return;
    const newSpells = [...state.spells, spell];
    set({ spells: newSpells });
    if (state.id) await supabase.from('characters').update({ spells: newSpells }).eq('id', state.id);
  },

  removeSpell: async (id) => {
    const state = get();
    const newSpells = state.spells.filter((spell) => spell.id !== id);
    set({ spells: newSpells });
    if (state.id) await supabase.from('characters').update({ spells: newSpells }).eq('id', state.id);
  },
  
  recalculateSpellSlots: async () => {
    const state = get();
    const maxSlots = calculateMaxSpellSlots(state.class, state.level);
    const newSlots: Record<number, {current: number, max: number}> = {};
    Object.entries(maxSlots).forEach(([lvl, max]) => {
      const existing = state.spellSlots[Number(lvl)];
      newSlots[Number(lvl)] = { max, current: existing ? Math.min(existing.current, max) : max };
    });
    set({ spellSlots: newSlots });
    if (state.id) await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', state.id);
  },

  applyLevelUp: async (newLevel, hpIncrease) => {
    const state = get();
    
    // ⚠️ CORRECTION : Prise en compte du multiplicateur de saut de niveaux
    const levelsGained = Math.max(1, newLevel - state.level);
    const newMaxHp = state.hp.max + hpIncrease;
    
    // ⚠️ CORRECTION : On reconstruit de A à Z le tableau pour éviter de garder des vieux slots orphelins
    const newMaxSlots = calculateMaxSpellSlots(state.class, newLevel);
    const newSpellSlots: Record<number, {current: number, max: number}> = {};
    
    Object.entries(newMaxSlots).forEach(([lvlStr, maxVal]) => {
      const lvl = Number(lvlStr);
      const existing = state.spellSlots[lvl];
      if (existing) {
        const diff = maxVal - existing.max;
        newSpellSlots[lvl] = {
          max: maxVal,
          current: Math.min(maxVal, existing.current + Math.max(0, diff)) 
        };
      } else {
        newSpellSlots[lvl] = { current: maxVal, max: maxVal };
      }
    });

    const newHp = { ...state.hp, max: newMaxHp, current: state.hp.current + hpIncrease }; 
    const newHitDice = { type: state.hitDice?.type || 8, max: newLevel, current: (state.hitDice?.current || 0) + levelsGained }; 

    set({ level: newLevel, hp: newHp, hitDice: newHitDice, spellSlots: newSpellSlots });

    if (state.id) {
      await supabase.from('characters').update({
        level: newLevel,
        hp: newHp,
        hit_dice: newHitDice,
        spell_slots: newSpellSlots
      }).eq('id', state.id);
    }
  },

  consumeSpellSlot: async (spellLevel) => {
    if (spellLevel === 0) return true; 
    const state = get();
    const currentSlots = state.spellSlots[spellLevel]?.current || 0;
    if (currentSlots > 0) {
      const newSlots = { ...state.spellSlots, [spellLevel]: { ...state.spellSlots[spellLevel], current: currentSlots - 1 } };
      set({ spellSlots: newSlots });
      if (state.id) await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', state.id);
      return true;
    }
    return false;
  },
  wildShape: async (beast, beastTokenUrl) => {
  const state = get();
  const backup = {
    hp: state.hp,
    stats: state.stats,
    speed: state.details?.speed ?? 30,
    avatarUrl: state.avatarUrl,
  };

  const beastStats = {
    str: beast.data?.strength ?? 10,
    dex: beast.data?.dexterity ?? 10,
    con: beast.data?.constitution ?? 10,
    int: state.stats.int,
    wis: state.stats.wis,
    cha: state.stats.cha,
  };
  const beastMaxHp = beast.data?.hit_points ?? 10;
  const beastHp    = { current: beastMaxHp, max: beastMaxHp };
  const beastSpeed = beast.data?.speed?.walk ?? 30;
  const tokenUrl   = beastTokenUrl || state.avatarUrl;

  const newDetails = {
    ...state.details,
    wildshape_backup: backup,
    beast_name: beast.name,
    beast_data: beast.data,
    beast_token_url: beastTokenUrl,
    speed: beastSpeed,
    conditions: [
      ...(state.details?.conditions || []).filter((c: any) => c.id !== 'wild_shaped'),
      { id: 'wild_shaped', name: `Forme Sauvage (${beast.name})`, startRound: null, durationRounds: null }
    ]
  };

  set({ hp: beastHp, stats: beastStats, details: newDetails, avatarUrl: tokenUrl });

  if (state.id) {
    await supabase.from('characters').update({
      hp: beastHp, stats: beastStats, details: newDetails, avatar_url: tokenUrl,
    }).eq('id', state.id);
  }

  // Met à jour le token sur la map (combat_state + map_state)
  if (state.campaign_id) {
    const { data: camp } = await supabase.from('campaigns')
      .select('combat_state').eq('id', state.campaign_id).single();
    if (camp?.combat_state?.combatants) {
      const updatedCombatants = camp.combat_state.combatants.map((c: any) =>
        c.id !== state.id ? c
          : { ...c, avatar_url: tokenUrl, display_name: `${state.name} 🐻` }
      );
      await supabase.from('campaigns').update({
        combat_state: { ...camp.combat_state, combatants: updatedCombatants }
      }).eq('id', state.campaign_id);
    }
  }
},

revertWildShape: async () => {
  const state = get();
  const backup = state.details?.wildshape_backup;
  if (!backup) return;

  const newDetails = {
    ...state.details,
    wildshape_backup: null,
    beast_name: null,
    beast_data: null,
    beast_token_url: null,
    speed: backup.speed,
    conditions: (state.details?.conditions || []).filter((c: any) => c.id !== 'wild_shaped')
  };

  set({ hp: backup.hp, stats: backup.stats, details: newDetails, avatarUrl: backup.avatarUrl });

  if (state.id) {
    await supabase.from('characters').update({
      hp: backup.hp, stats: backup.stats, details: newDetails, avatar_url: backup.avatarUrl,
    }).eq('id', state.id);
  }

  if (state.campaign_id) {
    const { data: camp } = await supabase.from('campaigns')
      .select('combat_state').eq('id', state.campaign_id).single();
    if (camp?.combat_state?.combatants) {
      const updatedCombatants = camp.combat_state.combatants.map((c: any) =>
        c.id !== state.id ? c
          : { ...c, avatar_url: backup.avatarUrl, display_name: undefined }
      );
      await supabase.from('campaigns').update({
        combat_state: { ...camp.combat_state, combatants: updatedCombatants }
      }).eq('id', state.campaign_id);
    }
  }
},
  setState: (updates) => set(updates),
}));