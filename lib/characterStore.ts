import { create } from 'zustand';
import { calculateMaxSpellSlots } from './dndMath';
import { supabase } from './supabaseClient'; 

export interface InventoryItem {
  id: string; name: string; weight: number; isEquipped: boolean;
  equipmentCategory?: string; armorCategory?: string; description?: string[];
  armorClass?: { base: number; dex_bonus: boolean; max_bonus: number | null; };
  damage?: any;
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

  addItem: (item: InventoryItem) => void; removeItem: (id: string) => void; toggleEquip: (id: string) => void;
  addSpell: (spell: Spell) => void; removeSpell: (id: string) => void;
  recalculateSpellSlots: () => void;
  loadCharacter: (data: Partial<CharacterState>) => void;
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
  
  // 🔴 SYNCHRONISATION DES REPOS 
  shortRest: async (healedAmount) => {
    const state = get();
    if (state.hitDice.current <= 0) return;

    const newHp = { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healedAmount) };
    const newHitDice = { ...state.hitDice, current: state.hitDice.current - 1 };
    let newSlots = state.spellSlots;
    
    // Le Warlock (Démoniste) récupère ses sorts en repos court !
    if (state.class.toLowerCase() === 'warlock') {
      newSlots = { ...state.spellSlots };
      Object.keys(newSlots).forEach((lvl) => newSlots[Number(lvl)].current = newSlots[Number(lvl)].max);
    }

    set({ hp: newHp, hitDice: newHitDice, spellSlots: newSlots });

    if (state.id) {
      await supabase.from('characters').update({ hp: newHp, hitDice: newHitDice, spell_slots: newSlots }).eq('id', state.id);
    }
  },
  
  longRest: async () => {
    const state = get();
    const restoredSlots = { ...state.spellSlots };
    Object.keys(restoredSlots).forEach((lvl) => restoredSlots[Number(lvl)].current = restoredSlots[Number(lvl)].max);
    const newHp = { ...state.hp, current: state.hp.max };
    const newHitDice = { ...state.hitDice, current: state.hitDice.max };

    set({ hp: newHp, hitDice: newHitDice, spellSlots: restoredSlots });

    if (state.id) {
      await supabase.from('characters').update({ hp: newHp, hitDice: newHitDice, spell_slots: restoredSlots }).eq('id', state.id);
    }
  },

  // 🔴 SYNCHRONISATION DES SORTS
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

  addItem: (item) => set((state) => ({ inventory: state.inventory.find(i => i.id === item.id) ? state.inventory : [...state.inventory, item] })),
  removeItem: (id) => set((state) => ({ inventory: state.inventory.filter((item) => item.id !== id) })),
  toggleEquip: (id) => set((state) => ({ inventory: state.inventory.map((item) => item.id === id ? { ...item, isEquipped: !item.isEquipped } : item) })),
  addSpell: (spell) => set((state) => ({ spells: state.spells.find(s => s.id === spell.id) ? state.spells : [...state.spells, spell] })),
  removeSpell: (id) => set((state) => ({ spells: state.spells.filter((spell) => spell.id !== id) })),
  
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
    const newState = { ...state, ...data };
    const maxSlots = calculateMaxSpellSlots(newState.class || "Wizard", newState.level || 1);
    const updatedSlots: any = {};
    Object.entries(maxSlots).forEach(([lvl, max]) => {
      const existing = newState.spellSlots[Number(lvl)];
      updatedSlots[Number(lvl)] = { max, current: existing ? existing.current : max };
    });
    newState.spellSlots = updatedSlots;
    return newState;
  }),
}));