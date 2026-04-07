import { create } from 'zustand';

// 1. On définit à quoi ressemble notre personnage
interface CharacterState {
  name: string;
  level: number;
  hp: {
    current: number;
    max: number;
  };
  stats: {
    str: number; // Force
    dex: number; // Dextérité
    con: number; // Constitution
    int: number; // Intelligence
    wis: number; // Sagesse
    cha: number; // Charisme
  };
  // 2. On définit les actions possibles
  setName: (name: string) => void;
  setLevel: (level: number) => void;
  takeDamage: (amount: number) => void;
  heal: (amount: number) => void;
  setStat: (stat: keyof CharacterState['stats'], value: number) => void;
}

// 3. On crée le "store" avec des valeurs par défaut
export const useCharacterStore = create<CharacterState>((set) => ({
  name: "Héros Inconnu",
  level: 1,
  hp: {
    current: 12,
    max: 12,
  },
  stats: {
    str: 10,
    dex: 10,
    con: 10,
    int: 10,
    wis: 10,
    cha: 10,
  },
  
  // -- LES ACTIONS --
  setName: (name) => set({ name }),
  
  setLevel: (level) => set({ level }),
  
  // Prend des dégâts : le Math.max empêche les PV de descendre sous 0
  takeDamage: (amount) => set((state) => ({
    hp: { ...state.hp, current: Math.max(0, state.hp.current - amount) }
  })),
  
  // Se soigne : le Math.min empêche de dépasser le maximum de PV
  heal: (amount) => set((state) => ({
    hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + amount) }
  })),
  
  // Met à jour une caractéristique spécifique
  setStat: (stat, value) => set((state) => ({
    stats: { ...state.stats, [stat]: value }
  })),
}));