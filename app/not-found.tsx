/**
 * @file not-found.tsx
 * Page 404 personnalisée.
 */
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-stone-950 flex items-center justify-center px-6">
      <div className="text-center max-w-md">
        <p className="text-6xl font-black text-stone-800 mb-4 font-serif">404</p>
        <h1 className="text-2xl font-bold text-amber-100 mb-3">Page introuvable</h1>
        <p className="text-stone-400 text-sm mb-8">
          Cette page n&apos;existe pas ou a été déplacée.
        </p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/"
            className="bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-bold text-sm px-5 py-2.5 rounded-lg transition-colors"
          >
            Accueil
          </Link>
          <Link
            href="/dashboard"
            className="bg-red-900 hover:bg-red-800 border border-red-950 text-amber-50 font-bold text-sm px-5 py-2.5 rounded-lg transition-colors"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
