"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

export default function CampaignDashboard({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = use(params);

  const [campaign, setCampaign] = useState<any>(null);
  const [characters, setCharacters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Broadcast Projector State
  const [projectorMsg, setProjectorMsg] = useState("");
  const [projectorImg, setProjectorImg] = useState("");

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  useEffect(() => {
    fetchData();

    // 🔴 SUPABASE REALTIME SUBSCRIPTION
    const channel = supabase
      .channel(`campaign-${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'characters',
          filter: `campaign_id=eq.${id}`
        },
        (payload) => {
          console.log("Realtime Update Received!", payload);
          // Update the specific character in the list
          setCharacters((prev) => 
            prev.map(char => char.id === payload.new.id ? payload.new : char)
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  const fetchData = async () => {
    try {
      // Fetch Campaign Info
      const { data: campData, error: campErr } = await supabase
        .from("campaigns")
        .select("*")
        .eq("id", id)
        .single();
        
      if (campErr) throw campErr;
      setCampaign(campData);

      // Fetch Characters
      const { data: charsData, error: charsErr } = await supabase
        .from("characters")
        .select("*")
        .eq("campaign_id", id)
        .order("name");

      if (charsErr) throw charsErr;
      setCharacters(charsData || []);

    } catch (e: any) {
      console.error(e.message);
      alert("Erreur: Impossible de charger la campagne.");
      router.push("/dm");
    } finally {
      setLoading(false);
    }
  };

  const handleBroadcast = async () => {
    if (!projectorMsg && !projectorImg) return;
    try {
      const channel = supabase.channel(`campaign-${id}`);
      await channel.send({
        type: 'broadcast',
        event: 'projector',
        payload: { message: projectorMsg, imageUrl: projectorImg }
      });
      alert('Révélation envoyée aux joueurs ! 💥');
      setProjectorMsg("");
      setProjectorImg("");
    } catch (e: any) {
      alert("Erreur de transmission...");
    }
  };

  if (loading) return <div className="min-h-screen bg-slate-900 flex items-center justify-center text-purple-400 font-bold">Connexion à la table cristalline...</div>;

  return (
    <main className="min-h-screen bg-slate-950 p-4 md:p-8 text-slate-200">
      
      {/* HEADER */}
      <header className="mb-8 flex flex-wrap justify-between items-end gap-4 border-b border-purple-900/50 pb-4">
        <div>
          <h1 className="text-3xl md:text-5xl font-black text-purple-500 uppercase tracking-widest">{campaign?.name}</h1>
          <div className="flex gap-4 mt-2 text-sm font-bold">
            <p className="text-slate-400">Joueurs actifs : <span className="text-white">{characters.length}</span></p>
            <p className="text-slate-400">Code d'invitation : <span className="bg-slate-800 px-2 rounded text-purple-300 font-mono">{campaign?.join_code}</span></p>
          </div>
        </div>
        <div className="flex gap-4">
          <button onClick={() => router.push("/dm")} className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded transition-colors font-bold text-sm">
            Retour aux campagnes
          </button>
          <button onClick={handleLogout} className="bg-slate-900 border border-slate-700 hover:text-red-500 text-slate-400 px-4 py-2 rounded transition-colors text-sm">
            Se déconnecter
          </button>
        </div>
      </header>

      {/* PROJECTEUR (TABLE VIRTUELLE) */}
      <section className="mb-12 bg-slate-800 border border-purple-800 rounded-xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-600 to-purple-600"></div>
        <h2 className="text-2xl font-black text-amber-500 mb-2">👁️ Le Projecteur Divin</h2>
        <p className="text-slate-400 text-sm mb-4">Envoyez une vision à tous les joueurs connectés de votre campagne. Cela apparaîtra au centre de leur écran instantanément.</p>
        
        <div className="flex flex-col md:flex-row gap-4">
          <input 
            type="text" 
            placeholder="Message (ex: Un énorme dragon surgit des flammes...)"
            value={projectorMsg}
            onChange={(e) => setProjectorMsg(e.target.value)}
            className="flex-[2] bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-purple-500 font-serif italic text-white"
          />
          <input 
            type="url" 
            placeholder="Lien Image (ex: https://imgur.com/...)"
            value={projectorImg}
            onChange={(e) => setProjectorImg(e.target.value)}
            className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 focus:outline-none focus:border-purple-500 text-white font-mono text-sm"
          />
          <button 
            onClick={handleBroadcast}
            disabled={!projectorMsg && !projectorImg}
            className="bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white font-bold px-8 py-3 rounded-lg shadow-lg transition-transform active:scale-95"
          >
            Révéler !
          </button>
        </div>
      </section>

      {/* CHARACTER GRID */}
      {characters.length === 0 ? (
        <div className="text-center p-12 border-2 border-dashed border-purple-900 rounded-xl bg-slate-900/50 text-slate-500">
          <p className="text-xl mb-2">Aucun héros n'a encore rejoint cette campagne.</p>
          <p className="text-sm">Partagez le code <strong>{campaign?.join_code}</strong> à vos joueurs pour qu'ils se connectent.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {characters.map((char) => {
            
            // Calculate some derived stats safely
            const hpCurrent = char.hp?.current ?? 0;
            const hpMax = char.hp?.max ?? 1;
            const hpPercent = Math.max(0, Math.min(100, (hpCurrent / hpMax) * 100));
            
            // Color code HP bar
            let hpColor = "bg-green-500";
            if (hpPercent < 50) hpColor = "bg-amber-500";
            if (hpPercent < 20) hpColor = "bg-red-600";
            
            // Calculate AC manually or assume it's precalculated. 
            // In a real app we'd recalculate based on stats/inventory, but for DM view we just show what we have.
            // Let's deduce AC (assuming 10 + dex modifier for simplicity if not stored)
            const dexMod = char.stats?.dex ? Math.floor((char.stats.dex - 10) / 2) : 0;
            const wisMod = char.stats?.wis ? Math.floor((char.stats.wis - 10) / 2) : 0;
            const profBonus = char.level ? Math.ceil(char.level / 4) + 1 : 2;
            const ac = 10 + dexMod; // Approximate
            const passivePerception = 10 + wisMod + profBonus; // Approximate if proficient
            const exhaustion = char.exhaustion || 0;
            const inspiration = char.inspiration || false;
            const deathSaves = char.deathSaves || { successes: 0, failures: 0 };

            return (
              <div key={char.id} className={`bg-slate-900 rounded-xl border overflow-hidden flex flex-col relative transition-all duration-300 ${hpCurrent === 0 ? 'border-red-600 shadow-[0_0_20px_rgba(220,38,38,0.5)]' : 'border-slate-700 shadow-2xl hover:border-purple-500/50'}`}>
                
                {/* STATUS WARNINGS */}
                <div className="absolute top-0 right-0 flex max-w-full overflow-hidden">
                  {inspiration && (
                    <div className="bg-yellow-500 text-yellow-950 text-xs font-bold px-2 py-1 rounded-bl-lg shadow-md" title="Inspiration active">
                      ✦ INSP
                    </div>
                  )}
                  {exhaustion > 0 && (
                    <div className="bg-red-900 text-red-200 text-xs font-bold px-2 py-1 rounded-bl-lg shadow-md border-l border-red-800">
                      Épuisement: {exhaustion}/6
                    </div>
                  )}
                </div>

                <div className="p-4 border-b border-slate-800 bg-slate-850 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full border-2 border-slate-600 bg-slate-900 shrink-0 overflow-hidden">
                    {char.avatar_url ? (
                      <img src={char.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-600 font-bold text-xs" title="Pas d'Avatar">?</div>
                    )}
                  </div>
                  <div className="overflow-hidden">
                    <h2 className="text-2xl font-black text-white truncate">{char.name}</h2>
                    <p className="text-slate-400 text-sm font-medium">{char.race} • {char.class} Niv. {char.level}</p>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-4">
                  {/* HP BAR (Temps Réel) */}
                  <div className="bg-slate-800 rounded-lg p-3 border border-slate-700 shadow-inner">
                    <div className="flex justify-between items-end mb-1">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Points de Vie</span>
                      <span className="font-mono font-bold text-lg text-white">{hpCurrent} <span className="text-slate-500 text-sm">/ {hpMax}</span></span>
                    </div>
                    <div className="h-4 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-950">
                      <div 
                        className={`h-full transition-all duration-500 ease-out ${hpColor}`} 
                        style={{ width: `${hpPercent}%` }}
                      ></div>
                    </div>
                  </div>

                  {/* DEATH SAVES (Pulsing when HP is 0) */}
                  {hpCurrent === 0 && (
                    <div className="bg-red-950/80 p-2 rounded-lg flex justify-between items-center border border-red-800 animate-pulse mt-[-8px]">
                      <span className="text-[10px] text-red-400 font-bold tracking-widest uppercase">Jets de Mort</span>
                      <div className="flex gap-4 font-bold text-xs">
                        <span className="text-green-500">Succès: {deathSaves.successes}</span>
                        <span className="text-red-500">Échecs: {deathSaves.failures}</span>
                      </div>
                    </div>
                  )}

                  {/* QUICK STATS */}
                  <div className="flex gap-2">
                    <div className="flex-1 bg-slate-800 rounded p-2 text-center border border-slate-700">
                      <p className="text-[10px] text-slate-500 uppercase font-black">Classe d'Armure</p>
                      <p className="text-xl font-bold text-sky-400 mt-1">{ac}</p>
                    </div>
                    <div className="flex-1 bg-slate-800 rounded p-2 text-center border border-slate-700">
                      <p className="text-[10px] text-slate-500 uppercase font-black">Perc. Passive</p>
                      <p className="text-xl font-bold text-amber-400 mt-1">{passivePerception}</p>
                    </div>
                  </div>
                  
                  {/* STATS BARS MINI */}
                  <div className="grid grid-cols-3 gap-1 mt-auto">
                    {Object.entries(char.stats || {}).map(([key, val]: [string, any]) => {
                      const mod = Math.floor((val - 10) / 2);
                      return (
                        <div key={key} className="bg-slate-800/50 p-1 rounded text-center">
                          <span className="block text-[9px] uppercase text-slate-500">{key}</span>
                          <span className="block font-bold text-slate-300 text-sm">{val} <span className="text-xs text-slate-500 font-normal">({mod>=0?'+':''}{mod})</span></span>
                        </div>
                      )
                    })}
                  </div>

                </div>
              </div>
            )
          })}
        </div>
      )}
    </main>
  );
}
