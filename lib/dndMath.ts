/**
 * @file dndMath.ts
 * Fonctions utilitaires simulant les mathématiques et jets de dés du système de D&D.
 */

/**
 * Calcule le modificateur associé à une statistique de base.
 *
 * @param score - Le score de la statistique (ex: 18).
 * @returns Le modificateur calculé (ex: +4).
 */
export function calculateModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}


/**
 * Calcule le bonus de maîtrise en fonction du niveau du personnage.
 *
 * @param level - Le niveau global du personnage.
 * @returns Le bonus de maîtrise applicable.
 */
export function calculateProficiencyBonus(level: number): number {
  if (level < 1) return 2;
  if (level > 20) return 6;
  return Math.ceil(level / 4) + 1;
}


/**
 * Simule le lancer d'un dé avec un nombre spécifié de faces.
 *
 * @param sides - Le nombre de faces du dé (ex: 20 pour un d20).
 * @returns Le résultat du lancer.
 */
export function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}


/**
 * Calcule la Perception Passive d'un personnage.
 *
 * @param wisModifier - Le modificateur de sagesse.
 * @param isProficient - Indique si le personnage a la maîtrise de la compétence Perception.
 * @param proficiencyBonus - Le bonus de maîtrise du personnage.
 * @returns La note de Perception Passive du personnage.
 */
export function calculatePassivePerception(wisModifier: number, isProficient: boolean, proficiencyBonus: number): number {
  return 10 + wisModifier + (isProficient ? proficiencyBonus : 0);
}

export type RollCondition = 'normal' | 'avantage' | 'desavantage';

/**
 * Effectue un jet de d20 (ou deux) selon la condition spécifiée (avantage/désavantage).
 *
 * @param condition - La condition du jet : 'normal', 'avantage' ou 'desavantage'.
 * @returns Un objet contenant le résultat final gardé (baseRoll) et le journal explicatif du jet.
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
 * Calcule la Classe d'Armure (CA) d'un personnage en fonction de sa dextérité et de l'équipement porté.
 *
 * @param dexScore - La valeur brute de statistique modifiant la dextérité.
 * @param equippedItems - Le tableau d'objets ou armes actuellement équipés.
 * @returns La valeur totale de la CA.
 */
export function calculateArmorClass(dexScore: number, equippedItems: any[]): number {
  const dexMod = calculateModifier(dexScore);
  let baseAC = 10;
  let dexBonus = dexMod;
  let shieldBonus = 0;

  const armor = equippedItems.find(i => {
    const isArmor = i.equipmentCategory === 'armor' ||
      i.data?.equipment_category?.name === 'Armor' ||
      i.data?.equipment_category?.index === 'armor' ||
      i.data?.armor_category;

    const isNotShield = i.armorCategory !== 'Shield' && i.data?.armor_category !== 'Shield';
    return isArmor && isNotShield;
  });

  const shield = equippedItems.find(i =>
    i.armorCategory === 'Shield' ||
    i.data?.armor_category === 'Shield' ||
    i.name?.toLowerCase().includes('shield') ||
    i.name?.toLowerCase().includes('bouclier')
  );

  if (armor) {
    const acData = armor.data?.armor_class || armor.armorClass;
    if (acData && acData.base !== undefined) {
      baseAC = acData.base;
      if (acData.dex_bonus) {
        dexBonus = (acData.max_bonus !== null && acData.max_bonus !== undefined)
          ? Math.min(dexMod, acData.max_bonus)
          : dexMod;
      } else {
        dexBonus = 0;
      }
    }
  }

  if (shield) {
    shieldBonus = 2;
  }

  return baseAC + dexBonus + shieldBonus;
}


/**
 * Lancer classique de création de statistique consistant à lancer 4d6 et enlever le résultat le plus bas.
 *
 * @returns Un objet contenant le résultat total des 3 meilleurs dés ainsi que la liste des 4 lancers.
 */
export function roll4d6DropLowest(): { total: number, rolls: number[] } {
  const rolls = [rollDice(6), rollDice(6), rollDice(6), rollDice(6)];
  const sorted = [...rolls].sort((a, b) => a - b);
  const lowest = sorted[0];
  const total = sorted[1] + sorted[2] + sorted[3];

  return { total, rolls };
}


/**
 * Calcule le nombre d'emplacements de sorts maximums (spell slots) selon la classe et le niveau.
 *
 * @param className - Le nom de la classe en chaîne de caractères.
 * @param level - Le niveau dans cette classe.
 * @returns Un objet traquant les niveaux de sorts ("1" à "9") vers la quantité d'emplacements.
 */
