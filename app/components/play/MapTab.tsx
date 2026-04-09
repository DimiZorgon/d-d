"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function MapTab({ campaign, playerId }: { campaign: any, playerId: string }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [characters, setCharacters] = useState<any[]>([]);

  // Récupération de la liste des joueurs
  useEffect(() => {
    if (!campaign?.id) return;
    
    const fetchChars = async () => {
      const { data } = await supabase.from("characters").select("id, name, hp").eq("campaign_id", campaign.id);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-play-chars-${campaign.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${campaign.id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [campaign?.id]);

  // Fusion des joueurs et des monstres
  const monsters = (campaign?.combat_state?.combatants || []).filter((c: any) => c.is_monster);
  const players = characters.map((c: any) => ({
    id: c.id,
    name: c.name,
    hp: c.hp?.current || 0,
    is_monster: false,
    size: 'Moyen'
  }));
  const allEntities = [...players, ...monsters];

  const handleMapClick = async (x: number, y: number) => {
    if (selectedTokenId !== playerId) return alert("Vous ne pouvez déplacer que votre propre pion !");

    let currentTokens = campaign?.map_state?.tokens || [];
    currentTokens = currentTokens.filter((t: any) => t.id !== playerId);

    const newToken = { id: playerId, x, y };
    const newMapState = { ...campaign?.map_state, tokens: [...currentTokens, newToken] };

    await supabase.from("campaigns").update({ map_state: newMapState }).eq("id", campaign.id);
    setSelectedTokenId(null);
  };

  const gridX = 20;
  const gridY = 15;

  return (
    <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 animate-in fade-in">
      <h2 className="text-2xl font-black mb-6 text-blue-500 border-b border-slate-600 pb-2 flex flex-col md:flex-row md:justify-between md:items-center gap-4">
        <span>Plateau Tactique <span className="text-sm font-normal text-slate-400">(1,5m / case)</span></span>

        <button
          onClick={() => setSelectedTokenId(playerId)}
          className={`text-sm px-4 py-2 rounded-lg font-bold transition-all ${selectedTokenId === playerId ? 'bg-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.8)] animate-pulse' : 'bg-slate-700 text-slate-300 hover:bg-slate-600 border border-slate-600'}`}
        >
          🖐️ Déplacer mon pion
        </button>
      </h2>

      <div className="w-full bg-slate-950 border-2 border-slate-700 rounded-xl overflow-y-auto custom-scrollbar relative h-[400px] md:h-[600px]">
        {campaign?.map_state?.imageUrl ? (
          
          <div className="relative w-full h-auto">
            {/* Nouveau conteneur relatif qui s'adapte à l'image */}
            
            {/* La vraie image qui conserve ses proportions */}
            <img 
              src={campaign.map_state.imageUrl} 
              alt="Carte tactique" 
              className="w-full h-auto block" 
            />
            
            {/* La grille plaquée par-dessus */}
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${gridX}, 1fr)`, gridTemplateRows: `repeat(${gridY}, 1fr)` }}>
              {Array.from({ length: gridX * gridY }).map((_, i) => {
                const x = i % gridX;
                const y = Math.floor(i / gridX);

                const tokenHere = campaign.map_state.tokens?.find((t: any) => t.x === x && t.y === y);
                
                // Recherche dans allEntities
                const combatantInfo = tokenHere ? allEntities.find((c: any) => c.id === tokenHere.id) : null;

                const isLarge = combatantInfo?.size === 'Grand' || combatantInfo?.size === 'Large';
                const sizeClass = isLarge ? 'w-16 h-16 z-10' : 'w-8 h-8 z-0';

                return (
                  <div key={i} onClick={() => handleMapClick(x, y)} className="border border-white/5 hover:bg-white/20 transition-colors flex items-center justify-center cursor-pointer relative">
                    {combatantInfo && (
                      <div className={`absolute rounded-full border-2 flex items-center justify-center shadow-black/50 shadow-lg text-lg transition-all duration-300 ${sizeClass} ${combatantInfo.is_monster ? 'bg-red-900 border-red-500' : 'bg-blue-600 border-blue-300'} ${combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''} ${combatantInfo.id === playerId ? 'ring-4 ring-yellow-400' : ''}`} title={combatantInfo.name}>
                        {combatantInfo.hp <= 0 ? '💀' : (combatantInfo.is_monster ? '👹' : '👤')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          
        ) : (
          <div className="flex h-full min-h-[400px] items-center justify-center text-slate-500 font-bold uppercase tracking-widest text-center p-4">
            Le Maître du Donjon prépare la carte...
          </div>
        )}
      </div>
    </div>
  );
}