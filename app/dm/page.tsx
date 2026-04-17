/**
 * @file page.tsx (DM Home)
 * L'accueil portail du Maître de Donjon, listant toutes ses campagnes actives.
 */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

/**
 * Composant de sélection et création de parties pour le compte MD.
 *
 * @returns La page d'accueil MD.
 */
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
        .eq("user_id", user.id)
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
        user_id: user.id,
        join_code: generateJoinCode(),
        in_combat: false,
        combat_state: { combatants: [], turn_index: 0 },
      };

      const { error } = await supabase.from("campaigns").insert([newCampaign]);
      if (error) throw error;
      
      fetchCampaigns();
    } catch (e: any) {
      alert("Erreur de création : " + e.message);
    }
  };

  //  Supprimer une campagne avec sécurité
  const handleDeleteCampaign = async (campaignId: string, campaignName: string) => {
    const confirm1 = window.confirm(`⚠️ ATTENTION ⚠️\nVoulez-vous vraiment supprimer la campagne "${campaignName}" ?\n\nTous les journaux seront effacés et les joueurs seront renvoyés à l'Auberge. Cette action est IRRÉVERSIBLE.`);
    if (!confirm1) return;

    const confirm2 = window.prompt(`Pour confirmer, tapez SUPPRIMER :`);
    if (confirm2 !== "SUPPRIMER") return;

    try {
      // 1. Libérer les joueurs (retirer l'ID de la campagne de leurs persos)
      await supabase.from("characters").update({ campaign_id: null }).eq("campaign_id", campaignId);
      
      // 2. Supprimer les logs de la campagne (pour éviter les erreurs de clés étrangères en BDD)
      await supabase.from("campaign_logs").delete().eq("campaign_id", campaignId);
      
      // 3. Supprimer la campagne
      const { error } = await supabase.from("campaigns").delete().eq("id", campaignId);
      if (error) throw error;

      alert("La campagne a été supprimée avec succès.");
      fetchCampaigns(); // Rafraichir l'affichage
    } catch (e: any) {
      alert("Erreur lors de la suppression : " + e.message);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-black text-2xl">Chargement...</div>;
  }

  return (
    <main className="min-h-screen bg-slate-950 p-8">
      <div className="max-w-6xl mx-auto">
        <header className="flex justify-between items-center mb-12 border-b border-slate-800 pb-4">
          <h1 className="text-4xl font-black text-purple-500">Panneau de campagnes</h1>
          <div className="flex gap-4">
            <button onClick={() => router.push("/dashboard")} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded transition-colors font-bold">Retour à l'Auberge</button>
            <button onClick={handleLogout} className="text-slate-500 hover:text-red-400 font-bold transition-colors">Déconnexion</button>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* BOUTON CREER */}
          <button 
            onClick={handleCreateCampaign}
            className="h-48 border-2 border-dashed border-slate-700 hover:border-purple-400 bg-slate-800/50 hover:bg-slate-800 rounded-xl flex flex-col items-center justify-center text-purple-500 hover:text-purple-300 transition-all group"
          >
            <span className="text-5xl mb-2 group-hover:scale-110 transition-transform">+</span>
            <span className="font-bold">Nouvelle Campagne</span>
          </button>

          {/* LISTE DES CAMPAGNES */}
          {campaigns.map((camp) => (
            <div key={camp.id} className="h-48 bg-slate-800 border border-slate-700 rounded-xl p-6 flex flex-col justify-between shadow-xl hover:border-purple-500/50 transition-colors relative group">
              
              {/* Bouton de suppression caché qui s'affiche au survol */}
              <button 
                onClick={() => handleDeleteCampaign(camp.id, camp.name)} 
                className="absolute top-4 right-4 text-slate-600 hover:text-red-500 text-xl font-black opacity-0 group-hover:opacity-100 transition-opacity"
                title="Supprimer la campagne"
              >
                ×
              </button>

              <div>
                <h2 className="text-2xl font-bold text-white mb-1 truncate pr-6" title={camp.name}>{camp.name}</h2>
                <div className="mt-2 bg-slate-900 p-2 rounded flex justify-between items-center border border-slate-700">
                  <span className="text-xs text-slate-400 uppercase font-bold">Code :</span>
                  <span className="text-purple-400 font-mono font-bold tracking-widest">{camp.join_code}</span>
                </div>
              </div>
              <button 
                onClick={() => router.push(`/dm/${camp.id}`)}
                className="w-full bg-purple-700 hover:bg-purple-600 text-white font-bold py-3 rounded-lg shadow-lg transition-colors mt-2"
              >
                Lancer la partie
              </button>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}