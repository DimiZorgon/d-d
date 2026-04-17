/**
 * @file tokenUtils.ts
 * Utilitaires pour la gestion et la récupération des images de tokens des entités.
 */
import TOKEN_INDEX from "./token_index.json";
import { supabase } from "./supabaseClient";

/**
 * Génère un hash numérique à partir d'une chaîne de caractères.
 * Cela permet de retourner toujours la même image pour un même nom ou identifiant.
 *
 * @param str - La chaîne de caractères à hacher.
 * @returns Le hash numérique correspondant.
 */
const hashString = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = Math.imul(31, hash) + str.charCodeAt(i) | 0;
  return Math.abs(hash);
};

/**
 * Récupère l'URL de l'image d'un token à partir de son nom et de son identifiant.
 * Effectue des correspondances de noms pour trouver l'image adéquate sur le bucket Supabase.
 *
 * @param name - Le nom de l'entité (ex: "Gobelin").
 * @param id - L'identifiant unique de l'entité.
 * @param isMonster - Indique si l'entité est un monstre.
 * @returns L'URL publique de l'image, ou null si introuvable.
 */
export const getTokenImage = (name: string, id: string = "default", isMonster: boolean = true) => {
  if (!name) return null;

  const searchBase = name.toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/'/g, '_')
    .replace(/-/g, '_');

  const matches = (TOKEN_INDEX as string[]).filter((t: string) => 
    t === `${searchBase}.json` || 
    t === `${searchBase}.png` || 
    t.startsWith(`${searchBase}_`)
  );

  if (matches.length > 0) {
    const seed = id !== "default" ? id : name;
    const variantIndex = hashString(seed) % matches.length;
    const fileName = matches[variantIndex];
    
    const { data } = supabase.storage.from('tokens').getPublicUrl(fileName);
    
    return data.publicUrl;
  }

  return null;
};