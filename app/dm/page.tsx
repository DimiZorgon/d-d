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
    return <div className="min-h-screen bg-stone-950 flex items-center justify-center text-amber-600 font-black font-serif text-2xl animate-pulse">Chargement de la partie...</div>;
  }

  return (
    <main className="min-h-screen bg-stone-950 p-8 font-sans">
      <div className="max-w-6xl mx-auto">
        <header className="flex justify-between items-center mb-12 border-b border-stone-800 pb-4">
          <h1 className="text-4xl font-black font-serif text-red-700">Panneau de campagnes</h1>
          <div className="flex gap-4">
            <button data-testid="btn-back-dashboard" onClick={() => router.push("/dashboard")} className="bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 px-4 py-2 rounded transition-all font-bold shadow-md">Retour à l&apos;Auberge</button>
            <button data-testid="btn-logout" onClick={handleLogout} className="text-stone-500 hover:text-red-400 font-bold transition-colors">Déconnexion</button>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* BOUTON CREER */}
          <button data-testid="btn-create-campaign" 
            onClick={handleCreateCampaign}
            className="h-48 border-2 border-dashed border-stone-800 hover:border-amber-700 bg-stone-900/50 hover:bg-stone-900 rounded-xl flex flex-col items-center justify-center text-amber-600 hover:text-amber-400 transition-all group shadow-inner"
          >
            <span className="text-5xl mb-2 group-hover:scale-110 transition-transform font-serif">+</span>
            <span className="font-bold font-serif uppercase tracking-widest text-sm">Nouvelle Campagne</span>
          </button>

          {/* LISTE DES CAMPAGNES */}
          {campaigns.map((camp) => (
            <div key={camp.id} className="h-48 bg-stone-900/90 border border-stone-800 rounded-xl p-6 flex flex-col justify-between shadow-2xl hover:border-amber-700/50 transition-colors relative group backdrop-blur-md">
              
              {/* Bouton de suppression caché qui s'affiche au survol */}
              <button data-testid={`btn-delete-campaign-${camp.id}`} 
                onClick={() => handleDeleteCampaign(camp.id, camp.name)} 
                className="absolute top-4 right-4 text-stone-600 hover:text-red-500 text-xl font-black opacity-0 group-hover:opacity-100 transition-opacity"
                title="Supprimer la campagne"
              >
                ×
              </button>

              <div>
                <h2 className="text-2xl font-bold font-serif text-amber-100 mb-1 truncate pr-6" title={camp.name}>{camp.name}</h2>
                <div className="mt-2 bg-stone-950 p-2 rounded flex justify-between items-center border border-stone-800 shadow-inner">
                  <span className="text-[10px] text-stone-500 uppercase font-bold tracking-tighter">Code d&apos;accès :</span>
                  <span className="text-amber-500 font-mono font-bold tracking-widest">{camp.join_code}</span>
                </div>
              </div>
              <button data-testid={`btn-launch-campaign-${camp.id}`} 
                onClick={() => router.push(`/dm/${camp.id}`)}
                className="w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-3 rounded-lg shadow-[0_0_15px_rgba(153,27,27,0.3)] transition-all mt-2 uppercase text-xs tracking-widest"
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
