/**
 * @file tokenUtils.ts
 * Utilitaires pour la gestion et la récupération des images de tokens des entités sur R2.
 */
import TOKEN_INDEX from "./token_index.json";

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

  const matches = (TOKEN_INDEX as string[]).filter((t: string) => 
    t === `${searchBase}.json` || 
    t === `${searchBase}.png` || 
    t === `${searchBase}.webp` || 
    t.startsWith(`${searchBase}_`)
  );

  if (matches.length > 0) {
    const seed = id !== "default" ? id : name;
    const variantIndex = hashString(seed) % matches.length;
    const fileName = matches[variantIndex];
    
    const publicUrl = process.env.NEXT_PUBLIC_R2_URL;
    return `${publicUrl}/tokens/${fileName}`;
  }

  return null;
};