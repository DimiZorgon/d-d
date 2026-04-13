"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function MapTab({ campaign, playerId }: { campaign: any, playerId: string }) {
  const [characters, setCharacters] = useState<any[]>([]);

  useEffect(() => {
    if (!campaign?.id) return;
    
    const fetchChars = async () => {
      const { data } = await supabase.from("characters").select("id, name, hp, avatar_url").eq("campaign_id", campaign.id);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-play-chars-${campaign.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${campaign.id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [campaign?.id]);

  const monsters = (campaign?.combat_state?.combatants || []).filter((c: any) => c.is_monster);
  const players = characters.map((c: any) => ({
    id: c.id, name: c.name, hp: c.hp?.current || 0, is_monster: false, avatar_url: c.avatar_url
  }));
  const allEntities = [...monsters, ...players];

  const handleMapClick = async (x: number, y: number) => {
    const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null };
    const currentTokens = currentMapState.tokens || [];
    
    const existingTokenIndex = currentTokens.findIndex((t: any) => t.id === playerId);
    let newTokens = [...currentTokens];

    if (existingTokenIndex >= 0) {
      if (newTokens[existingTokenIndex].x === x && newTokens[existingTokenIndex].y === y) {
        newTokens.splice(existingTokenIndex, 1);
      } else {
        newTokens[existingTokenIndex] = { id: playerId, x, y };
      }
    } else {
      newTokens.push({ id: playerId, x, y });
    }

    await supabase
      .from('campaigns')
      .update({ map_state: { ...currentMapState, tokens: newTokens } })
      .eq('id', campaign.id);
  };

  const currentImageUrl = campaign?.map_state?.imageUrl;
  const currentTokens = campaign?.map_state?.tokens || [];

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl flex flex-col h-full overflow-hidden animate-in fade-in">
      <div className="p-3 bg-slate-800 border-b border-slate-700 flex justify-between items-center shadow-md z-10 shrink-0">
        <h2 className="text-lg font-black text-blue-400 uppercase tracking-widest flex items-center gap-2">
          🗺️ Plateau Tactique
        </h2>
      </div>

      <div className="flex-1 overflow-auto bg-slate-950 p-4 relative custom-scrollbar flex">
          {currentImageUrl ? (
            <div className="relative m-auto border-4 border-slate-800 rounded-xl overflow-hidden shadow-2xl shrink-0">
              {/* L'image est bloquée à 1500px max pour ne pas exploser l'écran, mais reste très grande */}
              <img src={currentImageUrl} alt="Battlemap" className="w-full max-w-[1500px] h-auto opacity-80 block" />
              
              {/* La grille adaptative (minmax à 0 permet de ne pas déborder de l'image) */}
              <div className="absolute inset-0 grid grid-cols-[repeat(20,minmax(0,1fr))] grid-rows-[repeat(20,minmax(0,1fr))]">
                {Array.from({ length: 400 }).map((_, i) => {
                  const x = i % 20; const y = Math.floor(i / 20);
                  const tokenHere = currentTokens.find((t: any) => t.x === x && t.y === y);
                  const combatantInfo = tokenHere ? allEntities.find((c: any) => c.id === tokenHere.id) : null;
                  
                  const isLarge = combatantInfo?.size === 'Grand' || combatantInfo?.size === 'Large';
                  // Les pions s'adaptent un peu à la taille de l'écran
                  const sizeClass = isLarge ? 'w-12 h-12 md:w-16 md:h-16 z-10' : 'w-6 h-6 md:w-8 md:h-8 z-0';

                  return (
                    <div key={i} onClick={() => handleMapClick(x, y)} className="border border-white/20 hover:bg-white/30 transition-colors flex items-center justify-center cursor-pointer relative">
                      {combatantInfo && (
                        <div className={`absolute rounded-full border-2 flex items-center justify-center shadow-black/50 shadow-lg text-lg transition-all duration-300 overflow-hidden ${sizeClass} ${combatantInfo.is_monster ? 'bg-red-600 border-red-300' : 'bg-blue-600 border-blue-300'} ${combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''}`} title={combatantInfo.name}>
                          {combatantInfo.hp <= 0 ? '💀' : (
                            combatantInfo.avatar_url ? (
                              <img src={combatantInfo.avatar_url} className="w-full h-full object-cover" alt="Avatar" />
                            ) : (
                              combatantInfo.is_monster ? '👹' : '👤'
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex m-auto items-center justify-center text-slate-600 font-bold uppercase tracking-widest text-center p-8">
              La table est vide...
            </div>
          )}
        </div>
    </div>
  );
}