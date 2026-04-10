import { create } from 'zustand';
import { calculateModifier, calculateMaxSpellSlots, calculateProficiencyBonus } from './dndMath';
import { supabase } from './supabaseClient'; 
import { calculateCharacterResources, ClassResource } from '../app/components/play/resourceCalculator';

export interface InventoryItem {
  id: string; name: string; weight: number; isEquipped: boolean;
  equipmentCategory?: string; armorCategory?: string; description?: string[];
  armorClass?: { base: number; dex_bonus: boolean; max_bonus: number | null; };
  damage?: any; properties?: any;
}

export interface Spell {
  id: string; name: string; level: number; description: string[];
  range: string; casting_time: string; damage?: any; properties?: any;
}

export interface Currency { pc: number; pa: number; pe: number; po: number; pp: number; }

interface CharacterState {
  id?: string;
  campaign_id?: string;
  name: string; level: number; race: string; class: string; xp: number; currency: Currency; avatarUrl?: string;
  hp: { current: number; max: number; }; hitDice: { current: number; max: number; type: number; }; 
  stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number; };
  spellSlots: Record<number, { current: number; max: number }>;
  diceLogs: string[]; inventory: InventoryItem[]; spells: Spell[];
  deathSaves: { successes: number; failures: number; }; 
  resources: ClassResource[];
  conditions: ActiveCondition[];
  
  details: { 
    background?: string; 
    alignment?: string; 
    speed?: number; 
    languages?: string[]; 
    proficiencies?: string[]; 
    savingThrows?: string[]; 
    [key: string]: any; 
  };

  getSpellStats: () => { dc: number; attack: number; attr: string };
  loadCharacter: (data: Partial<CharacterState>) => void;
  useResource: (id: string) => Promise<void>;
  rollDeathSave: () => Promise<number>;

  setName: (name: string) => void; setLevel: (level: number) => void; setClass: (c: string) => void;
  setXP: (xp: number) => void; updateCurrency: (coinType: keyof Currency, amount: number) => void;
  takeDamage: (amount: number) => void; heal: (amount: number) => void;
  setStat: (stat: keyof CharacterState['stats'], value: number) => void; 
  
  addDiceLog: (log: string) => Promise<void>; 
  shortRest: (healedAmount: number) => Promise<void>; 
  longRest: () => Promise<void>;
  castSpell: (spell: Spell) => Promise<void>;

  addItem: (item: InventoryItem) => Promise<void>; 
  removeItem: (id: string) => Promise<void>; 
  toggleEquip: (id: string) => Promise<void>;
  addSpell: (spell: Spell) => Promise<void>; 
  removeSpell: (id: string) => Promise<void>;
  recalculateSpellSlots: () => void;
  applyLevelUp: (newLevel: number, hpIncrease: number) => void;
  
  [key: string]: any; 
}

export interface ActiveCondition {
  id: string;
  name: string;
  source?: string;
  startRound: number;
  durationRounds: number | null;
}

