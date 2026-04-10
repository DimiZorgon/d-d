// C:\Users\noull\compagnon d-d\d-d\scripts\importData.mjs
import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';
import 'dotenv/config';

// 1. Initialisation de Supabase
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; // Utiliser le service_role pour contourner la RLS

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ Erreur : SUPABASE_URL et SUPABASE_ANON_KEY doivent être définis dans le fichier .env");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);
const API_BASE = 'https://www.dnd5eapi.co';

// Helper pour appeler l'API de D&D 5e
async function fetchAPI(endpoint) {
  try {
    const res = await fetch(`${API_BASE}${endpoint}`);
    if (!res.ok) throw new Error(`Erreur HTTP: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error(`Erreur lors de la récupération de ${endpoint}:`, err.message);
    return null;
  }
}

// Helper pour diviser les insertions en morceaux (batches) pour ne pas saturer la BDD
function chunkArray(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

// Helper pour vider une table
async function clearTable(tableName) {
  console.log(`🧹 Nettoyage de la table '${tableName}'...`);
  // Supabase requiert un filtre pour supprimer. On sélectionne tout ce qui n'a pas un UUID vide (donc tout).
  const { error } = await supabase.from(tableName).delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) console.error(`❌ Erreur lors du nettoyage de ${tableName}:`, error.message);
  else console.log(`✅ Table '${tableName}' vidée.`);
}

// --------------------------------------------------------------------------------
// FONCTIONS D'IMPORTATION
// --------------------------------------------------------------------------------

async function importClasses() {
  await clearTable('classes');
  console.log("📥 Importation des Classes...");
  const list = await fetchAPI('/api/classes');
  const dbData = [];

  for (const item of list.results) {
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      hit_die: data.hit_die,
      proficiencies: data.proficiencies,
      saving_throws: data.saving_throws,
      starting_equipment: data.starting_equipment
    });
  }

  const { error } = await supabase.from('classes').insert(dbData);
  if (error) console.error("❌ Erreur Classes:", error.message);
  else console.log(`✅ ${dbData.length} Classes importées !`);
}

async function importRaces() {
  await clearTable('races');
  console.log("📥 Importation des Races...");
  const list = await fetchAPI('/api/races');
  const dbData = [];

  for (const item of list.results) {
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      speed: data.speed,
      ability_bonuses: data.ability_bonuses,
      alignment: data.alignment,
      age: data.age,
      size: data.size,
      starting_proficiencies: data.starting_proficiencies,
      languages: data.languages,
      traits: data.traits,
      subraces: data.subraces
    });
  }

  const { error } = await supabase.from('races').insert(dbData);
  if (error) console.error("❌ Erreur Races:", error.message);
  else console.log(`✅ ${dbData.length} Races importées !`);
}

async function importFeatures() {
  await clearTable('features');
  console.log("📥 Importation des Traits (Features) [Ceci peut prendre du temps]...");
  const list = await fetchAPI('/api/features');
  const dbData = [];

  for (const [idx, item] of list.results.entries()) {
    process.stdout.write(`\rTraitement : ${idx + 1}/${list.count}`);
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      level: data.level || null,
      class_name: data.class?.name || null,
      description: data.desc || [], // ARRAY
      prerequisites: data.prerequisites || []
    });
  }
  console.log(""); // Nouvelle ligne

  const chunks = chunkArray(dbData, 100);
  for (const chunk of chunks) {
    const { error } = await supabase.from('features').insert(chunk);
    if (error) console.error("❌ Erreur Features:", error.message);
  }
  console.log(`✅ ${dbData.length} Traits importés !`);
}

async function importSpells() {
  await clearTable('spells');
  console.log("📥 Importation des Sorts...");
  const list = await fetchAPI('/api/spells');
  const dbData = [];

  for (const [idx, item] of list.results.entries()) {
    process.stdout.write(`\rTraitement : ${idx + 1}/${list.count}`);
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      level: data.level,
      school: data.school?.name,
      casting_time: data.casting_time,
      range: data.range,
      components: data.components,
      duration: data.duration,
      description: data.desc || [], // ARRAY
      higher_level: data.higher_level || [], // ARRAY
      damage: data.damage || null,
      concentration: data.concentration || false,
      classes: data.classes?.map(c => c.name) || [] // JSONB (Liste de strings)
    });
  }
  console.log("");

  const chunks = chunkArray(dbData, 100);
  for (const chunk of chunks) {
    const { error } = await supabase.from('spells').insert(chunk);
    if (error) console.error("❌ Erreur Spells:", error.message);
  }
  console.log(`✅ ${dbData.length} Sorts importés !`);
}

async function importMonsters() {
  await clearTable('monsters');
  console.log("📥 Importation des Monstres...");
  const list = await fetchAPI('/api/monsters');
  const dbData = [];

  for (const [idx, item] of list.results.entries()) {
    process.stdout.write(`\rTraitement : ${idx + 1}/${list.count}`);
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      size: data.size,
      type: data.type,
      alignment: data.alignment,
      armor_class: data.armor_class,
      hit_points: data.hit_points,
      hit_dice: data.hit_dice,
      speed: data.speed,
      stats: {
        str: data.strength,
        dex: data.dexterity,
        con: data.constitution,
        int: data.intelligence,
        wis: data.wisdom,
        cha: data.charisma
      },
      proficiencies: data.proficiencies,
      damage_vulnerabilities: data.damage_vulnerabilities || [], // ARRAY
      damage_resistances: data.damage_resistances || [], // ARRAY
      damage_immunities: data.damage_immunities || [], // ARRAY
      condition_immunities: data.condition_immunities || [], // JSONB
      senses: data.senses,
      languages: data.languages || "Aucune",
      challenge_rating: data.challenge_rating,
      xp: data.xp,
      special_abilities: data.special_abilities || [],
      actions: data.actions || [],
      legendary_actions: data.legendary_actions || []
    });
  }
  console.log("");

  const chunks = chunkArray(dbData, 50); // Plus petits chunks car les monstres ont beaucoup de données
  for (const chunk of chunks) {
    const { error } = await supabase.from('monsters').insert(chunk);
    if (error) console.error("❌ Erreur Monsters:", error.message);
  }
  console.log(`✅ ${dbData.length} Monstres importés !`);
}

async function importItems() {
  await clearTable('items');
  console.log("📥 Importation des Objets (Équipement + Magiques)...");
  
  const equipmentList = await fetchAPI('/api/equipment');
  const magicItemsList = await fetchAPI('/api/magic-items');
  
  const allItems = [...equipmentList.results, ...magicItemsList.results];
  const dbData = [];

  for (const [idx, item] of allItems.entries()) {
    process.stdout.write(`\rTraitement : ${idx + 1}/${allItems.length}`);
    const data = await fetchAPI(item.url);
    if (!data) continue;

    dbData.push({
      index: data.index,
      name: data.name,
      equipment_category: data.equipment_category || null,
      weight: data.weight || null,
      cost: data.cost || null,
      damage: data.damage || null,
      properties: data.properties || [],
      description: data.desc || [] // ARRAY
    });
  }
  console.log("");

  const chunks = chunkArray(dbData, 100);
  for (const chunk of chunks) {
    const { error } = await supabase.from('items').insert(chunk);
    if (error) console.error("❌ Erreur Items:", error.message);
  }
  console.log(`✅ ${dbData.length} Objets importés !`);
}

// --------------------------------------------------------------------------------
// EXECUTION PRINCIPALE
// --------------------------------------------------------------------------------

async function run() {
  console.log("🚀 Lancement de la migration depuis l'API D&D 5e vers Supabase...\n");
  
  // Attention à l'ordre, ici aucune contrainte de clés étrangères n'empêche de vider.
  await importClasses();
  await importRaces();
  await importFeatures();
  await importSpells();
  await importItems();
  await importMonsters();

  console.log("\n🎉 IMPORTATION TERMINEE AVEC SUCCES ! Ton compendium est prêt.");
}

run();