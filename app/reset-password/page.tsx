/**
 * @file reset-password/page.tsx
 * Page permettant à l'utilisateur de définir son nouveau mot de passe 
 * après avoir cliqué sur le lien de récupération.
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (password !== confirmPassword) {
      setMessage("❌ Les mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      // Supabase utilise la session active (créée par le lien du mail) 
      // pour mettre à jour l'utilisateur actuel
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) throw error;

      setMessage("✅ Grimoire restauré ! Votre mot de passe a été mis à jour.");
      
      // Petite pause pour laisser l'utilisateur lire le message avant redirection
      setTimeout(() => {
        router.push("/login");
      }, 3000);

    } catch (error: any) {
      setMessage(`❌ Erreur : ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none z-0"></div>
      
      <div className="bg-stone-900/40 border border-stone-800 p-10 rounded-[2.5rem] shadow-2xl w-full max-w-md relative z-10 backdrop-blur-xl">
        
        <div className="text-center mb-10">
          <h1 className="text-4xl font-black text-red-700 font-serif mb-3 uppercase tracking-[0.2em] drop-shadow-sm">Nouveau Sortilège</h1>
          <p className="text-stone-500 text-sm font-serif italic">
            Forgez un nouveau mot de passe pour votre Grimoire.
          </p>
        </div>

        <form onSubmit={handleReset} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">
              Nouveau Sceau (MDP)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-5 py-3.5 text-stone-200 focus:outline-none focus:border-red-900/50 transition-all font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">
              Confirmez le Sceau
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-5 py-3.5 text-stone-200 focus:outline-none focus:border-red-900/50 transition-all font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl mt-6 transition-all shadow-2xl uppercase tracking-[0.2em] text-xs"
          >
            {loading ? "Incantation..." : "Mettre à jour le Grimoire"}
          </button>
        </form>

        {message && (
          <div className={`mt-6 p-3 rounded text-sm text-center ${
            message.includes('❌') 
              ? 'bg-red-900/50 text-red-200' 
              : 'bg-green-900/50 text-green-200'
          }`}>
            {message}
          </div>
        )}

      </div>
    </main>
  );
}