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
export type RollCondition = 'normal' | 'avantage' | 'desavantage';

/**
 * Gère un jet de d20 selon les conditions (Normal, Avantage, Désavantage).
 * Retourne le résultat final et une chaîne de caractères pour expliquer le jet dans le journal.
 */
export function rollD20Condition(condition: RollCondition): { baseRoll: number, logDetail: string } {
  const r1 = rollDice(20);
  
  if (condition === 'normal') {
    return { baseRoll: r1, logDetail: `${r1}` };
  }
  
  const r2 = rollDice(20);
  if (condition === 'avantage') {
    const best = Math.max(r1, r2);
    return { baseRoll: best, logDetail: `[${r1}, ${r2}] -> on garde ${best}` };
  } else {
    const worst = Math.min(r1, r2);
    return { baseRoll: worst, logDetail: `[${r1}, ${r2}] -> on garde ${worst}` };
  }
}

/**
 * Calcule la Classe d'Armure (CA) en fonction de la Dextérité et des objets équipés.
 */
export function calculateArmorClass(dexScore: number, equippedItems: any[]): number {
  const dexMod = calculateModifier(dexScore);
  let baseAC = 10;
  let dexBonus = dexMod;
  let shieldBonus = 0;

  // On cherche l'armure principale et le bouclier
  const armor = equippedItems.find(i => i.equipmentCategory === 'armor' && i.armorCategory !== 'Shield');
  const shield = equippedItems.find(i => i.armorCategory === 'Shield');

  if (armor && armor.armorClass) {
    baseAC = armor.armorClass.base;
    if (armor.armorClass.dex_bonus) {
      // Limite le bonus de Dextérité si l'armure l'impose (ex: max 2 pour armure moyenne)
      dexBonus = armor.armorClass.max_bonus !== null 
        ? Math.min(dexMod, armor.armorClass.max_bonus) 
        : dexMod;
    } else {
      // Les armures lourdes annulent le bonus de dex
      dexBonus = 0;
    }
  }

  if (shield) {
    shieldBonus = 2; // Un bouclier donne +2 à la CA
  }

  return baseAC + dexBonus + shieldBonus;
}

/**
 * Lance 4d6 et ignore le résultat le plus bas.
 * Retourne le total et les 4 jets pour affichage.
 */
export function roll4d6DropLowest(): { total: number, rolls: number[] } {
  const rolls = [rollDice(6), rollDice(6), rollDice(6), rollDice(6)];
  const sorted = [...rolls].sort((a, b) => a - b);
  const lowest = sorted[0];
  const total = sorted[1] + sorted[2] + sorted[3];
  
  return { total, rolls };
}