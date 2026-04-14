const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

// ⚠️ À REMPLACER : Va chercher ces deux informations dans ton fichier .env.local
const SUPABASE_URL = 'https://bftlhnlxjmdvidvfkqrn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_aoVwMYYxVKlV8B9s28MYEA_ifMwmSmf';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function uploadData() {
  console.log("🚀 Lecture du fichier ultimate_srd_compendium.json...");
  
  try {
    const rawData = fs.readFileSync('ultimate_srd_compendium.json');
    const compendium = JSON.parse(rawData);

    console.log(`📦 ${compendium.length} éléments prêts à être envoyés.`);
    console.log("⏳ Envoi en cours (par paquets de 100 pour ne pas saturer le serveur)...");

    // On envoie les données par "lots" de 100
    const BATCH_SIZE = 100;
    for (let i = 0; i < compendium.length; i += BATCH_SIZE) {
      const batch = compendium.slice(i, i + BATCH_SIZE);

      const { error } = await supabase
        .from('srd_compendium')
        .insert(batch);

      if (error) {
        console.error(`❌ Erreur à l'élément ${i} :`, error.message);
        return; // On arrête tout si y'a une erreur
      }

      console.log(`✅ ${Math.min(i + BATCH_SIZE, compendium.length)} / ${compendium.length} envoyés...`);
    }

    console.log("\n🎉 INCROYABLE ! Toute ton encyclopédie D&D est en ligne sur Supabase !");

  } catch (error) {
    console.error("❌ Erreur générale :", error);
  }
}

uploadData();