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
    <main className="min-h-screen bg-stone-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-stone-900 via-stone-950 to-black pointer-events-none z-0"></div>
      <div className="fixed top-[-10%] right-[-10%] w-[500px] h-[500px] bg-red-900/10 blur-[100px] rounded-full pointer-events-none z-0"></div>
      
      <div className="bg-stone-900/40 border border-stone-800 p-10 rounded-[2.5rem] shadow-2xl w-full max-w-md relative z-10 backdrop-blur-xl">
        
        <div className="text-center mb-10">
          <h1 className="text-4xl font-black text-red-700 font-serif mb-3 uppercase tracking-[0.2em] drop-shadow-sm">Compagnon D&D</h1>
          <p className="text-stone-500 text-sm font-serif italic">
            {view === "login" && "Prenez place à l'Auberge pour jouer"}
            {view === "signup" && "Forgez votre identité d'Aventurier"}
            {view === "forgot_password" && "Récupérez l'accès à votre Grimoire"}
          </p>
        </div>

        <form onSubmit={handleAuth} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">Sceau Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-5 py-3.5 text-stone-200 focus:outline-none focus:border-red-900/50 focus:ring-1 focus:ring-red-900/20 transition-all font-mono"
            />
          </div>

          {view !== "forgot_password" && (
            <div className="space-y-1.5">
              <div className="flex justify-between items-center mb-1">
                <label className="text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] font-serif ml-1">Mot de Passe</label>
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
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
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
          <div className={`mt-4 p-3 rounded text-sm text-center ${message.includes('❌') ? 'bg-red-900/50 text-red-200' : 'bg-green-900/50 text-green-200'}`}>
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