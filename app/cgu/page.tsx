/**
 * @file page.tsx (CGU)
 * Conditions Générales d'Utilisation.
 */
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "Conditions d'utilisation — D&D Compagnon",
  description: "Conditions générales d'utilisation de la plateforme D&D Compagnon.",
};

export default function CGUPage() {
  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 px-6 py-16">
      <article className="max-w-3xl mx-auto">
        <Link href="/" className="text-stone-500 hover:text-stone-300 text-sm mb-8 inline-block transition-colors">← Retour à l&apos;accueil</Link>

        <h1 className="text-3xl font-black text-amber-100 mb-8 font-serif">Conditions générales d&apos;utilisation</h1>
        <p className="text-stone-500 text-sm mb-12">Dernière mise à jour : {new Date().toLocaleDateString('fr-FR')}</p>

        <section className="space-y-8 text-stone-400 text-sm leading-relaxed">
          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">1. Objet</h2>
            <p>Les présentes conditions générales d&apos;utilisation (CGU) régissent l&apos;accès et l&apos;utilisation de la plateforme D&D Compagnon, un outil de table virtuelle (VTT) pour Donjons & Dragons 5e.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">2. Accès au service</h2>
            <p>L&apos;inscription est gratuite. L&apos;utilisateur doit fournir une adresse email valide et un mot de passe. Chaque utilisateur est responsable de la confidentialité de ses identifiants de connexion.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">3. Utilisation du service</h2>
            <p>La plateforme est destinée à un usage personnel et non commercial. L&apos;utilisateur s&apos;engage à ne pas utiliser le service à des fins illicites, à ne pas tenter de compromettre la sécurité du système, et à respecter les autres utilisateurs.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">4. Propriété intellectuelle</h2>
            <p>D&D Compagnon est un projet indépendant. Donjons & Dragons est une marque déposée de Wizards of the Coast. Le contenu du SRD (System Reference Document) est utilisé dans le cadre de la licence OGL / Creative Commons mise à disposition par Wizards of the Coast.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">5. Données personnelles</h2>
            <p>Le traitement des données personnelles est décrit dans notre <Link href="/confidentialite" className="text-amber-500 hover:underline">politique de confidentialité</Link>.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">6. Responsabilité</h2>
            <p>Le service est fourni « en l&apos;état ». L&apos;éditeur ne garantit pas la disponibilité permanente du service et ne saurait être tenu responsable des pertes de données ou interruptions de service.</p>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-200 mb-3">7. Modification des CGU</h2>
            <p>Les présentes CGU peuvent être modifiées à tout moment. L&apos;utilisateur sera informé de toute modification substantielle lors de sa prochaine connexion.</p>
          </div>
        </section>
      </article>
    </main>
  );
}
