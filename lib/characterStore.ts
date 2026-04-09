import { create } from 'zustand';
import { calculateMaxSpellSlots } from './dndMath';
import { supabase } from './supabaseClient'; 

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
  loadCharacter: (data: Partial<CharacterState>) => void;
  applyLevelUp: (newLevel: number, hpIncrease: number) => void;
}

export const useCharacterStore = create<CharacterState>((set, get) => ({
  name: "Héros", level: 1, race: "Humain", class: "Wizard", xp: 0, avatarUrl: "",
  currency: { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
  hp: { current: 12, max: 12 }, hitDice: { current: 1, max: 1, type: 10 },
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  spellSlots: {}, diceLogs: [], inventory: [], spells: [],
  
  setName: (name) => set({ name }),
  setLevel: (level) => { set({ level }); get().recalculateSpellSlots(); },
  setClass: (c) => { set({ class: c }); get().recalculateSpellSlots(); },
  setXP: (xp) => set({ xp }),
  updateCurrency: (coinType, amount) => set((state) => ({ currency: { ...state.currency, [coinType]: Math.max(0, amount) } })),
  takeDamage: (amount) => set((state) => ({ hp: { ...state.hp, current: Math.max(0, state.hp.current - amount) } })),
  heal: (amount) => set((state) => ({ hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + amount) } })),
  setStat: (stat, value) => set((state) => ({ stats: { ...state.stats, [stat]: value } })),
  
  // 🔴 SYNCHRONISATION DU JOURNAL
  addDiceLog: async (log) => {
    const state = get();
    if (state.campaign_id) {
      // On l'envoie dans la table commune !
      await supabase.from('campaign_logs').insert({
        campaign_id: state.campaign_id,
        message: `[${state.name}] ${log}`
      });
    } else {
      set((s) => ({ diceLogs: [log, ...s.diceLogs].slice(0, 15) }));
    }
  },
  
  // SYNCHRONISATION DES REPOS 
  shortRest: async (healedAmount) => {
    const state = get();
    // vérifier que hitDice existe bien
    if (!state.hitDice || state.hitDice.current <= 0) return;

    const newHp = { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healedAmount) };
    const newHitDice = { ...state.hitDice, current: state.hitDice.current - 1 };
    let newSlots = state.spellSlots;
    
    if (state.class.toLowerCase() === 'warlock') {
      newSlots = { ...state.spellSlots };
      Object.keys(newSlots).forEach((lvl) => newSlots[Number(lvl)].current = newSlots[Number(lvl)].max);
    }

    set({ hp: newHp, hitDice: newHitDice, spellSlots: newSlots });

    if (state.id) {
      await supabase.from('characters').update({ 
        hp: newHp, 
        hit_dice: newHitDice, 
        spell_slots: newSlots 
      }).eq('id', state.id);
    }
  },
  
  longRest: async () => {
    const state = get();
    const restoredSlots = { ...state.spellSlots };
    Object.keys(restoredSlots).forEach((lvl) => restoredSlots[Number(lvl)].current = restoredSlots[Number(lvl)].max);
    
    // Sécurité anti-crash
    const newHp = state.hp ? { ...state.hp, current: state.hp.max } : { current: 10, max: 10 };
    const newHitDice = state.hitDice ? { ...state.hitDice, current: state.hitDice.max } : { current: 1, max: 1, type: 8 };

    set({ hp: newHp, hitDice: newHitDice, spellSlots: restoredSlots });

    if (state.id) {
      await supabase.from('characters').update({ 
        hp: newHp, 
        hit_dice: newHitDice, 
        spell_slots: restoredSlots 
      }).eq('id', state.id);
    }
  },

  // SYNCHRONISATION DES SORTS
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
    if (state.inventory.find(i => i.id === item.id)) return; // Évite les doublons
    
    const newInventory = [...state.inventory, item];
    set({ inventory: newInventory });
    
    if (state.id) {
      await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
    }
  },

  removeItem: async (id) => {
    const state = get();
    const newInventory = state.inventory.filter((item) => item.id !== id);
    set({ inventory: newInventory });
    
    if (state.id) {
      await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
    }
  },

  toggleEquip: async (id) => {
    const state = get();
    const newInventory = state.inventory.map((item) => 
      item.id === id ? { ...item, isEquipped: !item.isEquipped } : item
    );
    set({ inventory: newInventory });
    
    if (state.id) {
      await supabase.from('characters').update({ inventory: newInventory }).eq('id', state.id);
    }
  },

  // 🔴 SYNCHRONISATION DES SORTS APPRIS
  addSpell: async (spell) => {
    const state = get();
    if (state.spells.find(s => s.id === spell.id)) return; // Évite les doublons
    
    const newSpells = [...state.spells, spell];
    set({ spells: newSpells });
    
    if (state.id) {
      await supabase.from('characters').update({ spells: newSpells }).eq('id', state.id);
    }
  },

  removeSpell: async (id) => {
    const state = get();
    const newSpells = state.spells.filter((spell) => spell.id !== id);
    set({ spells: newSpells });
    
    if (state.id) {
      await supabase.from('characters').update({ spells: newSpells }).eq('id', state.id);
    }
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

  loadCharacter: (data) => set((state) => {
    // 1. On récupère hit_dice (BDD) ou hitDice (Frontend) et on met une valeur de secours
    const safeHitDice = data.hitDice || (data as any).hit_dice || state.hitDice;
    const safeHp = data.hp || state.hp;

    const newState = { 
      ...state, 
      ...data, 
      hitDice: safeHitDice, 
      hp: safeHp 
    };
    
    const maxSlots = calculateMaxSpellSlots(newState.class || "Wizard", newState.level || 1);
    const updatedSlots: any = {};
    Object.entries(maxSlots).forEach(([lvl, max]) => {
      // On gère aussi spell_slots (BDD) vs spellSlots (Frontend)
      const existingData = data.spellSlots || (data as any).spell_slots;
      const existing = existingData ? existingData[Number(lvl)] : null;
      updatedSlots[Number(lvl)] = { max, current: existing ? existing.current : max };
    });
    
    newState.spellSlots = updatedSlots;
    return newState;
  }),

  applyLevelUp: (newLevel, hpIncrease) => set((state) => {
    const newMaxHp = state.hp.max + hpIncrease;
    // On recalcule aussi les slots de sorts pour le nouveau niveau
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