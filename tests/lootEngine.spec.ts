import { expect, test } from '@playwright/test';
import { generateLoot, isLootTargetInRange } from '../lib/lootEngine';

test('n’autorise le butin que si les deux pions sont adjacents', () => {
  expect(isLootTargetInRange({ x: 1, y: 1 }, { x: 2, y: 2 })).toBe(true);
  expect(isLootTargetInRange({ x: 1, y: 1 }, { x: 3, y: 1 })).toBe(false);
  expect(isLootTargetInRange(undefined, { x: 1, y: 1 })).toBe(false);
  expect(isLootTargetInRange({ x: 1, y: 1 }, null)).toBe(false);
});

test('génère un butin de faible CR sans drop d’objet', async () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;

  try {
    const loot = await generateLoot('1/4');

    expect(loot.currency).toEqual({ pc: 0, pa: 4, pe: 0, po: 0, pp: 0 });
    expect(loot.itemDrop).toBeNull();
  } finally {
    Math.random = originalRandom;
  }
});
