"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function MapTab({ campaign, id }: { campaign: any, id: string }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [characters, setCharacters] = useState<any[]>([]);

  useEffect(() => {
    if (!id) return;
    
    const fetchChars = async () => {
      const { data } = await supabase.from("characters").select("id, name, hp, avatar_url").eq("campaign_id", id);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-dm-chars-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [id]);

  const monsters = (campaign?.combat_state?.combatants || []).filter((c: any) => c.is_monster);
  const players = characters.map((c: any) => ({
    id: c.id, name: c.name, hp: c.hp?.current || 0, is_monster: false, avatar_url: c.avatar_url
  }));
  const allEntities = [...monsters, ...players];

  const handleMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const file = e.target.files[0];
    setIsUploading(true);

    try {
      const fileName = id; // On utilise l'ID de la campagne pour écraser proprement
      const { error: uploadError } = await supabase.storage
        .from('maps')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fileName);
      const newMapUrl = `${urlData.publicUrl}?t=${Date.now()}`; // Anti-cache

      // CORRECTION : On met à jour map_state.imageUrl
      const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null };
      const { error: dbError } = await supabase
        .from('campaigns')
        .update({ map_state: { ...currentMapState, imageUrl: newMapUrl } })
        .eq('id', id);

      if (dbError) throw dbError;

    } catch (error: any) {
      alert("Erreur lors de l'envoi de la carte : " + error.message);
    } finally {
      setIsUploading(false);
      e.target.value = ''; 
    }
  };

  const handleMapClick = async (x: number, y: number) => {
    if (!selectedTokenId) return;

    // CORRECTION : On lit depuis map_state.tokens
    const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null };
    const currentTokens = currentMapState.tokens || [];
    
    const existingTokenIndex = currentTokens.findIndex((t: any) => t.id === selectedTokenId);
    let newTokens = [...currentTokens];

    if (existingTokenIndex >= 0) {
      if (newTokens[existingTokenIndex].x === x && newTokens[existingTokenIndex].y === y) {
        newTokens.splice(existingTokenIndex, 1);
      } else {
        newTokens[existingTokenIndex] = { id: selectedTokenId, x, y };
      }
    } else {
      newTokens.push({ id: selectedTokenId, x, y });
    }

    // CORRECTION : On sauvegarde dans map_state
    await supabase
      .from('campaigns')
      .update({ map_state: { ...currentMapState, tokens: newTokens } })
      .eq('id', id);
      
    setSelectedTokenId(null);
  };

  const currentImageUrl = campaign?.map_state?.imageUrl;
  const currentTokens = campaign?.map_state?.tokens || [];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col h-[calc(100vh-8rem)] overflow-hidden animate-in fade-in">
      <div className="p-4 bg-slate-800 border-b border-slate-700 flex justify-between items-center shadow-md z-10 shrink-0">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest flex items-center gap-2">🗺️ Cartographie</h2>
          <label className="bg-blue-700 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-lg cursor-pointer transition-colors text-sm">
            {isUploading ? "Chargement..." : "Changer la Carte"}
            <input type="file" accept="image/*" className="hidden" disabled={isUploading} onChange={handleMapUpload} />
          </label>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-48 bg-slate-900 border-r border-slate-800 p-4 flex flex-col gap-2 overflow-y-auto shrink-0 z-10 shadow-xl">
          <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-2 border-b border-slate-700 pb-2">Entités</h3>
          {allEntities.map((ent: any) => (
            <div key={ent.id} onClick={() => setSelectedTokenId(ent.id)} className={`p-2 rounded-lg text-sm font-bold cursor-pointer transition-colors flex items-center gap-2 border ${selectedTokenId === ent.id ? 'bg-blue-900/50 border-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}>
               <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-slate-900 border border-slate-600">
                 {ent.avatar_url ? <img src={ent.avatar_url} className="w-full h-full object-cover" alt="Avatar" /> : (ent.is_monster ? '👹' : '👤')}
               </div>
               <span className="truncate">{ent.name}</span>
            </div>
          ))}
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
    </div>
  );
}