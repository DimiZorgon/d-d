import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  // On cible ton dossier public/maps
  const mapsDirectory = path.join(process.cwd(), 'public', 'maps');
  
  try {
    if (!fs.existsSync(mapsDirectory)) {
      console.log("Le dossier maps est introuvable :", mapsDirectory);
      return NextResponse.json({});
    }

    const groupedMaps: Record<string, {name: string, url: string, gridX: number, gridY: number}[]> = {};
    
    // Fonction qui fouille dans les sous-dossiers
    const readDirSafe = (dir: string, currentTheme: string) => {
      if (!fs.existsSync(dir)) return;
      const files = fs.readdirSync(dir, { withFileTypes: true });
      
      for(const file of files) {
        if(file.isDirectory()) {
          // Si c'est un sous-dossier, on l'explore (ex: "Foret_et_Bois" devient "Foret et Bois")
          readDirSafe(path.join(dir, file.name), file.name.replace(/_/g, " "));
        } else if(/\.(jpg|jpeg|png|webp|avif)$/i.test(file.name)) {
          if(!groupedMaps[currentTheme]) groupedMaps[currentTheme] = [];
          
          // EXTRACTION DE LA GRILLE : On cherche "15x5", "30x20" etc.
          const match = file.name.toLowerCase().match(/(\d+)x(\d+)/);
          let gridX = 20; // Grille par défaut si pas de chiffre
          let gridY = 20;
          if (match) {
            gridX = parseInt(match[1], 10);
            gridY = parseInt(match[2], 10);
          }

          // Construction de la bonne URL pour le navigateur
          const relativePath = "/maps/" + path.relative(mapsDirectory, path.join(dir, file.name)).replace(/\\/g, '/');
          
          // On nettoie le nom pour l'affichage dans le menu
          let cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ").replace(/\b\w/g, l => l.toUpperCase());
          
          groupedMaps[currentTheme].push({
            name: cleanName,
            url: relativePath,
            gridX,
            gridY
          });
        }
      }
    }
    
    // On lance la lecture (les cartes à la racine seront classées dans "Divers")
    readDirSafe(mapsDirectory, 'Divers');

    return NextResponse.json(groupedMaps);
  } catch (error) {
    console.error("Erreur API maps:", error);
    return NextResponse.json({ error: "Failed to read maps directory" }, { status: 500 });
  }
}