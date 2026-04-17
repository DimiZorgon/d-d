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

  // 2. Génération de la monnaie ajustée pour plus de réalisme
  const d100 = rollLootDice(1, 100);
  const currency = { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 };

  if (cr < 1) { 
    // Monstres très faibles (Gobelins, Rats, Bandits de base : CR 0 à 1/2)
    // Surtout du cuivre et de l'argent. L'or est très rare.
    if (d100 <= 50) currency.pc = rollLootDice(2, 6); // 2d6 PC
    else if (d100 <= 85) currency.pa = rollLootDice(1, 6); // 1d6 PA
    else if (d100 <= 95) currency.po = 1; // 1 misérable PO
    else currency.po = rollLootDice(1, 4); // 1d4 PO (Le gros lot pour un gobelin)
  } 
  else if (cr <= 4) { 
    // Monstres bas niveau (Orcs, Bugbears, Chefs de bande : CR 1 à 4)
    if (d100 <= 30) currency.pc = rollLootDice(5, 6);
    else if (d100 <= 60) currency.pa = rollLootDice(4, 6);
    else if (d100 <= 70) currency.pe = rollLootDice(3, 6);
    else if (d100 <= 95) currency.po = rollLootDice(2, 6); // Nerfé (avant 3d6)
    else currency.pp = 1; // Nerfé (avant 1d6)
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
    // CR 17 et + (Dragons anciens, Liches, etc.)
    if (d100 <= 15) { currency.pe = rollLootDice(2, 6) * 1000; currency.po = rollLootDice(8, 6) * 100; }
    else if (d100 <= 55) { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(1, 6) * 100; }
    else { currency.po = rollLootDice(1, 6) * 1000; currency.pp = rollLootDice(2, 6) * 100; }
  }

  // 3. Génération d'Objet (Chance dynamique selon la difficulté)
  let itemDrop = null;
  const itemRoll = rollLootDice(1, 100);
  
  // Un gobelin a 2% de chance d'avoir un objet, un boss CR 5+ a 10%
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