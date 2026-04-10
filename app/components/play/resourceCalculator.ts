// app/components/play/resourceCalculator.ts
import { calculateModifier } from "../../../lib/dndMath";

export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short' | 'long';
}

export function calculateCharacterResources(
  charClass: string,
  level: number,
  stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number }
): ClassResource[] {
  const resources: ClassResource[] = [];
  const className = (charClass || "").toLowerCase();

  // 1. BARBARE : Rages (Recharge: Long)
  if (className.includes("barbare") || className.includes("barbarian")) {
    let rages = 2;
    if (level >= 3) rages = 3;
    if (level >= 6) rages = 4;
    if (level >= 12) rages = 5;
    if (level >= 17) rages = 6;
    if (level >= 20) rages = 99; // Illimité
    resources.push({ id: "rage", name: "Rages", current: rages, max: rages, recharge: 'long' });
  }

  // 2. GUERRIER : Second Souffle & Sursaut d'action (Recharge: Court)
  if (className.includes("guerrier") || className.includes("fighter")) {
    resources.push({ id: "second_wind", name: "Second Souffle", current: 1, max: 1, recharge: 'short' });
    if (level >= 2) {
      resources.push({ id: "action_surge", name: "Sursaut d'action", current: level >= 17 ? 2 : 1, max: level >= 17 ? 2 : 1, recharge: 'short' });
    }
  }

  // 3. MOINE : Ki (Recharge: Court)
  if ((className.includes("moine") || className.includes("monk")) && level >= 2) {
    resources.push({ id: "ki", name: "Points de Ki", current: level, max: level, recharge: 'short' });
  }

  // 4. PALADIN : Canalisation d'énergie & Imposition (Recharge hybride)
  if (className.includes("paladin")) {
    resources.push({ id: "lay_on_hands", name: "Imposition des mains (PV)", current: level * 5, max: level * 5, recharge: 'long' });
    if (level >= 3) {
      resources.push({ id: "channel_divinity", name: "Canalisation d'énergie", current: 1, max: 1, recharge: 'short' });
    }
  }

  // 5. CLERC : Canalisation d'énergie divine (Recharge: Court)
  if (className.includes("clerc") || className.includes("cleric")) {
    if (level >= 2) {
      let uses = 1;
      if (level >= 6) uses = 2;
      if (level >= 18) uses = 3;
      resources.push({ id: "channel_divinity", name: "Canalisation d'énergie", current: uses, max: uses, recharge: 'short' });
    }
  }

  // 6. BARDE : Inspiration Bardique (Recharge: Long, puis Court au nv 5)
  if (className.includes("barde") || className.includes("bard")) {
    const chaMod = Math.max(1, calculateModifier(stats.cha || 10));
    const rechargeType = level >= 5 ? 'short' : 'long';
    resources.push({ id: "bardic_inspiration", name: "Inspiration Bardique", current: chaMod, max: chaMod, recharge: rechargeType });
  }

  // 7. DRUIDE : Forme Sauvage (Recharge: Court)
  if ((className.includes("druide") || className.includes("druid")) && level >= 2) {
    resources.push({ id: "wild_shape", name: "Forme Sauvage", current: 2, max: 2, recharge: 'short' });
  }

  // 8. ENSORCELEUR : Points de Sorcellerie (Recharge: Long)
  if ((className.includes("ensorceleur") || className.includes("sorcerer")) && level >= 2) {
    resources.push({ id: "sorcery_points", name: "Points de Sorcellerie", current: level, max: level, recharge: 'long' });
  }

  return resources;
}