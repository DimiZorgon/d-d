/**
 * @file route.ts (API R2 Proxy)
 * Sert les fichiers R2 directement via les credentials S3 serveur,
 * avec vérification de sécurité stricte pour éviter l'exposition des données.
 */
import { NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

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

  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');

  if (!key) {
    return NextResponse.json({ error: 'Missing key parameter' }, { status: 400 });
  }


  if (key.includes('..') || key.startsWith('/')) {
    return NextResponse.json({ error: 'Invalid key format' }, { status: 400 });
  }

  const allowedPrefixes = ['maps/', 'tokens/', 'avatars/'];
  const isAllowed = allowedPrefixes.some(prefix => key.startsWith(prefix));

  if (!isAllowed) {
    return NextResponse.json({ error: 'Access denied. Forbidden directory.' }, { status: 403 });
  }

  // Récupération sécurisée du fichier
  try {
    const command = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: key });
    const response = await s3.send(command);

    const contentType = response.ContentType || 'application/octet-stream';
    const body = response.Body;

    if (!body) return NextResponse.json({ error: 'Empty file' }, { status: 404 });

    // Conversion du stream (Géré par Next.js / AWS SDK)
    const chunks: Uint8Array[] = [];
    const reader = (body as any).transformToWebStream
      ? (body as any).transformToWebStream().getReader()
      : null;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
    } else {
      // Fallback Node.js stream
      for await (const chunk of body as any) {
        chunks.push(chunk);
      }
    }

    const buffer = Buffer.concat(chunks);

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: any) {
    console.error("Erreur R2 proxying:", error);
    return NextResponse.json({ error: 'File not found or inaccessible' }, { status: 404 });
  }
}