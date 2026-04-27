/**
 * @file route.ts (API R2 Proxy)
 * Sert les fichiers R2 directement via les credentials S3 serveur,
 * contournant le problème SSL du Public Development URL.
 */
import { NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  }
});

const BUCKET_NAME = process.env.R2_BUCKET_NAME || 'dnd-assets';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');

  if (!key) {
    return NextResponse.json({ error: 'Missing key' }, { status: 400 });
  }

  // SÉCURITÉ : Prévention Path Traversal et restriction aux dossiers publics
  if (key.includes('..')) {
    return NextResponse.json({ error: 'Invalid key format' }, { status: 400 });
  }

  const allowedPrefixes = ['maps/', 'tokens/', 'avatars/'];
  const isAllowed = allowedPrefixes.some(prefix => key.startsWith(prefix));

  if (!isAllowed) {
    return NextResponse.json({ error: 'Access denied' }, { status: 403 });
  }

  try {
    const command = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: key });
    const response = await s3.send(command);

    const contentType = response.ContentType || 'application/octet-stream';
    const body = response.Body;
    if (!body) return NextResponse.json({ error: 'Empty file' }, { status: 404 });

    // Convertir le stream en buffer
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
        'Cache-Control': 'public, max-age=86400', // Cache 24h côté client
      }
    });
  } catch (err: any) {
    console.error('R2 proxy error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}