"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

type DMTab = "campaign" | string; 

export default function DMDashboard() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();

  const [campaign, setCampaign] = useState<any>(null);
  const [characters, setCharacters] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<DMTab>("campaign");
  const [loading, setLoading] = useState(true);
  
  // NOUVEAU : LE JOURNAL DU MD
  const [logs, setLogs] = useState<any[]>([]);
  const [dmMessage, setDmMessage] = useState("");

  useEffect(() => {
    if (!id) return;
    fetchData();

    // On charge l'historique du journal
    supabase.from("campaign_logs").select("*").eq("campaign_id", id).order("created_at", { ascending: false }).limit(30)
      .then(({data}) => setLogs(data || []));

    // REALTIME : On écoute les persos, la campagne, ET le journal !
    const channel = supabase.channel(`dm-view-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "characters", filter: `campaign_id=eq.${id}` }, () => fetchData())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${id}` }, (payload) => setCampaign(payload.new))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "campaign_logs", filter: `campaign_id=eq.${id}` }, (payload) => {
        setLogs((prev) => [payload.new, ...prev].slice(0, 30)); // Ajoute le nouveau message instantanément
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [id]);

  const fetchData = async () => {
    try {
      const { data: camp } = await supabase.from("campaigns").select("*").eq("id", id).single();
      const { data: chars } = await supabase.from("characters").select("*").eq("campaign_id", id);
      setCampaign(camp);
      setCharacters(chars || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const toggleCombat = async () => {
    await supabase.from("campaigns").update({ in_combat: !campaign.in_combat }).eq("id", id);
  };

  const updateCharacterStat = async (charId: string, updates: any) => {
    await supabase.from("characters").update(updates).eq("id", charId);
  };

  // NOUVEAU : ENVOYER UN MESSAGE DEPUIS LE MD
  const handleSendLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmMessage.trim()) return;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: `👑 MD : ${dmMessage}` });
    setDmMessage("");
  };

  if (loading) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-purple-500 font-black">CHARGEMENT...</div>;

  const activeChar = characters.find(c => c.id === activeTab);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-200 flex flex-col md:flex-row h-screen overflow-hidden">
      
      {/* SIDEBAR NAVIGATION */}
      <nav className="w-full md:w-64 bg-slate-900 border-r border-purple-900/30 p-4 flex flex-col gap-2 overflow-y-auto">
        <h2 className="text-xs font-black text-purple-500 uppercase tracking-widest mb-4">Maîtrise</h2>
        <button onClick={() => setActiveTab("campaign")} className={`text-left px-4 py-3 rounded-lg font-bold transition-all ${activeTab === "campaign" ? "bg-purple-600 text-white shadow-lg shadow-purple-900/20" : "hover:bg-slate-800 text-slate-400"}`}>
          🏰 Table de Jeu
        </button>

        <h2 className="text-xs font-black text-slate-500 uppercase tracking-widest mt-8 mb-4">Joueurs Connectés</h2>
        {characters.map(char => (
          <button key={char.id} onClick={() => setActiveTab(char.id)} className={`text-left px-4 py-3 rounded-lg font-bold transition-all flex justify-between items-center ${activeTab === char.id ? "bg-red-900/40 border border-red-500 text-red-200" : "hover:bg-slate-800 text-slate-400"}`}>
            <span className="truncate">{char.name}</span>
            <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded">Niv {char.level}</span>
          </button>
        ))}
      </nav>

      {/* ZONE CENTRALE */}
      <section className="flex-1 p-8 overflow-y-auto bg-slate-950">
        
        {activeTab === "campaign" && (
          <div className="max-w-4xl">
            <header className="mb-12">
              <h1 className="text-5xl font-black text-white mb-2">{campaign?.name}</h1>
              <div className="flex items-center gap-6">
                <span className="text-purple-400 font-mono text-xl tracking-tighter">CODE: {campaign?.join_code}</span>
                <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${campaign?.in_combat ? 'bg-red-900/20 border-red-500 text-red-500' : 'bg-green-900/20 border-green-500 text-green-500'}`}>
                  <span className="text-xs font-bold uppercase">{campaign?.in_combat ? 'En Combat' : 'Exploration'}</span>
                </div>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
                <h3 className="text-xl font-bold mb-6 text-purple-400">Contrôles du Maître</h3>
                <button onClick={toggleCombat} className={`w-full py-4 rounded-xl font-black text-xl transition-all shadow-xl ${campaign?.in_combat ? 'bg-slate-800 text-slate-400 border border-slate-700' : 'bg-red-600 hover:bg-red-500 text-white animate-bounce-slow'}`}>
                  {campaign?.in_combat ? "🛑 ARRÊTER LE COMBAT" : "⚔️ LANCER L'INITIATIVE"}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeChar && (
          <div className="max-w-4xl">
            <header className="flex justify-between items-center mb-8 border-b border-slate-800 pb-6">
              <div>
                <h1 className="text-4xl font-black text-red-500">{activeChar.name}</h1>
                <p className="text-slate-400">{activeChar.race} • {activeChar.class} • Niveau {activeChar.level}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 uppercase font-black">Expérience</p>
                <div className="flex items-center gap-3">
                  <button onClick={() => updateCharacterStat(activeChar.id, { xp: Math.max(0, activeChar.xp - 10) })} className="bg-slate-800 p-1 rounded">-</button>
                  <span className="text-2xl font-mono font-bold text-blue-400">{activeChar.xp}</span>
                  <button onClick={() => updateCharacterStat(activeChar.id, { xp: activeChar.xp + 10 })} className="bg-slate-800 p-1 rounded">+</button>
                </div>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">❤️ Points de Vie</h3>
                <div className="flex items-center justify-between bg-slate-950 p-4 rounded-xl border border-slate-800 mb-4">
                  <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.max(0, activeChar.hp.current - 1) } })} className="w-12 h-12 bg-red-900/40 text-red-500 rounded-lg text-2xl font-black">-</button>
                  <div className="text-center">
                    <span className="text-4xl font-mono font-black text-white">{activeChar.hp.current}</span>
                    <span className="text-slate-600 text-xl ml-2">/ {activeChar.hp.max}</span>
                  </div>
                  <button onClick={() => updateCharacterStat(activeChar.id, { hp: { ...activeChar.hp, current: Math.min(activeChar.hp.max, activeChar.hp.current + 1) } })} className="w-12 h-12 bg-green-900/40 text-green-500 rounded-lg text-2xl font-black">+</button>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
                <h3 className="text-lg font-bold mb-4 flex items-center gap-2">💰 Bourse du Joueur</h3>
                <div className="grid grid-cols-5 gap-2">
                  {['pc', 'pa', 'pe', 'po', 'pp'].map((coin) => (
                    <div key={coin} className="flex flex-col items-center bg-slate-950 p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] font-black uppercase text-slate-500">{coin}</span>
                      <div className="flex flex-col items-center gap-1 mt-1">
                        <button onClick={() => updateCharacterStat(activeChar.id, { currency: { ...activeChar.currency, [coin]: activeChar.currency[coin] + 1 } })} className="text-xs text-slate-400">+</button>
                        <span className="font-bold text-white font-mono">{activeChar.currency[coin]}</span>
                        <button onClick={() => updateCharacterStat(activeChar.id, { currency: { ...activeChar.currency, [coin]: Math.max(0, activeChar.currency[coin] - 1) } })} className="text-xs text-slate-400">-</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 🔴 NOUVEAU : LA COLONNE JOURNAL DU MD */}
      <aside className="w-full md:w-80 bg-slate-900 border-l border-purple-900/30 p-6 flex flex-col h-full">
        <h2 className="text-xl font-black text-purple-500 mb-4 uppercase tracking-widest border-b border-purple-900/30 pb-2">Journal de Table</h2>
        
        <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-2 custom-scrollbar mb-4">
          {logs.length === 0 ? <p className="text-slate-500 italic text-sm text-center mt-10">Le silence règne...</p> : 
            logs.map((log, i) => (
              <div key={log.id} className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-purple-900/40 border border-purple-500/30 text-purple-200' : 'bg-slate-800 text-slate-400'}`}>
                {log.message}
              </div>
            ))
          }
        </div>

        <form onSubmit={handleSendLog} className="flex gap-2">
          <input type="text" value={dmMessage} onChange={e => setDmMessage(e.target.value)} placeholder="Message au groupe..." className="flex-1 bg-slate-950 border border-slate-700 rounded p-2 text-sm focus:outline-none focus:border-purple-500" />
          <button type="submit" className="bg-purple-700 hover:bg-purple-600 px-3 rounded font-bold text-sm">Envoyer</button>
        </form>
      </aside>

    </main>
  );
}