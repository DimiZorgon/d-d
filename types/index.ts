export interface HP {
  current: number;
  max: number;
}

export interface HitDice {
  current: number;
  max: number;
  type: number;
}

export interface CharacterStats {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface Currency {
  pc: number;
  pa: number;
  pe: number;
  po: number;
  pp: number;
}

export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short' | 'long';
  description?: string;
}

export interface ActiveCondition {
  id: string;
  name: string;
  startRound: number;
  durationRounds: number | null;
  level?: number;
  source?: string;
  saveDc?: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  weight: number;
  isEquipped: boolean;
  equipmentCategory?: string;
  armorCategory?: string;
  description?: string[];
  armorClass?: {
    base: number;
    dex_bonus: boolean;
    max_bonus: number | null;
  };
  damage?: any;
  properties?: any;
  data?: any;
}

export interface Spell {
  id: string;
  name: string;
  level: number;
  description?: string[];
  range?: string;
  casting_time?: string;
  damage?: any;
  properties?: any;
  isBeastAction?: boolean;
  data?: any;
}

export interface Combatant {
  id: string;
  name: string;
  hp: HP | number;
  ac: number;
  initiative: number;
  is_monster: boolean;
  is_hidden?: boolean;
  active_conditions: ActiveCondition[];
  user_id?: string;
  avatar_url?: string;
  display_name?: string;
  stats?: CharacterStats;
}

export interface MapToken {
  id: string;
  x: number;
  y: number;
  image: string;
  size: number;
}

export interface MapSlot {
  id: string;
  name: string;
  imageUrl: string;
  gridX: number;
  gridY: number;
  tokens: any[];
  fog: string[];
  combatants: any[];
}

export interface MultiMapState {
  active_map_id: string | null;
  maps: MapSlot[];
}

export interface CombatState {
  combatants: Combatant[];
  turn_index: number;
  round: number;
}

export interface CampaignState {
  id: string;
  in_combat: boolean;
  combat_state?: CombatState;
  map_state?: MultiMapState;
}

export interface Character {
  id?: string;
  campaign_id?: string | null;
  name: string;
  level: number;
  race: string;
  class: string;
  xp: number;
  currency: Currency;
  avatarUrl?: string;
  hp: HP;
  hitDice: HitDice;
  stats: CharacterStats;
  spellSlots: Record<number, { current: number; max: number }>;
  diceLogs: string[];
  inventory: InventoryItem[];
  spells: Spell[];
  deathSaves: { successes: number; failures: number; };
  resources: ClassResource[];
  conditions: ActiveCondition[];
  details: {
    speed?: number;
    languages?: string[];
    proficiencies?: string[];
    savingThrows?: string[];
    background?: string;
    alignment?: string;
    conditions?: ActiveCondition[];
    wildshape_backup?: {
      hp: HP;
      stats: CharacterStats;
      speed: number;
      avatarUrl?: string;
    } | null;
    beast_name?: string | null;
    beast_data?: any | null;
    beast_token_url?: string | null;
    [key: string]: any;
  };
}
