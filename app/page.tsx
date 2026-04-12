import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-200 p-4 relative overflow-hidden font-sans">
      
      {/* Effets de lumière en arrière-plan */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-purple-900/20 blur-[100px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-red-900/20 blur-[100px] rounded-full pointer-events-none"></div>

      <div className="z-10 flex flex-col items-center text-center max-w-4xl w-full">
        
        {/* L'image de D&D (depuis le dossier public) */}
        <img
          src="/dnd-logo.png"
          alt="D&D 5e Logo"
          className="w-64 md:w-96 mb-8 drop-shadow-[0_0_30px_rgba(239,68,68,0.3)]"
        />

        {/* Titre principal */}
        <h1 className="text-5xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-red-500 mb-6 tracking-tight">
          L'Aventure Commence
        </h1>

        {/* Description courte */}
        <p className="text-lg md:text-xl text-slate-400 mb-12 leading-relaxed max-w-2xl">
          Le Virtual Tabletop ultime pour vos campagnes Donjons & Dragons 5e.
          Gérez vos combats, automatisez la magie, calculez les résistances et
          vivez des histoires épiques sans vous soucier des règles complexes.
        </p>

        {/* Bouton d'action vers le Login */}
        <Link
          href="/login"
          className="bg-red-700 hover:bg-red-600 text-white font-black text-xl py-4 px-12 rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.4)] transition-all hover:scale-105 active:scale-95 border border-red-500/50"
        >
          ENTRER DANS LA TARVERNE ➔
        </Link>

        {/* Petites cartes de présentation (Features) */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-6 text-left w-full">
          <div className="bg-slate-900/50 p-6 rounded-2xl border border-slate-800 shadow-lg backdrop-blur-sm">
            <h3 className="text-purple-400 font-bold mb-2 text-lg">⚔️ Combats Fluides</h3>
            <p className="text-sm text-slate-500">Initiative, avantages, dégâts continus et timeline gérés automatiquement.</p>
          </div>
          
          <div className="bg-slate-900/50 p-6 rounded-2xl border border-slate-800 shadow-lg backdrop-blur-sm">
            <h3 className="text-sky-400 font-bold mb-2 text-lg">✨ Magie Intelligente</h3>
            <p className="text-sm text-slate-500">Upcast, sorts de zone (AoE) et règles de concentration intégrés au moteur.</p>
          </div>
          
          <div className="bg-slate-900/50 p-6 rounded-2xl border border-slate-800 shadow-lg backdrop-blur-sm">
            <h3 className="text-orange-400 font-bold mb-2 text-lg">🐉 Bestiaire Prêt</h3>
            <p className="text-sm text-slate-500">Résistances, immunités et jets de sauvegarde appliqués en un seul clic.</p>
          </div>
        </div>
        
      </div>
    </main>
  );
}