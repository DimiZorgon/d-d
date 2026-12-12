import { expect, test } from '@playwright/test';
import {
  getAttackMissDamageMultiplier,
  getSaveDamageMultiplier,
  getSleepHpPoolFormula,
  getSpellResolutionKind,
  isSleepImmune,
  isSelfRange,
  resolveSpellArea,
  selectSleepTargets,
} from '../lib/spellRules';

test('utilise les métadonnées SRD pour distinguer attaque, sauvegarde et projectile automatique', () => {
  expect(getSpellResolutionKind({
    index: 'acid-arrow',
    attack_type: 'ranged',
    damage: { damage_at_slot_level: { 2: '4d4' } },
  })).toBe('attack');
  expect(getSpellResolutionKind({
    index: 'fireball',
    dc: { dc_success: 'half' },
    damage: { damage_at_slot_level: { 3: '8d6' } },
  })).toBe('saving-throw');
  expect(getSpellResolutionKind({
    index: 'magic-missile',
    damage: { damage_at_slot_level: { 1: '1d4+1' } },
  })).toBe('automatic-damage');
  expect(getSpellResolutionKind({
    index: 'scorching-ray',
    desc: ['Make a ranged spell attack for each ray.'],
    damage: { damage_at_slot_level: { 2: '2d6' } },
  })).toBe('attack');
  expect(getSpellResolutionKind({
    index: 'flaming-sphere',
    damage: { damage_at_slot_level: { 2: '2d6' } },
  })).toBe('utility');
});

test('applique les dégâts complets, réduits de moitié ou annulés selon la sauvegarde', () => {
  expect(getSaveDamageMultiplier(false, 'half')).toBe(1);
  expect(getSaveDamageMultiplier(true, 'half')).toBe(0.5);
  expect(getSaveDamageMultiplier(true, 'none')).toBe(0);
});

test('applique les dégâts initiaux réduits d’Acid Arrow en cas d’échec', () => {
  expect(getAttackMissDamageMultiplier('acid-arrow')).toBe(0.5);
  expect(getAttackMissDamageMultiplier('guiding-bolt')).toBe(0);
});

test('utilise la zone SRD et repère les sorts à portée personnelle', () => {
  expect(resolveSpellArea({
    area_of_effect: { type: 'sphere', size: 20 },
  }, '')).toEqual({ type: 'sphere', sizeCases: 4 });
  expect(resolveSpellArea({}, 'A 20-foot radius sphere')).toEqual({
    type: 'circle',
    sizeCases: 4,
  });
  expect(resolveSpellArea({}, 'An enormous sphere')).toBeNull();
  expect(isSelfRange('Self (15-foot cone)')).toBe(true);
  expect(isSelfRange('30 feet')).toBe(false);
});

test('traite Sommeil comme un seuil de PV et non comme des dégâts', () => {
  expect(getSpellResolutionKind({
    index: 'sleep',
    damage: { damage_at_slot_level: { 1: '5d8' } },
  })).toBe('sleep');
  expect(getSleepHpPoolFormula(1)).toBe('5d8');
  expect(getSleepHpPoolFormula(3)).toBe('5d8+4d8');
  expect(isSleepImmune('undead', [], undefined)).toBe(true);
  expect(isSleepImmune('construct', [], undefined)).toBe(false);
  expect(isSleepImmune('humanoid', [{ index: 'charmed' }], undefined)).toBe(true);
  expect(isSleepImmune('humanoid', [], 'Elf')).toBe(true);
  expect([...selectSleepTargets([
    { id: 'strong', hitPoints: 8 },
    { id: 'weak', hitPoints: 4 },
    { id: 'immune', hitPoints: 2, immune: true },
  ], 6)]).toEqual(['weak']);
});
