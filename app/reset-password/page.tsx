"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

/**
 * Composant interne pour utiliser useSearchParams en toute sécurité avec Next.js
 */
function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get("token_hash");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (password !== confirmPassword) {
      setMessage("❌ Les sceaux ne correspondent pas.");
      return;
    }

    if (!tokenHash) {
      setMessage("❌ Le lien est corrompu ou incomplet. Renvoyez une demande.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      // 1. On valide le jeton et on RÉCUPÈRE la session retournée
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery'
      });

      if (verifyError) throw verifyError;

      // 🛡️ SÉCURITÉ SUPPLÉMENTAIRE : On s'assure que la session est bien là
      if (!data.session) {
        throw new Error("La session n'a pas pu être établie. Le lien est peut-être expiré.");
      }

      // 2. On force le client à utiliser cette session immédiatement
      await supabase.auth.setSession(data.session);

      // 3. Maintenant, on peut mettre à jour le mot de passe en toute sécurité
      const { error: updateError } = await supabase.auth.updateUser({
        password: password,
      });

      if (updateError) throw updateError;

      setMessage("✅ Grimoire restauré ! Votre mot de passe a été mis à jour.");
      
      setTimeout(() => {
        router.push("/login");
      }, 3000);

    } catch (error: any) {
      console.error("Erreur complète:", error);
      // On traduit les erreurs communes pour l'utilisateur
      const errorMsg = error.message === "Auth session missing!" 
        ? "Session perdue. Veuillez cliquer à nouveau sur le lien du mail."
        : error.message;
      setMessage(`❌ Erreur : ${errorMsg}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background radial similaire au Dashboard */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none z-0"></div>
      
      {/* Container principal avec effet Glassmorphism */}
      <div className="bg-stone-900/40 border border-stone-800 p-8 md:p-12 rounded-[2.5rem] shadow-2xl w-full max-w-md relative z-10 backdrop-blur-xl">
        
        <div className="text-center mb-10">
          <div className="inline-block px-3 py-1 bg-red-950/30 border border-red-900/50 rounded-full mb-4">
            <span className="text-[10px] font-black text-red-500 uppercase tracking-[0.3em] font-serif">Sécurité du Grimoire</span>
          </div>
          <h1 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-br from-red-700 to-amber-600 font-serif mb-3 uppercase tracking-tighter drop-shadow-md">
            Nouveau Sceau
          </h1>
          <p className="text-stone-500 text-sm font-serif italic">
            Forgez un nouveau mot de passe pour accéder à vos archives.
          </p>
        </div>

        <form data-testid="form-page-4" onSubmit={handleReset} className="flex flex-col gap-5">
          <div className="space-y-2">
            <label className="block text-[10px] font-black text-stone-500 uppercase tracking-[0.2em] font-serif ml-1">
              Nouvelle Incantation (MDP)
            </label>
            <input data-testid="input-page-2"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••••"
              className="w-full bg-stone-950/50 border border-stone-800 rounded-2xl px-5 py-4 text-amber-50 focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all font-mono placeholder:text-stone-800"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[10px] font-black text-stone-500 uppercase tracking-[0.2em] font-serif ml-1">
              Confirmation du Sceau
            </label>
            <input data-testid="input-page-3"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••••"
              className="w-full bg-stone-950/50 border border-stone-800 rounded-2xl px-5 py-4 text-amber-50 focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all font-mono placeholder:text-stone-800"
            />
          </div>

          <button data-testid="btn-page-1"
            type="submit"
            disabled={loading || !tokenHash}
            className="w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-2xl mt-6 transition-all shadow-[0_10px_40px_rgba(153,27,27,0.3)] uppercase tracking-[0.2em] text-xs active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {loading ? "Rituel en cours..." : "Mettre à jour le Grimoire"}
          </button>
        </form>

        {message && (
          <div className={`mt-8 p-4 rounded-2xl text-xs font-serif italic text-center border animate-in fade-in slide-in-from-bottom-2 ${
            message.includes('❌') 
              ? 'bg-red-900/10 border-red-900/30 text-red-400' 
              : 'bg-green-900/10 border-green-900/30 text-green-400'
          }`}>
            {message}
          </div>
        )}

      </div>

      {/* Décoration subtile en bas */}
      <div className="fixed bottom-8 text-stone-700 text-[10px] font-black uppercase tracking-[0.5em] z-10 pointer-events-none">
        D&D Companion • 2026
      </div>
    </main>
  );
}

/**
 * Page principale avec Suspense (Obligatoire pour useSearchParams chez Next.js)
 */
export default function ResetPassword() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-stone-950 flex items-center justify-center">
        <div className="text-amber-600 font-black animate-pulse uppercase tracking-widest text-xs">Chargement du Grimoire...</div>
      </div>
    }>
      <ResetPasswordContent />
    </Suspense>
  );
}