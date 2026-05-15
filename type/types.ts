/**
 * @file types.ts
 * Définitions de types globaux pour l'application D&D Compagnon.
 */

import { ActiveCondition } from "../lib/conditionEngine";

/**
 * Représente une entité issue du SRD (System Reference Document).
 */
export interface SRDEntity {
  id: string;
  type: string;
  name: string;
  data: any;
}

/**
 * Représente un objet dans l'inventaire d'un personnage.
 */
export interface InventoryItem {
  id: string;
  name: string;
  weight: number;
  isEquipped: boolean;
  data?: any;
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
}

/**
 * Représente un sort possédé par un personnage.
 */
export interface Spell {
  id: string;
  name: string;
  level: number;
  data?: any;
  description?: string[];
  range?: string;
  casting_time?: string;
  damage?: any;
  properties?: any;
  isBeastAction?: boolean;
}

/**
 * Portefeuille de monnaies du personnage.
 */
export interface Currency {
  pc: number; // Pièces de Cuivre
  pa: number; // Pièces d'Argent
  pe: number; // Pièces d'Électrum
  po: number; // Pièces d'Or
  pp: number; // Pièces de Platine
}

/**
 * Ressource spécifique à une classe (ex: Points de Ki, Rages).
 */
export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short' | 'long';
  description: string;
}

/**
 * État d'un personnage en combat.
 */
export interface Combatant {
  id: string;
  name: string;
  hp: number | { current: number; max: number };
  ac: number;
  initiative: number;
  is_monster: boolean;
  active_conditions: ActiveCondition[];
  user_id?: string;
  avatar_url?: string;
  stats?: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
  };
}
