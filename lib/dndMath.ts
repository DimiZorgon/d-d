// /lib/dndMath.ts

/**
 * Calcule le modificateur en fonction du score de caractéristique.
 * Ex: 10 -> 0 | 16 -> +3 | 8 -> -1
 */
export function calculateModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/**
 * Calcule le bonus de maîtrise (Proficiency Bonus) en fonction du niveau du personnage.
 * Niveau 1-4 : +2 | Niveau 5-8 : +3 | etc.
 */
export function calculateProficiencyBonus(level: number): number {
  if (level < 1) return 2; // Sécurité
  if (level > 20) return 6; // Cap maximum
  return Math.ceil(level / 4) + 1;
}

/**
 * Simule un jet de dés simple.
 * Ex: rollDice(20) pour un d20, rollDice(8) pour un d8.
 */
export function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

/**
 * Calcule la Perception Passive de base.
 * Formule : 10 + Modificateur de Sagesse (+ Bonus de Maîtrise si maîtrisé)
 */
export function calculatePassivePerception(wisModifier: number, isProficient: boolean, proficiencyBonus: number): number {
  return 10 + wisModifier + (isProficient ? proficiencyBonus : 0);
}