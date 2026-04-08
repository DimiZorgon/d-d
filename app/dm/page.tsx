"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

export default function DMHome() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const fetchCampaigns = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      const { data, error } = await supabase
        .from("campaigns")
        .select("*")
        .eq("user_id", user.id) // CORRECTION ICI : user_id au lieu de dm_user_id
        .order("created_at", { ascending: false });

      if (error) throw error;
      setCampaigns(data || []);
    } catch (e: any) {
      console.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  const generateJoinCode = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  const handleCreateCampaign = async () => {
    const name = window.prompt("Nom de la nouvelle campagne :");
    if (!name) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Non connecté");

      const newCampaign = {
        name,
        join_code: generateJoinCode(),
        user_id: user.id // CORRECTION ICI : user_id au lieu de dm_user_id
      };

      const { error } = await supabase.from("campaigns").insert([newCampaign]);
      if (error) throw error;
      
      fetchCampaigns(); // Refresh
    } catch (e: any) {
      alert("Erreur de création : " + e.message);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white font-bold">Ouverture du grimoire...</div>;
  }

  return (
    <main className="min-h-screen bg-slate-900 p-8 text-slate-200">
      <div className="max-w-5xl mx-auto">
        
        <header className="flex justify-between items-center mb-12 border-b border-purple-900 pb-4">
          <div>
            <h1 className="text-4xl font-black text-purple-500">Espace Maître du Donjon</h1>
            <p className="text-slate-400 mt-1">Gérez vos mondes et surveillez vos joueurs.</p>
          </div>
          <div className="flex gap-4">
            <button onClick={() => router.push("/dashboard")} className="text-amber-500 hover:text-amber-400 transition-colors font-bold text-sm">
              Retour Joueur
            </button>
            <button onClick={handleLogout} className="text-slate-400 hover:text-red-500 transition-colors text-sm">
              Se déconnecter
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* BOUTON CREER */}
          <button 
            onClick={handleCreateCampaign}
            className="h-48 border-2 border-dashed border-purple-700 hover:border-purple-400 bg-slate-800/50 hover:bg-slate-800 rounded-xl flex flex-col items-center justify-center text-purple-500 hover:text-purple-300 transition-all group"
          >
            <span className="text-5xl mb-2 group-hover:scale-110 transition-transform">+</span>
            <span className="font-bold">Nouvelle Campagne</span>
          </button>

          {/* LISTE DES CAMPAGNES */}
          {campaigns.map((camp) => (
            <div key={camp.id} className="h-48 bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col justify-between shadow-xl hover:border-purple-500/50 transition-colors">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1 truncate" title={camp.name}>{camp.name}</h2>
                <div className="mt-2 bg-slate-900 p-2 rounded flex justify-between items-center border border-slate-700">
                  <span className="text-xs text-slate-400 uppercase font-bold">Code :</span>
                  <span className="text-purple-400 font-mono font-bold tracking-widest">{camp.join_code}</span>
                </div>
              </div>
              <button 
                onClick={() => router.push(`/dm/${camp.id}`)}
                className="w-full bg-purple-700 hover:bg-purple-600 text-white font-bold py-2 rounded-lg transition-colors mt-4"
              >
                Gérer la Table
              </button>
            </div>
          ))}
        </div>

      </div>
    </main>
  );
}