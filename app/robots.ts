/**
 * @file robots.ts
 * Configuration robots.txt via Next.js Metadata API.
 */
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/dashboard/', '/play/', '/dm/', '/builder/', '/reset-password/'],
    },
    sitemap: 'https://dnd-vtt.noullez.com/sitemap.xml',
  };
}
