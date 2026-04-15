import { NextResponse } from 'next/server';
import { supabase } from '../../../lib/supabaseClient';

export async function GET() {
  try {
    const groupedMaps: Record<string, {name: string, url: string, gridX: number, gridY: number}[]> = {};

    // Fonction récursive pour lire les dossiers directement dans le Bucket Supabase
    const fetchFolder = async (folderPath: string, currentTheme: string) => {
      const { data, error } = await supabase.storage.from('maps').list(folderPath, {
        limit: 1000,
        sortBy: { column: 'name', order: 'asc' },
      });

      if (error || !data) {
        console.error("Erreur de lecture du dossier Supabase:", folderPath, error);
        return;
      }

      for (const item of data) {
        // Dans Supabase, un dossier n'a pas d'ID (contrairement à un fichier)
        const isFolder = !item.id;

        if (isFolder) {
          // C'est un sous-dossier, on relance la recherche à l'intérieur
          const subPath = folderPath ? `${folderPath}/${item.name}` : item.name;
          await fetchFolder(subPath, item.name.replace(/_/g, " "));
        } else if (/\.(jpg|jpeg|png|webp|avif)$/i.test(item.name)) {
          if (!groupedMaps[currentTheme]) groupedMaps[currentTheme] = [];

          // EXTRACTION DE LA GRILLE : On cherche "15x5", "30x20" etc.
          const match = item.name.toLowerCase().match(/(\d+)x(\d+)/);
          let gridX = 20; 
          let gridY = 20;
          if (match) {
            gridX = parseInt(match[1], 10);
            gridY = parseInt(match[2], 10);
          }

          // Construction de l'URL publique Supabase
          const fullPath = folderPath ? `${folderPath}/${item.name}` : item.name;
          const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fullPath);

          // Nettoyage du nom pour l'interface
          let cleanName = item.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ").replace(/\b\w/g, l => l.toUpperCase());

          groupedMaps[currentTheme].push({
            name: cleanName,
            url: urlData.publicUrl, // On renvoie le vrai lien cloud !
            gridX,
            gridY
          });
        }
      }
    };

    // On lance la lecture à la racine du bucket 'maps'
    await fetchFolder('', 'Divers');

    return NextResponse.json(groupedMaps);
  } catch (error) {
    console.error("Erreur API maps:", error);
    return NextResponse.json({ error: "Failed to read maps from Supabase" }, { status: 500 });
  }
}