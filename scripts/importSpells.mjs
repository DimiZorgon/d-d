import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

async function updateSpells() {
  console.log("Mise à jour des restrictions de classes pour les sorts...");
  const res = await fetch('https://www.dnd5eapi.co/api/spells');
  const data = await res.json();
  
  for (const item of data.results) {
    const dRes = await fetch(`https://www.dnd5eapi.co${item.url}`);
    const d = await dRes.json();
    
    // CORRECTION ICI : On vérifie si d.classes existe avant d'utiliser .map()
    const classNames = d.classes ? d.classes.map(c => c.name) : []; 
    
    await supabase.from('spells').update({ classes: classNames }).eq('index', d.index);
    console.log(`✅ ${d.name} lié aux classes : ${classNames.join(', ')}`);
  }
  console.log("🎉 Mise à jour terminée !");
}
updateSpells();