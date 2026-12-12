/**
 * @file lootEngine.ts
 * Moteur de génération de butin basé sur le facteur de puissance (CR) et des tables de hasard.
 */
import { supabase } from "./supabaseClient";
import { calculateDistance } from "./dndMath";

export function isLootTargetInRange(
  playerToken: { x: number; y: number } | null | undefined,
  monsterToken: { x: number; y: number } | null | undefined
): boolean {
  const distance = calculateDistance(playerToken, monsterToken);
  return distance !== null && distance <= 1;
}

/**
 * Lance un nombre défini de dés avec un nombre de faces donné.
 *
 * @param count - Le nombre de dés à lancer.
 * @param sides - Le nombre de faces de chaque dé.
 * @returns La somme des résultats des dés.
 */
const rollLootDice = (count: number, sides: number) => {
  let total = 0;
  for (let i = 0; i < count; i++) total += Math.floor(Math.random() * sides) + 1;
  return total;
};

/**
 * Génère aléatoirement un butin (monnaie et objet) en fonction du Facteur de Puissance (CR).
 *
 * @param crValue - Le facteur de puissance de la créature vaincue (peut être une faction comme "1/4").
 * @returns Un objet contenant les monnaies générées et un potentiel objet lâché.
 */
export const generateLoot = async (crValue: string | number | undefined) => {
  let cr = 0;
  if (typeof crValue === 'string') {
    if (crValue.includes('/')) {
      const [num, den] = crValue.split('/');
      cr = parseInt(num) / parseInt(den);
    } else {
      cr = parseFloat(crValue);
    }
  } else if (typeof crValue === 'number') {
    cr = crValue;
  }
  if (isNaN(cr)) cr = 0;

  const d100 = rollLootDice(1, 100);
  const currency = { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 };

  if (cr < 1) { 
    if (d100 <= 50) currency.pc = rollLootDice(2, 6);
    else if (d100 <= 85) currency.pa = rollLootDice(1, 6);
    else if (d100 <= 95) currency.po = 1;
    else currency.po = rollLootDice(1, 4);
  } 
  else if (cr <= 4) { 
    if (d100 <= 30) currency.pc = rollLootDice(5, 6);
    else if (d100 <= 60) currency.pa = rollLootDice(4, 6);
    else if (d100 <= 70) currency.pe = rollLootDice(3, 6);
    else if (d100 <= 95) currency.po = rollLootDice(2, 6);
    else currency.pp = 1;
  } 
  else if (cr <= 10) {
    if (d100 <= 30) { currency.pc = rollLootDice(4, 6) * 100; currency.pe = rollLootDice(1, 6) * 10; }
    else if (d100 <= 60) { currency.pa = rollLootDice(6, 6) * 10; currency.po = rollLootDice(2, 6) * 10; }
    else if (d100 <= 70) { currency.pe = rollLootDice(3, 6) * 10; currency.po = rollLootDice(2, 6) * 10; }
    else if (d100 <= 95) { currency.po = rollLootDice(4, 6) * 10; }
    else { currency.po = rollLootDice(2, 6) * 10; currency.pp = rollLootDice(3, 6); }
  } 
  else if (cr <= 16) {
    if (d100 <= 20) { currency.pa = rollLootDice(4, 6) * 100; currency.po = rollLootDice(1, 6) * 100; }
    else if (d100 <= 35) { currency.pe = rollLootDice(1, 6) * 100; currency.po = rollLootDice(1, 6) * 100; }
    else if (d100 <= 75) { currency.po = rollLootDice(2, 6) * 100; currency.pp = rollLootDice(1, 6) * 10; }
    else { currency.po = rollLootDice(2, 6) * 100; currency.pp = rollLootDice(2, 6) * 10; }
  } 
  else {
    if (d100 <= 15) { currency.pe = rollLootDice(2, 6) * 1000; currency.po = rollLootDice(8, 6) * 100; }
    else if (d100 <= 55) { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(1, 6) * 100; }
    else { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(2, 6) * 100; }
  }

  let itemDrop = null;
  const itemRoll = rollLootDice(1, 100);
  
  const dropChance = cr < 1 ? 2 : cr <= 4 ? 5 : 10;

  if (itemRoll <= dropChance) { 
    const letters = "abcdefghijklmnoprstuw";
    const randomLetter = letters[Math.floor(Math.random() * letters.length)];
    
    const { data } = await supabase
      .from('srd_compendium')
      .select('*')
      .in('type', ['Equipment', 'Magic-Items', 'Weapons'])
      .ilike('name', `${randomLetter}%`)
      .limit(20);

    if (data && data.length > 0) {
      itemDrop = data[Math.floor(Math.random() * data.length)];
    }
  }

  return { currency, itemDrop };
};