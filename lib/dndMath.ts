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

/**
 * Calcule les emplacements de sorts maximums selon la classe et le niveau.
 * Respecte les règles officielles (Full Caster, Half Caster, Warlock).
 */
export function calculateMaxSpellSlots(className: string, level: number): Record<number, number> {
  // Si la classe n'est pas encore chargée
  if (!className) return {};

  const c = className.toLowerCase();
  
  // Règle spéciale pour le Démoniste (Warlock) : Magie de Pacte
  if (c === 'warlock') {
    let slotLevel = Math.ceil(level / 2);
    if (slotLevel > 5) slotLevel = 5;
    let count = 1;
    if (level >= 2) count = 2;
    if (level >= 11) count = 3;
    if (level >= 17) count = 4;
    return { [slotLevel]: count }; 
  }

  // Jeteurs de sorts complets et moitiés
  const isFullCaster = ['bard', 'cleric', 'druid', 'sorcerer', 'wizard'].includes(c);
  const isHalfCaster = ['paladin', 'ranger'].includes(c);
  
  let casterLevel = 0;
  if (isFullCaster) casterLevel = level;
  if (isHalfCaster) casterLevel = Math.floor(level / 2);
  
  if (casterLevel <= 0) return {};

  // CORRECTION TYPESCRIPT : On précise "Record<number, number>[]" ici !
  const slotsTable: Record<number, number>[] = [
    {}, // 0
    {1:2}, {1:3}, {1:4, 2:2}, {1:4, 2:3}, {1:4, 2:3, 3:2}, // 1-5
    {1:4, 2:3, 3:3}, {1:4, 2:3, 3:3, 4:1}, {1:4, 2:3, 3:3, 4:2}, {1:4, 2:3, 3:3, 4:3, 5:1}, {1:4, 2:3, 3:3, 4:3, 5:2}, // 6-10
    {1:4, 2:3, 3:3, 4:3, 5:2, 6:1}, {1:4, 2:3, 3:3, 4:3, 5:2, 6:1}, {1:4, 2:3, 3:3, 4:3, 5:2, 6:1, 7:1}, // 11-13
    {1:4, 2:3, 3:3, 4:3, 5:2, 6:1, 7:1}, {1:4, 2:3, 3:3, 4:3, 5:2, 6:1, 7:1, 8:1}, {1:4, 2:3, 3:3, 4:3, 5:2, 6:1, 7:1, 8:1}, // 14-16
    {1:4, 2:3, 3:3, 4:3, 5:2, 6:1, 7:1, 8:1, 9:1}, {1:4, 2:3, 3:3, 4:3, 5:3, 6:1, 7:1, 8:1, 9:1}, // 17-18
    {1:4, 2:3, 3:3, 4:3, 5:3, 6:2, 7:1, 8:1, 9:1}, {1:4, 2:3, 3:3, 4:3, 5:3, 6:2, 7:2, 8:1, 9:1}  // 19-20
  ];

  return slotsTable[casterLevel] || {};
}

/**
 * Retourne le type de dé de vie (hit die) selon la classe.
 */
export function getHitDieType(className: string): number {
  const c = className.toLowerCase();
  if (['wizard', 'sorcerer', 'magicien', 'ensorceleur'].includes(c)) return 6;
  if (['fighter', 'paladin', 'ranger', 'guerrier', 'rôdeur'].includes(c)) return 10;
  if (['barbarian', 'barbare'].includes(c)) return 12;
  return 8; // Bard, Cleric, Druid, Monk, Rogue, Warlock (Valeur par défaut)
}