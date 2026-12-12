import { expect, test } from '@playwright/test';
import {
  calculateArmorClass,
  calculateDistance,
  calculateMaxSpellSlots,
  calculateModifier,
  calculatePassivePerception,
  calculateProficiencyBonus,
  extractRangeInCases,
  ftToMeters,
  getWeaponAttackAbility,
  getWeaponAttackProfile,
  isAoEAttack,
  roll4d6DropLowest,
  rollD20Condition,
} from '../lib/dndMath';

test('calcule les modificateurs et bonus', () => {
  expect(calculateModifier(10)).toBe(0);
  expect(calculateModifier(8)).toBe(-1);
  expect(calculateProficiencyBonus(1)).toBe(2);
  expect(calculateProficiencyBonus(20)).toBe(6);
  expect(calculatePassivePerception(3, true, 2)).toBe(15);
});

test('garde les bonnes règles de jet de statistiques', () => {
  const roll = roll4d6DropLowest();

  expect(roll.rolls).toHaveLength(4);
  expect(roll.total).toBeGreaterThanOrEqual(3);
  expect(roll.total).toBeLessThanOrEqual(18);
});

test('applique l’avantage et le désavantage', () => {
  const advantage = rollD20Condition('avantage');
  const disadvantage = rollD20Condition('desavantage');

  expect(advantage.baseRoll).toBeGreaterThanOrEqual(1);
  expect(advantage.baseRoll).toBeLessThanOrEqual(20);
  expect(disadvantage.baseRoll).toBeGreaterThanOrEqual(1);
  expect(disadvantage.baseRoll).toBeLessThanOrEqual(20);
});

test('calcule une classe d’armure simple', () => {
  expect(calculateArmorClass(14, [])).toBe(12);
  expect(
    calculateArmorClass(14, [
      { armorCategory: 'Shield', name: 'Bouclier' },
    ])
  ).toBe(14);
});

test('convertit les pieds en mètres', () => {
  expect(ftToMeters(30)).toBe('9m');
  expect(ftToMeters(5)).toBe('1.5m');
});

test('convertit les portées métriques et impériales en cases', () => {
  expect(extractRangeInCases('30 feet')).toBe(6);
  expect(extractRangeInCases('18 m')).toBe(12);
  expect(extractRangeInCases('15 meters')).toBe(10);
  expect(extractRangeInCases('Portée 30/120 ft.')).toBe(6);
  expect(extractRangeInCases('Touch')).toBe(1);
});

test('mesure la distance en cases selon la diagonale D&D', () => {
  expect(calculateDistance({ x: 2, y: 3 }, { x: 5, y: 1 })).toBe(3);
  expect(calculateDistance(undefined, { x: 5, y: 1 })).toBeNull();
});

test('calcule la portée et la caractéristique des armes lancées', () => {
  const javelin = getWeaponAttackProfile({
    data: {
      weapon_range: 'Melee',
      range: { normal: 30, long: 120 },
      properties: [{ index: 'thrown', name: 'Thrown' }],
    },
  });

  expect(javelin).toMatchObject({
    isThrown: true,
    isRangedAttack: true,
    normalRangeCases: 6,
    longRangeCases: 24,
  });
  expect(getWeaponAttackAbility(javelin, 14, 18)).toBe('str');
  expect(isAoEAttack('Javelin, thrown weapon attack, range 30/120 ft.')).toBe(false);
  expect(isAoEAttack('Zone: sphere de 20 ft.')).toBe(true);

  const describedJavelin = getWeaponAttackProfile({
    description: 'Arme lancée, portée 30/120 ft.',
  });
  expect(describedJavelin).toMatchObject({
    isThrown: true,
    normalRangeCases: 6,
    longRangeCases: 24,
  });
});

test('applique Dextérité aux armes à distance et à la finesse', () => {
  const bow = getWeaponAttackProfile({
    data: {
      weapon_range: 'Ranged',
      range: { normal: 80, long: 320 },
      properties: [{ index: 'ammunition', name: 'Ammunition' }],
    },
  });
  const dagger = getWeaponAttackProfile({
    data: {
      weapon_range: 'Melee',
      properties: [{ index: 'finesse', name: 'Finesse' }, { index: 'thrown', name: 'Thrown' }],
    },
  });
  const reachWeapon = getWeaponAttackProfile({
    data: { weapon_range: 'Melee', properties: [{ index: 'reach', name: 'Reach' }] },
  });

  expect(getWeaponAttackAbility(bow, 14, 12)).toBe('dex');
  expect(getWeaponAttackAbility(dagger, 10, 16)).toBe('dex');
  expect(reachWeapon.normalRangeCases).toBe(2);
});

test('calcule les emplacements d’un lanceur complet au niveau 1', () => {
  expect(calculateMaxSpellSlots('Mage', 1)).toEqual({ 1: 2 });
});
