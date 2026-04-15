import TOKEN_INDEX from "./token_index.json";
import { supabase } from "./supabaseClient"; // Import de ton client Supabase

// Fonction de hachage pour que le même nom/ID donne toujours la même image
const hashString = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  return Math.abs(hash);
};

export const getTokenImage = (name: string, id: string = "default", isMonster: boolean = true) => {
  if (!name) return null;

  const searchBase = name.toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/'/g, '_')
    .replace(/-/g, '_');

  // 1. Recherche : Nom exact OU commence par nom_
  const matches = (TOKEN_INDEX as string[]).filter((t: string) => 
    t === `${searchBase}.json` || // au cas où
    t === `${searchBase}.png` || 
    t.startsWith(`${searchBase}_`)
  );

  if (matches.length > 0) {
    // 2. Sélection aléatoire fixe basée sur l'ID (ou le nom si pas d'ID)
    const seed = id !== "default" ? id : name;
    const variantIndex = hashString(seed) % matches.length;
    const fileName = matches[variantIndex];
    
    // 3. On génère l'URL directement depuis Supabase !
    // (Note : Si ton bucket s'appelle "tokens" avec un 's', modifie le mot ci-dessous)
    const { data } = supabase.storage.from('token').getPublicUrl(fileName);
    
    return data.publicUrl;
  }

  return null;
};