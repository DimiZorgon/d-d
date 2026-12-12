import { expect, test } from '@playwright/test';
import {
  calculateArmorClass,
  calculateModifier,
  calculatePassivePerception,
  calculateProficiencyBonus,
  ftToMeters,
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
