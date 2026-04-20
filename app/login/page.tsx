"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

type AuthView = "login" | "signup" | "forgot_password";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [view, setView] = useState<AuthView>("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (view === "signup") {
        const { error } = await supabase.auth.signUp({ 
          email, 
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/login`,
          }
        });
        if (error) throw error;
        setMessage(`✅ Inscription réussie ! Merci de valider le mail reçu sur ${email}.`);
      } else if (view === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/dashboard");
      } else if (view === "forgot_password") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage("📜 Une missive de récupération a été envoyée à votre adresse.");
      }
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
          <h1 className="text-3xl font-black text-red-500 mb-2">Compagnon D&D</h1>
          <p className="text-slate-400">
            {view === "login" && "Connectez-vous pour jouer"}
            {view === "signup" && "Créez votre compte joueur"}
            {view === "forgot_password" && "Récupérez l'accès à votre grimoire"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-red-500"
            />
          </div>

          {view !== "forgot_password" && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-sm font-bold text-slate-300">Mot de passe</label>
                {view === "login" && (
                  <button 
                    type="button"
                    onClick={() => { setView("forgot_password"); setMessage(""); }}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Oublié ?
                  </button>
                )}
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-slate-200 focus:outline-none focus:border-red-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-lg mt-4 transition-colors disabled:opacity-50"
          >
            {loading ? "Traitement..." : 
             view === "login" ? "Se connecter" : 
             view === "signup" ? "S'inscrire" : "Envoyer le lien"}
          </button>
        </form>

        {message && (
          <div className={`mt-4 p-3 rounded text-sm text-center ${message.includes('❌') ? 'bg-red-900/50 text-red-200' : 'bg-green-900/50 text-green-200'}`}>
            {message}
          </div>
        )}

        <div className="mt-6 text-center">
          <button
            onClick={() => {
              setView(view === "login" ? "signup" : "login");
              setMessage("");
            }}
            className="text-sm text-slate-400 hover:text-white transition-colors"
          >
            {view === "login" ? "Pas encore de compte ? S'inscrire" : "Retour à la connexion"}
          </button>
        </div>
      </div>
    </main>
  );
}