/**
 * @file dndMath.ts
 * Fonctions utilitaires simulant les mathématiques et jets de dés du système de D&D.
 */

export function calculateModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function calculateProficiencyBonus(level: number): number {
  if (level < 1) return 2;
  if (level > 20) return 6;
  return Math.ceil(level / 4) + 1;
}

export function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

export function calculatePassivePerception(wisModifier: number, isProficient: boolean, proficiencyBonus: number): number {
  return 10 + wisModifier + (isProficient ? proficiencyBonus : 0);
}

export type RollCondition = 'normal' | 'avantage' | 'desavantage';

export function rollD20Condition(condition: RollCondition): { baseRoll: number, logDetail: string } {
  const r1 = rollDice(20);
  if (condition === 'normal') return { baseRoll: r1, logDetail: `${r1}` };
  const r2 = rollDice(20);
  if (condition === 'avantage') {
    const best = Math.max(r1, r2);
    return { baseRoll: best, logDetail: `[${r1}, ${r2}] -> on garde ${best}` };
  } else {
    const worst = Math.min(r1, r2);
    return { baseRoll: worst, logDetail: `[${r1}, ${r2}] -> on garde ${worst}` };
  }
}

export function calculateArmorClass(dexScore: number, equippedItems: any[]): number {
  const dexMod = calculateModifier(dexScore);
  let baseAC = 10; let dexBonus = dexMod; let shieldBonus = 0;
  const armor = equippedItems.find(i => {
    const isArmor = i.equipmentCategory === 'armor' || i.data?.equipment_category?.name === 'Armor' || i.data?.equipment_category?.index === 'armor' || i.data?.armor_category;
    const isNotShield = i.armorCategory !== 'Shield' && i.data?.armor_category !== 'Shield';
    return isArmor && isNotShield;
  });
  const shield = equippedItems.find(i => i.armorCategory === 'Shield' || i.data?.armor_category === 'Shield' || i.name?.toLowerCase().includes('shield') || i.name?.toLowerCase().includes('bouclier'));

  if (armor) {
    const acData = armor.data?.armor_class || armor.armorClass;
    if (acData && acData.base !== undefined) {
      baseAC = acData.base;
      if (acData.dex_bonus) { dexBonus = (acData.max_bonus !== null && acData.max_bonus !== undefined) ? Math.min(dexMod, acData.max_bonus) : dexMod; } 
      else { dexBonus = 0; }
    }
  }
  if (shield) shieldBonus = 2;
  return baseAC + dexBonus + shieldBonus;
}

export function roll4d6DropLowest(): { total: number, rolls: number[] } {
  const rolls = [rollDice(6), rollDice(6), rollDice(6), rollDice(6)];
  const sorted = [...rolls].sort((a, b) => a - b);
  return { total: sorted[1] + sorted[2] + sorted[3], rolls };
}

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

  // ⚠️ CORRECTION : La VRAIE table de D&D 5e pour les Paladins et Rôdeurs
  if (halfCasters.includes(c)) {
    const hcSlots: Record<number, number>[] = [
      {}, {}, // Niv 0-1
      { 1: 2 }, { 1: 3 }, { 1: 3 }, // Niv 2-4
      { 1: 4, 2: 2 }, { 1: 4, 2: 2 }, { 1: 4, 2: 3 }, { 1: 4, 2: 3 }, // Niv 5-8
      { 1: 4, 2: 3, 3: 2 }, { 1: 4, 2: 3, 3: 2 }, { 1: 4, 2: 3, 3: 3 }, { 1: 4, 2: 3, 3: 3 }, // Niv 9-12
      { 1: 4, 2: 3, 3: 3, 4: 1 }, { 1: 4, 2: 3, 3: 3, 4: 1 }, { 1: 4, 2: 3, 3: 3, 4: 2 }, { 1: 4, 2: 3, 3: 3, 4: 2 }, // Niv 13-16
      { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }  // Niv 17-20
    ];
    return hcSlots[Math.min(20, Math.max(0, level))];
  }

  if (fullCasters.includes(c)) {
    const slotsTable: Record<number, number>[] = [
      {}, // 0
      { 1: 2 }, { 1: 3 }, { 1: 4, 2: 2 }, { 1: 4, 2: 3 }, { 1: 4, 2: 3, 3: 2 }, // 1-5
      { 1: 4, 2: 3, 3: 3 }, { 1: 4, 2: 3, 3: 3, 4: 1 }, { 1: 4, 2: 3, 3: 3, 4: 2 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, // 6-10
      { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 }, // 11-13
      { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 }, // 14-16
      { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 }, // 17-18
      { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 }, { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 }  // 19-20
    ];
    return slotsTable[Math.min(20, Math.max(0, level))];
  }

  return {};
}

