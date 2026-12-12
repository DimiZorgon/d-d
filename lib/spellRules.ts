export interface SpellCatalogData {
  name?: string;
  index?: string;
  level?: number;
  range?: string;
  desc?: string | string[];
  concentration?: boolean;
  attack_type?: string;
  damage?: {
    damage_type?: { index?: string; name?: string };
    damage_at_slot_level?: Record<string, string>;
    damage_at_character_level?: Record<string, string>;
    damage_dice?: string;
  };
  dc?: {
    dc_type?: { index?: string; name?: string };
    dc_success?: string;
  };
  area_of_effect?: {
    size: number;
    type: string;
  };
  heal_at_slot_level?: Record<string, string>;
  heal_at_character_level?: Record<string, string>;
}

export type SpellResolutionKind =
  | 'sleep'
  | 'healing'
  | 'attack'
  | 'saving-throw'
  | 'automatic-damage'
  | 'utility';

export interface SleepCandidate {
  id: string;
  hitPoints: number;
  immune?: boolean;
}

export interface ResolvedSpellArea {
  type: string;
  sizeCases: number;
}

function valueToText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(valueToText).join(' ');
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return [record.index, record.name].map(valueToText).join(' ');
  }
  return '';
}

export function getSpellResolutionKind(spell: SpellCatalogData): SpellResolutionKind {
  if (spell.index === 'sleep') return 'sleep';
  if (spell.heal_at_slot_level || spell.heal_at_character_level) return 'healing';
  const description = Array.isArray(spell.desc) ? spell.desc.join(' ') : spell.desc || '';
  if (spell.damage && (
    spell.attack_type ||
    /\bmake a (?:ranged|melee) spell attack\b/i.test(description)
  )) return 'attack';
  if (spell.dc) return 'saving-throw';
  if (spell.index === 'magic-missile') return 'automatic-damage';
  return 'utility';
}

export function isSelfRange(range: string): boolean {
  return /^self(?:\b|\s|\()/i.test(range);
}

export function resolveSpellArea(
  spell: SpellCatalogData,
  description: string
): ResolvedSpellArea | null {
  if (spell.area_of_effect && Number.isFinite(spell.area_of_effect.size) && spell.area_of_effect.size > 0) {
    return {
      type: spell.area_of_effect.type.toLowerCase(),
      sizeCases: Math.max(1, Math.ceil(spell.area_of_effect.size / 5)),
    };
  }

  const shapeMatch = description.match(/(sphere|sphère|cone|cône|cylinder|cylindre|line|ligne|radius|cube|zone|cercle|rayon)/i);
  if (!shapeMatch || shapeMatch.index === undefined) return null;

  const beforeShape = description.slice(0, shapeMatch.index);
  const sizeMatch = beforeShape.match(/(\d+)(?:-|\s)?(foot|ft|feet|mètres?|m)(?:[-\s](?:radius|rayon|of))?\s*$/i);
  if (!sizeMatch) return null;
  let size = parseInt(sizeMatch[1], 10);
  if (sizeMatch?.[2].toLowerCase().startsWith('m')) size = Math.round(size * 3.28);

  const type = ({
    'sphère': 'sphere',
    'cône': 'cone',
    'cylindre': 'cylinder',
    'ligne': 'line',
    radius: 'circle',
    cercle: 'circle',
    rayon: 'circle',
  } as Record<string, string>)[shapeMatch[1].toLowerCase()] || shapeMatch[1].toLowerCase();
  return { type, sizeCases: Math.max(1, Math.ceil(size / 5)) };
}

export function getSaveDamageMultiplier(
  saved: boolean,
  successEffect: string | undefined
): 0 | 0.5 | 1 {
  if (!saved) return 1;
  return successEffect?.toLowerCase().includes('half') ? 0.5 : 0;
}

export function getAttackMissDamageMultiplier(spellIndex: string): 0 | 0.5 {
  return spellIndex === 'acid-arrow' ? 0.5 : 0;
}

export function getSleepHpPoolFormula(slotLevel: number): string {
  const extraDice = Math.max(0, Math.floor(slotLevel) - 1) * 2;
  return extraDice > 0 ? `5d8+${extraDice}d8` : '5d8';
}

export function isSleepImmune(
  creatureType: unknown,
  conditionImmunities: unknown,
  race: unknown
): boolean {
  return /undead/i.test(valueToText(creatureType))
    || /elf/i.test(valueToText(race))
    || /charmed/i.test(valueToText(conditionImmunities));
}

export function selectSleepTargets(
  candidates: SleepCandidate[],
  hpPool: number
): Set<string> {
  const affected = new Set<string>();
  let remainingHp = hpPool;
  const eligible = candidates
    .filter((candidate) => !candidate.immune && candidate.hitPoints > 0)
    .sort((a, b) => a.hitPoints - b.hitPoints);

  for (const candidate of eligible) {
    if (candidate.hitPoints > remainingHp) break;
    affected.add(candidate.id);
    remainingHp -= candidate.hitPoints;
  }

  return affected;
}
