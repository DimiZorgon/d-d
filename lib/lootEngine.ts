import { supabase } from "./supabaseClient";

// Petite fonction pour lancer des dés (ex: 3d6)
const rollLootDice = (count: number, sides: number) => {
  let total = 0;
  for (let i = 0; i < count; i++) total += Math.floor(Math.random() * sides) + 1;
  return total;
};

export const generateLoot = async (crValue: string | number | undefined) => {
  // 1. Conversion du CR en nombre (gère les fractions comme "1/4")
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

  // 2. Génération de la monnaie (Règles officielles D&D 5e)
  const d100 = rollLootDice(1, 100);
  const currency = { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 };

  if (cr <= 4) {
    if (d100 <= 30) currency.pc = rollLootDice(5, 6);
    else if (d100 <= 60) currency.pa = rollLootDice(4, 6);
    else if (d100 <= 70) currency.pe = rollLootDice(3, 6);
    else if (d100 <= 95) currency.po = rollLootDice(3, 6);
    else currency.pp = rollLootDice(1, 6);
  } else if (cr <= 10) {
    if (d100 <= 30) { currency.pc = rollLootDice(4, 6) * 100; currency.pe = rollLootDice(1, 6) * 10; }
    else if (d100 <= 60) { currency.pa = rollLootDice(6, 6) * 10; currency.po = rollLootDice(2, 6) * 10; }
    else if (d100 <= 70) { currency.pe = rollLootDice(3, 6) * 10; currency.po = rollLootDice(2, 6) * 10; }
    else if (d100 <= 95) { currency.po = rollLootDice(4, 6) * 10; }
    else { currency.po = rollLootDice(2, 6) * 10; currency.pp = rollLootDice(3, 6); }
  } else if (cr <= 16) {
    if (d100 <= 20) { currency.pa = rollLootDice(4, 6) * 100; currency.po = rollLootDice(1, 6) * 100; }
    else if (d100 <= 35) { currency.pe = rollLootDice(1, 6) * 100; currency.po = rollLootDice(1, 6) * 100; }
    else if (d100 <= 75) { currency.po = rollLootDice(2, 6) * 100; currency.pp = rollLootDice(1, 6) * 10; }
    else { currency.po = rollLootDice(2, 6) * 100; currency.pp = rollLootDice(2, 6) * 10; }
  } else {
    // CR 17 et + (Dragons anciens, etc.)
    if (d100 <= 15) { currency.pe = rollLootDice(2, 6) * 1000; currency.po = rollLootDice(8, 6) * 100; }
    else if (d100 <= 55) { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(1, 6) * 100; }
    else { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(2, 6) * 100; }
  }

  // 3. Génération d'Objet (10% de chance de drop un objet du Compendium)
  let itemDrop = null;
  const itemRoll = rollLootDice(1, 100);
  if (itemRoll <= 10) { // 10% de chance
    // Petite astuce pour prendre un objet aléatoire sans charger toute la BDD :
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