export function getHitDieType(className: string): number {
  if (!className) return 8;
  const c = className.toLowerCase();
  if (['wizard', 'sorcerer', 'magicien', 'ensorceleur', 'mage', 'sorcier'].includes(c)) return 6;
  if (['fighter', 'paladin', 'ranger', 'guerrier', 'rôdeur'].includes(c)) return 10;
  if (['barbarian', 'barbare'].includes(c)) return 12;
  return 8;
}

export function extractRangeInCases(text: string): number {
  if (!text) return 1;
  const distanceMatch = text.match(/(\d+)(?:-|\s)?(?:foot|ft|feet|mètres|m\b)/i);
  if (distanceMatch) return Math.max(1, Math.floor(parseInt(distanceMatch[1], 10) / 5));
  const keywordMatch = text.match(/(?:reach|range|portée|distance)\s*(\d+)(?!\s*(?:st|nd|rd|th))/i);
  if (keywordMatch) return Math.max(1, Math.floor(parseInt(keywordMatch[1], 10) / 5));
  return 1;
}

export function isAoEAttack(text: string): boolean {
  if (!text) return false;
  return /(sphere|cone|cube|line|radius|each creature|chaque créature|sphère|cône|ligne|rayon)/i.test(text);
}

/**
 * Calcule la distance entre deux jetons sur une grille (méthode de Chebyshev : 1 case = 1.5m).
 * @param tokenA - Premier jeton.
 * @param tokenB - Second jeton.
 * @returns Distance en cases, ou null si l'un des jetons est manquant.
 */
export function calculateDistance(tokenA: { x: number, y: number } | null | undefined, tokenB: { x: number, y: number } | null | undefined): number | null {
  if (!tokenA || !tokenB) return null;
  // Utilisation de la distance de Chebyshev pour coller au système de cases D&D
  return Math.max(Math.abs(tokenA.x - tokenB.x), Math.abs(tokenA.y - tokenB.y));
}

export function getScaledDamage(spell: any, charLevel: number, slotLevel: number): string | null {
  const data = spell.data || spell;
  if (!data.damage) return null;
  if (data.level === 0 && data.damage.damage_at_character_level) {
    const scaling = data.damage.damage_at_character_level;
    const levels = Object.keys(scaling).map(Number).sort((a, b) => b - a);
    for (const lvl of levels) {
      if (charLevel >= lvl) return scaling[lvl];
    }
  }
  if (data.damage.damage_at_slot_level) {
    const scaling = data.damage.damage_at_slot_level;
    return scaling[slotLevel] || scaling[data.level] || null;
  }
  return data.damage.damage_dice || null;
}

export function getScaledHealing(spell: any, charLevel: number, slotLevel: number): string | null {
  const data = spell.data || spell;
  
  if (data.heal_at_slot_level) {
    return data.heal_at_slot_level[slotLevel] || data.heal_at_slot_level[data.level] || null;
  }
  if (data.heal_at_character_level) {
    const levels = Object.keys(data.heal_at_character_level).map(Number).sort((a, b) => b - a);
    for (const lvl of levels) {
      if (charLevel >= lvl) return data.heal_at_character_level[lvl];
    }
  }
  return null;
}

/**
 * Calcule la vitesse effective en pieds en appliquant le multiplicateur de conditions.
 * @param baseSpeedFt - Vitesse de base en pieds (ex: 30).
 * @param speedMultiplier - Multiplicateur issu de conditionEngine (1, 0.5, 2, 0...).
 * @returns Vitesse effective en pieds.
 */
export function calculateEffectiveSpeed(baseSpeedFt: number, speedMultiplier: number): number {
  return Math.floor(baseSpeedFt * speedMultiplier);
}

/**
 * Convertit des pieds en mètres (arrondi au demi-mètre le plus proche).
 * @param ft - Distance en pieds.
 * @returns Distance en mètres (1 case = 5ft = 1.5m).
 */
export function ftToMeters(ft: number): string {
  const m = ft * 0.3;
  // Arrondi au 0.5 le plus proche pour coller aux valeurs D&D
  const rounded = Math.round(m * 2) / 2;
  return rounded % 1 === 0 ? `${rounded}m` : `${rounded}m`;
}