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
    <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-slate-800 p-8 rounded-xl shadow-2xl border border-slate-700 w-full max-w-md">
        
        <div className="text-center mb-8">
          <h1 className="text-3xl font-black text-red-500 mb-2">Nouveau Sortilège</h1>
          <p className="text-slate-400">
            Forgez un nouveau mot de passe pour votre compte.
          </p>
        </div>

        <form onSubmit={handleReset} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1">
              Nouveau mot de passe
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1">
              Confirmez le mot de passe
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-red-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-lg mt-4 transition-colors disabled:opacity-50"
          >
            {loading ? "Incantation en cours..." : "Mettre à jour le mot de passe"}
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