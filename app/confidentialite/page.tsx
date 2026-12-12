/**
 * @file page.tsx (Confidentialité)
 * Politique de confidentialité conforme RGPD.
 */
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Politique de confidentialité — D&D Compagnon',
  description: 'Politique de confidentialité et gestion des données personnelles de D&D Compagnon.',
};

export default function ConfidentialitePage() {
  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 px-6 py-16">
      <article className="max-w-3xl mx-auto">
        <Link href="/" className="text-stone-500 hover:text-stone-300 text-sm mb-8 inline-block transition-colors">← Retour à l&apos;accueil</Link>

        <h1 className="text-3xl font-black text-amber-100 mb-8 font-serif">Politique de confidentialité</h1>
        <p className="text-stone-500 text-sm mb-12">Dernière mise à jour : {new Date().toLocaleDateString('fr-FR')}</p>

        <section className="space-y-8 text-stone-400 text-sm leading-relaxed">
          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">1. Responsable du traitement</h2>
            <p>D&D Compagnon est un projet personnel. Pour toute question relative à vos données, contactez-nous via l&apos;adresse indiquée sur la plateforme.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">2. Données collectées</h2>
            <p>Nous collectons uniquement les données nécessaires au fonctionnement du service :</p>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li>Adresse email (pour l&apos;authentification)</li>
              <li>Données de personnage (fiches, inventaire, sorts)</li>
              <li>Données de campagne (cartes, notes de session)</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">3. Finalités du traitement</h2>
            <p>Les données sont traitées pour fournir le service de table virtuelle : gestion de compte, sauvegarde de personnages, synchronisation de campagnes en temps réel.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">4. Base légale</h2>
            <p>Le traitement est fondé sur l&apos;exécution du contrat (fourniture du service) et le consentement de l&apos;utilisateur lors de l&apos;inscription.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">5. Hébergement et sous-traitants</h2>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li><strong className="text-stone-300">Authentification et base de données :</strong> Supabase (serveurs UE)</li>
              <li><strong className="text-stone-300">Stockage de fichiers :</strong> Cloudflare R2</li>
              <li><strong className="text-stone-300">DNS et proxy :</strong> Cloudflare</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">6. Cookies</h2>
            <p>La plateforme utilise uniquement des cookies techniques nécessaires au fonctionnement (session d&apos;authentification). Aucun cookie publicitaire ou de suivi tiers n&apos;est déposé.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">7. Durée de conservation</h2>
            <p>Les données sont conservées tant que le compte est actif. En cas de suppression de compte, les données sont effacées dans un délai de 30 jours.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">8. Vos droits (RGPD)</h2>
            <p>Conformément au Règlement Général sur la Protection des Données, vous disposez des droits suivants :</p>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li>Droit d&apos;accès à vos données</li>
              <li>Droit de rectification</li>
              <li>Droit à l&apos;effacement (« droit à l&apos;oubli »)</li>
              <li>Droit à la portabilité</li>
              <li>Droit d&apos;opposition</li>
            </ul>
            <p className="mt-2">Pour exercer ces droits, contactez-nous. Vous pouvez également introduire une réclamation auprès de la CNIL.</p>
          </div>
        </section>
      </article>
    </main>
  );
}