export function calculateMaxSpellSlots(className: string, level: number): Record<number, number> {
  if (!className) return {};

  const c = className.toLowerCase();
  const warlocks = ['warlock', 'occultiste', 'démoniste'];
  const fullCasters = ['bard', 'cleric', 'druid', 'sorcerer', 'wizard', 'barde', 'clerc', 'druide', 'ensorceleur', 'mage', 'magicien'];
  const halfCasters = ['paladin', 'ranger', 'rôdeur'];

  if (warlocks.includes(c)) {
    let slotLevel = Math.ceil(level / 2);
    if (slotLevel > 5) slotLevel = 5;
    let count = 1;
    if (level >= 2) count = 2;
    if (level >= 11) count = 3;
    if (level >= 17) count = 4;
    return { [slotLevel]: count };
  }

  let casterLevel = 0;
  if (fullCasters.includes(c)) casterLevel = level;
  if (halfCasters.includes(c)) casterLevel = Math.floor(level / 2);

  if (casterLevel <= 0) return {};

  const slotsTable: Record<number, number>[] = [
    {}, // 0
    { 1: 2 }, { 1: 3 }, { 1: 4, 2: 2 }, { 1: 4, 2: 3 }, { 1: 4, 2: 3, 3: 2 }, // 1-5
    { 1: 4, 2: 3, 3: 3 }, { 1: 4, 2: 3, 3: 3, 4: 1 }, { 1: 4, 2: 3, 3: 3, 4: 2 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, // 6-10
    { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 }, // 11-13
    { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 }, // 14-16
    { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 }, // 17-18
    { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 }  // 19-20
  ];

  return slotsTable[casterLevel] || {};
}


/**
 * Récupère le type de dé de vie ("Hit Die") associé à une classe spécifique.
 *
 * @param className - Le nom complet de la classe.
 * @returns Le nombre de faces du dé de vie (ex: 8 pour un barde).
 */
export function getHitDieType(className: string): number {
  const c = className.toLowerCase();
  if (['wizard', 'sorcerer', 'magicien', 'ensorceleur'].includes(c)) return 6;
  if (['fighter', 'paladin', 'ranger', 'guerrier', 'rôdeur'].includes(c)) return 10;
  if (['barbarian', 'barbare'].includes(c)) return 12;
  return 8;
}


/**
 * Extrait la portée d'une arme ou d'un sort dans un extrait de texte descriptif et la convertit en cases (par intervalles de 5ft).
 *
 * @param text - Le texte brut de l'action ou du sort où chercher.
 * @returns Le nombre de cases équivalent sur une grille (1 case minimum, qui équivaut à 5ft).
 */
export function extractRangeInCases(text: string): number {
  if (!text) return 1; // Mêlée par défaut (1 case = 5ft)

  const distanceMatch = text.match(/(\d+)(?:-|\s)?(?:foot|ft|feet|mètres|m\b)/i);
  if (distanceMatch) {
    const val = parseInt(distanceMatch[1], 10);
    return Math.max(1, Math.floor(val / 5));
  }

  const keywordMatch = text.match(/(?:reach|range|portée|distance)\s*(\d+)(?!\s*(?:st|nd|rd|th))/i);
  if (keywordMatch) {
    const val = parseInt(keywordMatch[1], 10);
    return Math.max(1, Math.floor(val / 5));
  }

  return 1;
}


/**
 * Vérifie dans un bloc descriptif si une attaque cible une zone (AoE).
 *
 * @param text - Le texte à analyser.
 * @returns Vrai si l'action implique une sphère, cône, ligne, etc., faux sinon.
 */
export function isAoEAttack(text: string): boolean {
  if (!text) return false;
  return /(sphere|cone|cube|line|radius|each creature|chaque créature|sphère|cône|ligne|rayon)/i.test(text);
}


/**
 * Calcule la distance exacte sur une grille en utilisant la distance de Manhattan (Losange).
 *
 * @param tokenA - Les coordonnées cartésiennes de la première entité { x, y }.
 * @param tokenB - Les coordonnées cartésiennes de la deuxième entité { x, y }.
 * @returns La distance correspondante en cases, ou null si une entité manque.
 */
export function calculateDistance(tokenA: { x: number, y: number } | null | undefined, tokenB: { x: number, y: number } | null | undefined): number | null {
  if (!tokenA || !tokenB) return null;
  return Math.abs(tokenA.x - tokenB.x) + Math.abs(tokenA.y - tokenB.y);
}