import { create } from 'zustand';

// Structure d'un objet dans l'inventaire
export interface InventoryItem {
  id: string;
  name: string;
  weight: number;
  isEquipped: boolean;
  equipmentCategory?: string;
  armorCategory?: string;
  armorClass?: {
    base: number;
    dex_bonus: boolean;
    max_bonus: number | null;
  };
}

// Définition de l'état du personnage et des actions
interface CharacterState {
  id: string | null;
  campaign_id: string | null;
  name: string;
  avatarUrl: string;
  level: number;
  race: string;
  class: string;
  
  hp: { current: number; max: number; };
  hitDice: { current: number; max: number; type: number; }; 
  spellSlots: Record<number, { current: number; max: number }>;
  exhaustion: number;
  xp: number;
  inspiration: boolean;
  currency: { cp: number; sp: number; gp: number; };
  deathSaves: { successes: number; failures: number; };
  stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number; };
  diceLogs: string[];
  inventory: InventoryItem[];

  // Actions basiques
  setName: (name: string) => void;
  setLevel: (level: number) => void;
  takeDamage: (amount: number) => void;
  heal: (amount: number) => void;
  setStat: (stat: keyof CharacterState['stats'], value: number) => void;
  addDiceLog: (log: string) => void;
  
  setXp: (xp: number) => void;
  setAvatarUrl: (url: string) => void;
  toggleInspiration: () => void;
  setCurrency: (type: 'cp' | 'sp' | 'gp', amount: number) => void;
  updateDeathSaves: (type: 'successes' | 'failures', value: number) => void;
  
  useSpellSlot: (level: number) => void;
  setExhaustion: (level: number) => void;
  
  // Actions de repos
  shortRest: (healedAmount: number) => void;
  longRest: () => void;
  
  // Actions d'inventaire
  addItem: (item: InventoryItem) => void;
  removeItem: (id: string) => void;
  toggleEquip: (id: string) => void;

  // Action de chargement (depuis la base de données)
  loadCharacter: (data: Partial<CharacterState>) => void;
}

export const useCharacterStore = create<CharacterState>((set) => ({
  // Valeurs par défaut
  id: null,
  campaign_id: null,
  name: "Héros Inconnu",
  level: 1,
  race: "Inconnue",
  class: "Inconnue",
  hp: { current: 12, max: 12 },
  hitDice: { current: 1, max: 1, type: 10 },
  spellSlots: { 1: { max: 2, current: 2 } }, // Example defaults for demo
  exhaustion: 0,
  xp: 0,
  avatarUrl: "",
  inspiration: false,
  currency: { cp: 0, sp: 0, gp: 0 },
  deathSaves: { successes: 0, failures: 0 },
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  diceLogs: [],
  inventory: [],
  
  // --- ACTIONS ---
  
  setName: (name) => set({ name }),
  setLevel: (level) => set({ level }),
  
  takeDamage: (amount) => set((state) => ({ 
    hp: { ...state.hp, current: Math.max(0, state.hp.current - amount) } 
  })),
  
  heal: (amount) => set((state) => {
    const newCurrent = Math.min(state.hp.max, state.hp.current + amount);
    // Heal resets death saves automatically
    return {
      hp: { ...state.hp, current: newCurrent },
      deathSaves: newCurrent > 0 ? { successes: 0, failures: 0 } : state.deathSaves
    };
  }),
  
  setStat: (stat, value) => set((state) => ({ 
    stats: { ...state.stats, [stat]: value } 
  })),
  
  setXp: (xp) => set({ xp: Math.max(0, xp) }),
  setAvatarUrl: (avatarUrl) => set({ avatarUrl }),
  toggleInspiration: () => set((state) => ({ inspiration: !state.inspiration })),
  setCurrency: (type, amount) => set((state) => ({
    currency: { ...state.currency, [type]: Math.max(0, amount) }
  })),
  updateDeathSaves: (type, value) => set((state) => ({
    deathSaves: { ...state.deathSaves, [type]: Math.max(0, Math.min(3, value)) }
  })),

  addDiceLog: (log) => set((state) => ({ 
    diceLogs: [log, ...state.diceLogs].slice(0, 10) 
  })),
  
  useSpellSlot: (level) => set((state) => {
    const slot = state.spellSlots[level];
    if (!slot || slot.current <= 0) return state;
    return {
      spellSlots: {
        ...state.spellSlots,
        [level]: { ...slot, current: slot.current - 1 }
      }
    };
  }),

  setExhaustion: (exhaustion) => set({ exhaustion: Math.max(0, Math.min(6, exhaustion)) }),
  
  shortRest: (healedAmount) => set((state) => {
    if (state.hitDice.current <= 0) return state;
    return { 
      hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healedAmount) }, 
      hitDice: { ...state.hitDice, current: state.hitDice.current - 1 } 
    };
  }),
  
  longRest: () => set((state) => {
    // Restaurer les sorts
    const restoredSlots: Record<number, { current: number; max: number }> = {};
    for (const [lvl, slot] of Object.entries(state.spellSlots)) {
      restoredSlots[Number(lvl)] = { ...slot, current: slot.max };
    }
    return { 
      hp: { ...state.hp, current: state.hp.max }, 
      hitDice: { ...state.hitDice, current: state.hitDice.max },
      spellSlots: restoredSlots,
      exhaustion: Math.max(0, state.exhaustion - 1),
      deathSaves: { successes: 0, failures: 0 }
    };
  }),

  addItem: (item) => set((state) => ({
    inventory: state.inventory.find(i => i.id === item.id) 
      ? state.inventory 
      : [...state.inventory, item]
  })),
  
  removeItem: (id) => set((state) => ({
    inventory: state.inventory.filter((item) => item.id !== id)
  })),
  
  toggleEquip: (id) => set((state) => ({
    inventory: state.inventory.map((item) => 
      item.id === id ? { ...item, isEquipped: !item.isEquipped } : item
    )
  })),

  // Charge toutes les données venant de Supabase dans la mémoire locale
  loadCharacter: (data) => set((state) => ({
    ...state,
    ...data
  })),
}));