export const useCharacterStore = create<CharacterState>((set, get) => ({
  name: "Héros", level: 1, race: "Humain", class: "Guerrier", xp: 0, avatarUrl: "",
  currency: { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
  hp: { current: 10, max: 10 }, hitDice: { current: 1, max: 1, type: 10 },
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  spellSlots: {}, diceLogs: [], inventory: [], spells: [],
  deathSaves: { successes: 0, failures: 0 },
  resources: [],
  conditions: [],
  details: { speed: 30, languages: [], proficiencies: [], savingThrows: [] },

  getSpellStats: () => {
    const s = get();
    const prof = calculateProficiencyBonus(s.level);
    const c = s.class.toLowerCase();
    
    let attr = 'int'; 
    if (['clerc', 'druide', 'rôdeur', 'moine'].includes(c)) attr = 'wis';
    if (['paladin', 'barde', 'sorcier', 'occultiste', 'warlock'].includes(c)) attr = 'cha';
    
    const mod = calculateModifier((s.stats as any)[attr] || 10);
    return {
      dc: 8 + prof + mod,
      attack: prof + mod,
      attr: attr.toUpperCase()
    };
  },

  loadCharacter: (data: any) => set((state) => {
    const ds = data.death_saves !== undefined ? data.death_saves 
               : data.deathSaves !== undefined ? data.deathSaves 
               : state.deathSaves;
               
    const cond = data.details?.conditions !== undefined ? data.details.conditions 
                 : data.conditions !== undefined ? data.conditions 
                 : state.conditions;

    const newHp = data.hp !== undefined ? data.hp : state.hp;
    const newHitDice = data.hit_dice !== undefined ? data.hit_dice 
                       : data.hitDice !== undefined ? data.hitDice 
                       : state.hitDice;

    const newLevel = data.level !== undefined ? data.level : state.level;
    const newClass = data.class !== undefined ? data.class : state.class;
    const newStats = data.stats || state.stats;

    const calculatedResources = calculateCharacterResources(newClass, newLevel, newStats);
    const savedResources = data.resources || state.resources || [];
    
    const mergedResources = calculatedResources.map(calcRes => {
      const saved = savedResources.find((r: any) => r.id === calcRes.id);
      return saved ? { ...calcRes, current: saved.current } : calcRes;
    });

    const newState = { 
      ...state, 
      ...data, 
      deathSaves: ds,
      conditions: cond,
      hp: newHp,
      hitDice: newHitDice,
      resources: mergedResources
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

  useResource: async (id) => {
    const state = get();
    const res = state.resources.find(r => r.id === id);
    if (!res || res.current <= 0) return;

    const newResources = state.resources.map(r => r.id === id ? { ...r, current: r.current - 1 } : r);
    set({ resources: newResources });
    if (state.id) await supabase.from('characters').update({ resources: newResources }).eq('id', state.id);
  },

  rollDeathSave: async () => {
    const state = get();
    if (state.hp.current > 0) return 0;
    if (state.deathSaves.successes >= 3 || state.deathSaves.failures >= 3) return 0;

    const roll = Math.floor(Math.random() * 20) + 1;
    let { successes, failures } = state.deathSaves;
    let logMsg = `🩸 Jet contre la Mort : ${roll}. `;
    
    if (roll === 20) {
      logMsg += "Succès critique ! Vous reprenez connaissance avec 1 PV ! ✨";
      const newHp = { ...state.hp, current: 1 };
      const newDs = { successes: 0, failures: 0 };
      set({ hp: newHp, deathSaves: newDs });
      if (state.id) await supabase.from('characters').update({ hp: newHp, death_saves: newDs }).eq('id', state.id);
      get().addDiceLog(logMsg);
      return roll;
    }
    
    if (roll === 1) { failures += 2; logMsg += "Échec critique ! (2 échecs) 💀"; }
    else if (roll >= 10) { successes += 1; logMsg += "Succès ! 🟢"; }
    else { failures += 1; logMsg += "Échec ! 🔴"; }

    const newSucc = Math.min(3, successes);
    const newFail = Math.min(3, failures);

    if (newSucc === 3) {
      logMsg += " Vous vous accrochez à la vie et reprenez connaissance avec 1 PV ! ✨";
      const newHp = { ...state.hp, current: 1 };
      const newDs = { successes: 0, failures: 0 };
      set({ hp: newHp, deathSaves: newDs });
      if (state.id) await supabase.from('characters').update({ hp: newHp, death_saves: newDs }).eq('id', state.id);
      get().addDiceLog(logMsg);
      return roll;
    }

    if (newFail === 3) logMsg += " Vous avez succombé à vos blessures... ⚰️";

    const newDs = { successes: newSucc, failures: newFail };
    set({ deathSaves: newDs });

    if (state.id) {
      await supabase.from('characters').update({ death_saves: newDs }).eq('id', state.id);
    }
    get().addDiceLog(logMsg);
    return roll;
  },

  setName: (name) => set({ name }),
  setLevel: (level) => { set({ level }); get().recalculateSpellSlots(); },
  setClass: (c) => { set({ class: c }); get().recalculateSpellSlots(); },
  setXP: (xp) => set({ xp }),
  updateCurrency: (coinType, amount) => set((state) => ({ currency: { ...state.currency, [coinType]: Math.max(0, amount) } })),
  takeDamage: (amount) => set((state) => ({ hp: { ...state.hp, current: Math.max(0, state.hp.current - amount) } })),
  
  heal: (amount) => set((state) => ({ 
    hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + amount) },
    deathSaves: { successes: 0, failures: 0 } 
  })),
  
  setStat: (stat, value) => set((state) => ({ stats: { ...state.stats, [stat]: value } })),
  
  addDiceLog: async (log) => {
    const state = get();
    if (state.campaign_id) {
      await supabase.from('campaign_logs').insert({
        campaign_id: state.campaign_id,
        message: `[${state.name}] ${log}`
      });
    } else {
      set((s) => ({ diceLogs: [log, ...s.diceLogs].slice(0, 15) }));
    }
  },
  
  shortRest: async (healedAmount) => {
    const state = get();
    if (!state.hitDice || state.hitDice.current <= 0) return;

    const newHp = { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healedAmount) };
    const newHitDice = { ...state.hitDice, current: state.hitDice.current - 1 };
    let newSlots = state.spellSlots;
    
    if (state.class.toLowerCase() === 'warlock') {
      newSlots = { ...state.spellSlots };
      Object.keys(newSlots).forEach((lvl) => newSlots[Number(lvl)].current = newSlots[Number(lvl)].max);
    }

    const newResources = state.resources.map(r => r.recharge === 'short' ? { ...r, current: r.max } : r);

    set({ hp: newHp, hitDice: newHitDice, spellSlots: newSlots, deathSaves: { successes: 0, failures: 0 }, resources: newResources });

    if (state.id) {
      await supabase.from('characters').update({ 
        hp: newHp, hit_dice: newHitDice, spell_slots: newSlots, death_saves: { successes: 0, failures: 0 }, resources: newResources
      }).eq('id', state.id);
    }
  },
  
  longRest: async () => {
    const state = get();
    const restoredSlots = { ...state.spellSlots };
    Object.keys(restoredSlots).forEach((lvl) => restoredSlots[Number(lvl)].current = restoredSlots[Number(lvl)].max);
    
    const newHp = state.hp ? { ...state.hp, current: state.hp.max } : { current: 10, max: 10 };
    const newHitDice = state.hitDice ? { ...state.hitDice, current: state.hitDice.max } : { current: 1, max: 1, type: 8 };

    const newResources = state.resources.map(r => ({ ...r, current: r.max }));

    set({ hp: newHp, hitDice: newHitDice, spellSlots: restoredSlots, deathSaves: { successes: 0, failures: 0 }, resources: newResources });

    if (state.id) {
      await supabase.from('characters').update({ 
        hp: newHp, hit_dice: newHitDice, spell_slots: restoredSlots, death_saves: { successes: 0, failures: 0 }, resources: newResources
      }).eq('id', state.id);
    }
  },

  castSpell: async (spell) => {
    const state = get();
    if (spell.level === 0) { 
      get().addDiceLog(`✨ Lance : ${spell.name} (Tour de magie)`);
      return;
    }
    const slot = state.spellSlots[spell.level];
    if (!slot || slot.current <= 0) {
      get().addDiceLog(`❌ Échec : Plus d'emplacement de niveau ${spell.level} pour ${spell.name}.`);
      return;
    }
    
    const newSlots = { ...state.spellSlots, [spell.level]: { ...slot, current: slot.current - 1 } };
    set({ spellSlots: newSlots });
    get().addDiceLog(`🔥 Lance : ${spell.name} (Niveau ${spell.level}).`);

    if (state.id) {
      await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', state.id);
    }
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
    const newInventory = state.inventory.map((item) => 
      item.id === id ? { ...item, isEquipped: !item.isEquipped } : item
    );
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
  
  recalculateSpellSlots: () => set((state) => {
    const maxSlots = calculateMaxSpellSlots(state.class, state.level);
    const newSlots: Record<number, {current: number, max: number}> = {};
    Object.entries(maxSlots).forEach(([lvl, max]) => {
      const existing = state.spellSlots[Number(lvl)];
      newSlots[Number(lvl)] = { max, current: existing ? Math.min(existing.current, max) : max };
    });
    return { spellSlots: newSlots };
  }),

  applyLevelUp: (newLevel, hpIncrease) => set((state) => {
    const newMaxHp = state.hp.max + hpIncrease;
    const newMaxSlots = calculateMaxSpellSlots(state.class, newLevel);
    const updatedSlots: any = {};
    Object.entries(newMaxSlots).forEach(([lvl, max]) => {
      updatedSlots[Number(lvl)] = { max, current: max };
    });
    return {
      level: newLevel,
      hp: { current: state.hp.current + hpIncrease, max: newMaxHp },
      spellSlots: updatedSlots
    };
  }),

}));