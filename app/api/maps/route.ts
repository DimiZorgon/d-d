/**
 * @file route.ts (API Maps)
 * Point d'accès Next.js vers le bucket Cloudflare R2.
 */
import { NextResponse } from 'next/server';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// Initialisation du client S3 pour Cloudflare R2
const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  }
});

const BUCKET_NAME = process.env.R2_BUCKET_NAME || 'dnd-assets';

function getR2ConfigError(): string | null {
  if (!process.env.R2_ENDPOINT) return 'R2_ENDPOINT est absent';
  if (!process.env.R2_ACCESS_KEY_ID) return 'R2_ACCESS_KEY_ID est absent';
  if (!process.env.R2_SECRET_ACCESS_KEY) return 'R2_SECRET_ACCESS_KEY est absent';
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return 'NEXT_PUBLIC_SUPABASE_URL est absent';
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return 'NEXT_PUBLIC_SUPABASE_ANON_KEY est absent';
  return null;
}

export async function GET(request: Request) {
  const configError = getR2ConfigError();
  if (configError) {
    console.error(`Configuration R2 invalide: ${configError}`);
    return NextResponse.json({ error: 'Configuration serveur R2 invalide' }, { status: 500 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const folderParam = searchParams.get('folder') || '';
    
    // Le script Python a tout mis dans le dossier "maps/"
    const prefix = folderParam ? `maps/${folderParam}/` : 'maps/';

    const command = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: prefix,
      Delimiter: '/' // Ne liste pas les sous-dossiers récursivement (comportement normal d'un explorateur)
    });

    const response = await s3.send(command);
    const items = [];

    // 1. Ajouter les sous-dossiers
    if (response.CommonPrefixes) {
      for (const prefixObj of response.CommonPrefixes) {
        if (prefixObj.Prefix) {
          // Extraire le nom pur du dossier
          const folderName = prefixObj.Prefix.replace(prefix, '').replace('/', '');
          const fullPath = folderParam ? `${folderParam}/${folderName}` : folderName;
          items.push({ isFolder: true, name: folderName, path: fullPath });
        }
      }
    }

    // 2. Ajouter les fichiers (cartes)
    if (response.Contents) {
      for (const item of response.Contents) {
        if (item.Key && item.Key !== prefix) {
          const fileName = item.Key.replace(prefix, '');
          
          if (/\.(jpg|jpeg|png|webp|avif)$/i.test(fileName)) {
            // Extraction intelligente de la grille (ex: map_20x20.webp)
            const match = fileName.toLowerCase().match(/(\d+)x(\d+)/);
            const gridX = match ? parseInt(match[1], 10) : 20; 
            const gridY = match ? parseInt(match[2], 10) : 20;
            
            const fileUrl = `/api/r2?key=${item.Key}`;
            const cleanName = fileName.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");

            items.push({ 
              isFolder: false, 
              id: item.Key, 
              name: cleanName, 
              url: fileUrl, 
              gridX, 
              gridY 
            });
          }
        }
      }
    }

    return NextResponse.json(items);
  } catch (err: unknown) {
    console.error("Erreur de chargement R2:", err);
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}