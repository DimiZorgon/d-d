/**
 * @file constants.ts
 * Constantes statiques de règles pour l'interface de jeu.
 */

/** Liste des compétences du jeu avec leur caractéristique associée */
export const SKILLS = [
  { name: "Acrobaties", stat: "dex" }, { name: "Arcanes", stat: "int" },
  { name: "Athlétisme", stat: "str" }, { name: "Discrétion", stat: "dex" },
  { name: "Dressage", stat: "wis" }, { name: "Escamotage", stat: "dex" },
  { name: "Histoire", stat: "int" }, { name: "Intimidation", stat: "cha" },
  { name: "Investigation", stat: "int" }, { name: "Médecine", stat: "wis" },
  { name: "Nature", stat: "int" }, { name: "Perception", stat: "wis" },
  { name: "Perspicacité", stat: "wis" }, { name: "Persuasion", stat: "cha" },
  { name: "Religion", stat: "int" }, { name: "Représentation", stat: "cha" },
  { name: "Survie", stat: "wis" }, { name: "Tromperie", stat: "cha" }
];

/** 
 * Tableau des paliers d'expérience (XP) pour chaque niveau (Index 0 = Niveau 1).
 */
export const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000
];

/** Type définissant les onglets disponibles pour la navigation joueur */
export type Tab = 'fiche' | 'competences' | 'compendium' | 'grimoire' | 'stash' | 'map' | string;
