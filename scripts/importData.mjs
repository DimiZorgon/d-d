import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const API_BASE = 'https://www.dnd5eapi.co';

async function fetchAndInsert(endpoint, tableName, mapDataFn) {
  console.log(`\n📚 Importation de : ${tableName}...`);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`);
    const data = await res.json();
    console.log(`${data.count} éléments trouvés.`);

    for (const item of data.results) {
      const detailRes = await fetch(`${API_BASE}${item.url}`);
      const d = await detailRes.json();
      const formattedData = mapDataFn(d);
      const { error } = await supabase.from(tableName).upsert(formattedData);
      
      if (error) console.error(`❌ Erreur ${d.name}:`, error.message);
      else console.log(`✅ ${d.name} ok`);
    }
    console.log(`🎉 ${tableName} terminé !`);
  } catch (err) {
    console.error(`💥 Échec ${tableName}:`, err);
  }
}

async function runFullImport() {
  console.log("🚀 Lancement de l'importation TOTALE du SRD...");

  // 1. Races
  await fetchAndInsert('/api/races', 'races', (r) => ({
    index: r.index, name: r.name, speed: r.speed, ability_bonuses: r.ability_bonuses,
    alignment: r.alignment, age: r.age, size: r.size,
    starting_proficiencies: r.starting_proficiencies, languages: r.languages,
    traits: r.traits, subraces: r.subraces
  }));

  // 2. Capacités de classes (Features)
  await fetchAndInsert('/api/features', 'features', (f) => ({
    index: f.index, name: f.name, level: f.level, class_name: f.class?.name,
    description: f.desc, prerequisites: f.prerequisites
  }));

  // 3. Monstres (Bestiaire)
  await fetchAndInsert('/api/monsters', 'monsters', (m) => ({
    index: m.index, name: m.name, size: m.size, type: m.type, alignment: m.alignment,
    armor_class: m.armor_class, hit_points: m.hit_points, hit_dice: m.hit_dice,
    speed: m.speed, stats: { str: m.strength, dex: m.dexterity, con: m.constitution, int: m.intelligence, wis: m.wisdom, cha: m.charisma },
    proficiencies: m.proficiencies, damage_vulnerabilities: m.damage_vulnerabilities,
    damage_resistances: m.damage_resistances, damage_immunities: m.damage_immunities,
    condition_immunities: m.condition_immunities, senses: m.senses, languages: m.languages,
    challenge_rating: m.challenge_rating, xp: m.xp, special_abilities: m.special_abilities,
    actions: m.actions, legendary_actions: m.legendary_actions
  }));

  console.log("\n🧙‍♂️ FÉLICITATIONS ! Ton compendium est complet.");
}

runFullImport();