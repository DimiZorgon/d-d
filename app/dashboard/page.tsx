"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { useCharacterStore } from "../../lib/characterStore";

export default function Dashboard() {
  const [characters, setCharacters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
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

      const { data, error } = await supabase
        .from("characters")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setCharacters(data || []);
    } catch (error: any) {
      console.error("Erreur de chargement :", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCampaign = async (charId: string) => {
    const code = window.prompt("Entrez le code de la campagne (6 lettres) fourni par votre MD :");
    if (!code) return;

    try {
      const { data: campData, error: campErr } = await supabase
        .from("campaigns")
        .select("id, name")
        .eq("join_code", code.toUpperCase())
        .single();

      if (campErr || !campData) {
        alert("❌ Campagne introuvable. Vérifiez le code !");
        return;
      }

      const { error: updateErr } = await supabase
        .from("characters")
        .update({ campaign_id: campData.id })
        .eq("id", charId);

      if (updateErr) throw updateErr;

      alert(`✅ Félicitations ! Vous avez rejoint la campagne : ${campData.name}`);
      fetchCharacters(); 
    } catch (error: any) {
      alert("Erreur lors de la jonction : " + error.message);
    }
  };

  // 🔴 NOUVELLE FONCTION : Permet de se désolidariser d'une campagne fantôme ou terminée
  const handleLeaveCampaign = async (charId: string) => {
    const confirmLeave = window.confirm("Voulez-vous vraiment quitter la campagne actuelle ? Vous devrez redemander le code au MD pour revenir.");
    if (!confirmLeave) return;

    try {
      const { error } = await supabase
        .from("characters")
        .update({ campaign_id: null })
        .eq("id", charId);

      if (error) throw error;
      
      alert("Vous avez quitté la campagne et êtes de retour à l'Auberge.");
      fetchCharacters(); // Rafraîchit l'affichage
    } catch (error: any) {
      alert("Erreur en quittant la campagne : " + error.message);
    }
  };

  const handlePlay = (char: any) => {
    loadCharacter({
      id: char.id,
      campaign_id: char.campaign_id,
      name: char.name,
      level: char.level,
      race: char.race,
      class: char.class,
      hp: char.hp,
      stats: char.stats,
      inventory: char.inventory || [],
      spells: char.spells || [], 
      currency: char.currency || { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 },
      xp: char.xp || 0,
      spellSlots: char.spell_slots || {},
    });
    router.push("/play");
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">Chargement de la taverne...</div>;
  }

  return (
    <main className="min-h-screen bg-slate-900 p-8">
      <div className="max-w-5xl mx-auto">
        
        <header className="flex justify-between items-center mb-12 border-b border-slate-700 pb-4">
          <h1 className="text-3xl font-black text-white">Sélection du Héros</h1>
          <div className="flex gap-4">
            <button onClick={() => router.push("/dm")} className="bg-purple-700 hover:bg-purple-600 text-white px-4 py-2 rounded-lg transition-colors font-bold shadow-lg">
              🏰 Ecran du Maître (MD)
            </button>
            <button onClick={handleLogout} className="text-slate-400 hover:text-red-400 transition-colors ml-4">
              Se déconnecter
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          
          <button 
            onClick={() => router.push("/builder")}
            className="h-48 border-2 border-dashed border-slate-600 hover:border-amber-500 bg-slate-800/50 hover:bg-slate-800 rounded-xl flex flex-col items-center justify-center text-slate-400 hover:text-amber-500 transition-all group"
          >
            <span className="text-5xl mb-2 group-hover:scale-110 transition-transform">+</span>
            <span className="font-bold">Nouveau Personnage</span>
          </button>

          {characters.map((char) => (
            <div key={char.id} className="h-48 bg-slate-800 border border-slate-700 rounded-xl p-4 flex flex-col justify-between shadow-xl hover:border-slate-500 transition-colors">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full border-2 border-slate-600 bg-slate-900 shrink-0 overflow-hidden mt-1">
                  {char.avatar_url ? (
                    <img src={char.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-600 font-bold" title="Pas d'avatar">?</div>
                  )}
                </div>

                <div className="flex-1 truncate">
                  <h2 className="text-xl font-bold text-red-500 mb-1 truncate">{char.name}</h2>
                  <p className="text-slate-300 font-medium text-sm">{char.race} • {char.class}</p>
                  <p className="text-slate-500 text-xs mt-1">Niveau {char.level}</p>
                </div>
              </div>
              
              <div className="flex gap-2 mt-2">
                <button 
                  onClick={() => handlePlay(char)}
                  className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 rounded-lg transition-colors"
                >
                  Jouer
                </button>

                {/* 🔴 MODIFICATION : Le bouton permet de quitter si on est déjà en campagne */}
                {char.campaign_id ? (
                  <button 
                    onClick={() => handleLeaveCampaign(char.id)}
                    className="flex-1 font-bold py-2 rounded-lg transition-colors border text-sm bg-purple-900/30 hover:bg-red-900/40 text-purple-400 hover:text-red-400 border-purple-800 hover:border-red-800"
                    title="Cliquer pour quitter la campagne"
                  >
                    ✓ En Campagne
                  </button>
                ) : (
                  <button 
                    onClick={() => handleJoinCampaign(char.id)}
                    className="flex-1 font-bold py-2 rounded-lg transition-colors border text-sm bg-slate-700 hover:bg-slate-600 text-white border-slate-600"
                  >
                    Rejoindre MD
                  </button>
                )}
              </div>
            </div>
          ))}

        </div>

      </div>
    </main>
  );
}