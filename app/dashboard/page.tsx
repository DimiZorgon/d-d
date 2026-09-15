/**
 * @file page.tsx (Dashboard)
 * Écran d'accueil post-connexion (Liste des personnages créés, options de compte).
 */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";
import SettingsModal from "../components/dashboard/SettingsModal";

/**
 * Menu central permettant à l'utilisateur de charger l'un de ses personnages pour jouer, ou d'en créer un nouveau.
 *
 * @returns La page dashboard du joueur.
 */
export default function Dashboard() {
  const [characters, setCharacters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const router = useRouter();
  const { loadCharacter } = useCharacterStore();

  useEffect(() => {
    fetchCharacters();
  }, []);

  const fetchCharacters = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push("/login");
        return;
      }
      
      setUserId(user.id);

      const { data, error } = await supabase
        .from("characters")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setCharacters(data || []);
    } catch (error: any) {
      console.error("Erreur de chargement :", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePlay = (char: any) => {
    loadCharacter(char);
    //  MODIFICATION ICI : On ajoute l'ID dans l'URL
    router.push(`/play?id=${char.id}`);
  };

  const handleJoinCampaign = async (charId: string) => {
    const code = prompt("Entrez le code d'invitation de la campagne :");
    if (!code) return;

    try {
      const { data: camp, error: campErr } = await supabase
        .from('campaigns')
        .select('id')
        .eq('join_code', code.toUpperCase())
        .single();
      
      if (campErr || !camp) {
        alert("Code invalide ou campagne introuvable.");
        return;
      }

      await supabase.from('characters').update({ campaign_id: camp.id }).eq('id', charId);
      alert("Campagne rejointe avec succès !");
      fetchCharacters();
    } catch (error) {
      console.error(error);
    }
  };

  const handleLeaveCampaign = async (charId: string) => {
    if (confirm("Voulez-vous vraiment quitter cette campagne ?")) {
      await supabase.from('characters').update({ campaign_id: null }).eq('id', charId);
      alert("Vous avez quitté la campagne.");
      fetchCharacters();
    }
  };

  const handleDeleteCharacter = async (charId: string, charName: string) => {
    if (confirm(`Voulez-vous vraiment supprimer définitivement ${charName} ?`)) {
      await supabase.from('characters').delete().eq('id', charId);
      fetchCharacters();
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-6">
          <div className="space-y-4 w-80">
            <div className="h-8 bg-stone-800 rounded-lg animate-pulse" />
            <div className="h-4 bg-stone-800/60 rounded w-3/4 animate-pulse" />
            <div className="grid grid-cols-2 gap-4 mt-8">
              <div className="h-40 bg-stone-800/40 rounded-lg animate-pulse" />
              <div className="h-40 bg-stone-800/40 rounded-lg animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-stone-950 text-stone-300 p-4 md:p-12 font-sans relative overflow-hidden">
      
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        userId={userId} 
        fetchCharacters={fetchCharacters} 
      />

      <header className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center mb-12 gap-6 relative z-10">
        <div>
          <h1 className="text-4xl md:text-5xl font-black font-serif text-red-700 mb-2">L'Auberge</h1>
          <p className="text-stone-400">Sélectionnez votre Héros ou créez une nouvelle légende.</p>
        </div>
        <div className="flex gap-4">
          <button data-testid="btn-page-1" 
            onClick={() => setIsSettingsOpen(true)}
            className="bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold px-4 py-2 rounded-lg transition-colors flex items-center gap-2 border border-stone-700 shadow-md"
          >
            Paramètres
          </button>
          <button data-testid="btn-page-2" onClick={() => router.push("/builder")} className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black px-6 py-2 rounded-lg shadow-md transition-all uppercase tracking-widest text-xs">
            + NOUVEAU HÉROS
          </button>
          <button data-testid="btn-page-3" onClick={() => router.push("/dm")} className="bg-amber-700 border border-amber-900 hover:bg-amber-600 text-amber-50 font-black px-6 py-2 rounded-lg shadow-lg transition-all uppercase tracking-widest text-xs">
            Campagnes (MD)
          </button>
          <button data-testid="btn-page-4" onClick={handleLogout} className="bg-stone-900 hover:bg-red-950/50 hover:text-red-400 border border-stone-800 text-stone-500 font-bold px-4 py-2 rounded-lg transition-colors">
            Quitter
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative z-10">
        {characters.length === 0 ? (
          <div className="col-span-full text-center py-24 bg-stone-900/50 border border-stone-800 rounded-2xl shadow-inner">
            <p className="text-stone-400 text-lg mb-4 font-serif italic">Aucun héros n'est attablé pour le moment.</p>
            <button data-testid="btn-page-5" onClick={() => router.push("/builder")} className="text-amber-500 font-black hover:underline uppercase tracking-widest text-sm">Créer mon premier personnage</button>
          </div>
        ) : (
          characters.map((char) => (
            <div key={char.id} className="bg-stone-900/90 border border-stone-800 rounded-2xl p-6 shadow-md hover:border-amber-700/50 transition-all flex flex-col group relative">
              
              <button data-testid="btn-page-6" 
                onClick={() => handleDeleteCharacter(char.id, char.name)}
                className="absolute top-4 right-4 text-stone-600 hover:text-red-500 font-black opacity-0 group-hover:opacity-100 transition-opacity"
                title="Supprimer le personnage"
              >
                ×
              </button>

              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 rounded-full bg-stone-950 border-2 border-stone-800 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                  {char.avatar_url ? (
                    <img src={char.avatar_url} alt={char.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-bold text-stone-500">?</span>
                  )}
                </div>
                <div>
                  <h2 className="text-2xl font-black font-serif text-amber-100">{char.name}</h2>
                  <p className="text-stone-400 text-sm font-bold">{char.race} • {char.class}</p>
                  <p className="text-stone-500 text-xs mt-1 font-bold">Niveau {char.level}</p>
                </div>
              </div>
              
              <div className="flex gap-2 mt-2">
                <button data-testid="btn-page-7" 
                  onClick={() => handlePlay(char)}
                  className="flex-1 bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-2 rounded-lg transition-all shadow-sm uppercase text-xs tracking-widest"
                >
                  Jouer
                </button>

                {char.campaign_id ? (
                  <button data-testid="btn-page-8" 
                    onClick={() => handleLeaveCampaign(char.id)}
                    className="flex-1 font-bold py-2 rounded-lg transition-all border text-[10px] uppercase tracking-tighter bg-amber-900/30 hover:bg-red-950/40 text-amber-400 hover:text-red-400 border-amber-800 hover:border-red-900"
                    title="Cliquer pour quitter la campagne"
                  >
                    ✓ En Campagne
                  </button>
                ) : (
                  <button data-testid="btn-page-9" 
                    onClick={() => handleJoinCampaign(char.id)}
                    className="flex-1 font-bold py-2 rounded-lg transition-all border text-[10px] uppercase tracking-tighter bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300"
                  >
                    Rejoindre MD
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}