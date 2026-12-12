'use client';

import { useSyncExternalStore } from 'react';

const CONSENT_CHANGE_EVENT = 'cookie-consent-change';

function subscribeToConsent(callback: () => void): () => void {
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  return () => window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
}

function hasAcceptedCookies(): boolean {
  return localStorage.getItem('cookie-consent') === 'accepted';
}

function getServerConsentSnapshot(): boolean {
  return true;
}

/**
 * @file CookieConsent.tsx
 * Bandeau de consentement cookies simplifié.
 * Aucun cookie tiers n'est déposé — cookies techniques uniquement.
 */
export default function CookieConsent() {
  const consentAccepted = useSyncExternalStore(
    subscribeToConsent,
    hasAcceptedCookies,
    getServerConsentSnapshot
  );

  const accept = () => {
    localStorage.setItem('cookie-consent', 'accepted');
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
  };

  if (consentAccepted) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-stone-900 border-t border-stone-800 px-6 py-4">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-stone-400 text-sm">
          Ce site utilise uniquement des cookies techniques nécessaires au fonctionnement (authentification). 
          Aucun traceur publicitaire n&apos;est déposé.{' '}
          <a href="/confidentialite" className="text-amber-500 hover:underline">En savoir plus</a>
        </p>
        <button
          onClick={accept}
          className="shrink-0 bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-bold text-sm px-5 py-2 rounded-lg transition-colors"
        >
          Compris
        </button>
      </div>
    </div>
  );
}
