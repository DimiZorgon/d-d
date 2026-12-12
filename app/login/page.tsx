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
  const [isError, setIsError] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const router = useRouter();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot) return; // Bot detected

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setMessage("Adresse email invalide.");
      setIsError(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setMessage("");
    setIsError(false);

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
        setMessage(`Inscription réussie ! Merci de valider le mail reçu sur ${email}.`);
      } else if (view === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/dashboard");
      } else if (view === "forgot_password") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage("Un email de récupération a été envoyé à votre adresse.");
      }
    } catch (error: any) {
      setMessage(`Erreur : ${error.message}`);
      setIsError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-stone-950 flex items-center justify-center p-4 relative overflow-hidden">
      
      <div className="bg-stone-900/40 border border-stone-800 p-10 rounded-lg shadow-lg w-full max-w-md relative z-10">
        
        <div className="text-center mb-10">
          <h1 className="text-4xl font-black text-red-700 font-serif mb-3 uppercase tracking-[0.2em] drop-shadow-sm">Compagnon D&D</h1>
          <p className="text-stone-500 text-sm font-serif italic">
            {view === "login" && "Prenez place à l'Auberge pour jouer"}
            {view === "signup" && "Forgez votre identité d'Aventurier"}
            {view === "forgot_password" && "Récupérez l'accès à votre Grimoire"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="flex flex-col gap-4">
          {/* Honeypot anti-spam */}
          <input
            type="text"
            name="website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            className="absolute opacity-0 h-0 w-0 overflow-hidden"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">Sceau Email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-5 py-3.5 text-stone-200 focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all font-mono"
            />
          </div>

          {view !== "forgot_password" && (
            <div className="space-y-1.5">
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="login-password" className="text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">Mot de Passe</label>
                {view === "login" && (
                  <button 
                    type="button"
                    onClick={() => { setView("forgot_password"); setMessage(""); }}
                    className="text-[10px] font-black text-red-900 hover:text-red-700 uppercase tracking-widest transition-colors font-serif" data-testid="btn-oubli"
                  >
                    Oublié ?
                  </button>
                )}
              </div>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={view === "signup" ? "new-password" : "current-password"}
                className="w-full bg-stone-950 border border-stone-800 rounded-xl px-5 py-3.5 text-stone-200 focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all font-mono"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl mt-6 transition-all active:scale-95 shadow-2xl uppercase tracking-[0.3em] text-xs"
          >
            {loading ? "Invocation..." : 
             view === "login" ? "Entrer" : 
             view === "signup" ? "S'Inscrire" : "Envoyer Missive"}
          </button>
        </form>

        {message && (
          <div className={`mt-4 p-3 rounded text-sm text-center ${isError ? 'bg-red-900/50 text-red-200' : 'bg-green-900/50 text-green-200'}`}>
            {message}
          </div>
        )}

        <div className="mt-8 text-center">
          <button
            onClick={() => {
              setView(view === "login" ? "signup" : "login");
              setMessage("");
            }}
            className="text-[10px] font-black text-stone-500 hover:text-amber-600 transition-colors uppercase tracking-[0.2em] font-serif" data-testid="btn-action"
          >
            {view === "login" ? "Pas encore de héros ? Forger un compte" : "Retour à la Porte de Fer"}
          </button>
        </div>
      </div>
    </main>
  );
}