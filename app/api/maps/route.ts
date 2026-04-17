/**
 * @file route.ts (API Maps)
 * Point d'accès Next.js vers la bucket Storage "maps" de Supabase.
 */
import { NextResponse } from 'next/server';
import { supabase } from '../../../lib/supabaseClient';

/**
 * Gère les requêtes GET pour lister récursivement ou par dossier les images contenues dans Supabase Storage.
 *
 * @param request - Requête entrante (peut contenir le query param `?folder=...`).
 * @returns Le JSON contenant la liste des maps disponibles.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const folderPath = searchParams.get('folder') || '';

    // Ne lit QUE le dossier demandé, pas de boucle infinie !
    const { data, error } = await supabase.storage.from('maps').list(folderPath, {
      limit: 1000,
      sortBy: { column: 'name', order: 'asc' },
    });

    if (error || !data) return NextResponse.json({ error: error?.message }, { status: 500 });

    const items = [];
    for (const item of data) {
      const isFolder = !item.id; // Dans Supabase, un dossier n'a pas d'ID
      const fullPath = folderPath ? `${folderPath}/${item.name}` : item.name;

      if (isFolder) {
        items.push({ isFolder: true, name: item.name, path: fullPath });
      } else if (/\.(jpg|jpeg|png|webp|avif)$/i.test(item.name)) {
        const match = item.name.toLowerCase().match(/(\d+)x(\d+)/);
        const gridX = match ? parseInt(match[1], 10) : 20; 
        const gridY = match ? parseInt(match[2], 10) : 20;
        const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fullPath);
        let cleanName = item.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");

        items.push({ isFolder: false, id: fullPath, name: cleanName, url: urlData.publicUrl, gridX, gridY });
      }
    }

    return NextResponse.json(items);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}