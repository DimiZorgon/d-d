import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const API_BASE = 'https://www.dnd5eapi.co';

async function importClasses() {
  console.log("🛡️ Début de l'importation des Classes...");
  
  try {
    const res = await fetch(`${API_BASE}/api/classes`);
    const data = await res.json();
    console.log(`${data.count} classes trouvées. Entraînement en cours...`);

    for (const item of data.results) {
      const detailRes = await fetch(`${API_BASE}${item.url}`);
      const d = await detailRes.json();

      const { error } = await supabase.from('classes').upsert({
        index: d.index,
        name: d.name,
        hit_die: d.hit_die,
        proficiencies: d.proficiencies,
        saving_throws: d.saving_throws,
        starting_equipment: d.starting_equipment
      });

      if (error) {
        console.error(`❌ Erreur pour ${d.name}:`, error.message);
      } else {
        console.log(`✅ Classe ${d.name} ajoutée !`);
      }
    }
    console.log("🎉 Toutes les classes sont prêtes dans ta base de données !");
  } catch (err) {
    console.error("💥 Échec de l'importation :", err);
  }
}

importClasses();