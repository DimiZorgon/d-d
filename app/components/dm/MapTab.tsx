"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function MapTab({ campaign, id }: { campaign: any, id: string }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [characters, setCharacters] = useState<any[]>([]); // Liste des joueurs

  // Récupération des joueurs de la campagne (Temps réel)
  useEffect(() => {
    if (!id) return;
    
    const fetchChars = async () => {
      const { data } = await supabase.from("characters").select("id, name, hp").eq("campaign_id", id);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-dm-chars-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [id]);

  // On fusionne les Monstres (du combat) et les Joueurs (de la base)
  const monsters = (campaign?.combat_state?.combatants || []).filter((c: any) => c.is_monster);
  const players = characters.map((c: any) => ({
    id: c.id,
    name: c.name,
    hp: c.hp?.current || 0,
    is_monster: false,
    size: 'Moyen'
  }));
  const allEntities = [...players, ...monsters];

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `map-${id}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage.from('maps').upload(fileName, file);
      if (uploadError) throw new Error("Impossible d'envoyer l'image.");

      const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fileName);
      const publicUrl = urlData.publicUrl;

      const newMapState = { ...(campaign?.map_state || {}), imageUrl: publicUrl };
      await supabase.from("campaigns").update({ map_state: newMapState }).eq("id", id);
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleMapClick = async (x: number, y: number) => {
    if (!selectedTokenId) return alert("Sélectionnez d'abord un pion à placer dans la liste à gauche !");

    let currentTokens = campaign?.map_state?.tokens || [];
    currentTokens = currentTokens.filter((t: any) => t.id !== selectedTokenId);

    const newToken = { id: selectedTokenId, x, y };
    const newMapState = { ...campaign?.map_state, tokens: [...currentTokens, newToken] };

    await supabase.from("campaigns").update({ map_state: newMapState }).eq("id", id);
    setSelectedTokenId(null);
  };

  const clearMap = async () => {
    if (!window.confirm("Effacer la carte pour tout le monde ?")) return;
    await supabase.from("campaigns").update({ map_state: { imageUrl: null, tokens: [] } }).eq("id", id);
  };

  const gridX = 20;
  const gridY = 15;

  return (
    <div className="flex flex-col gap-4 animate-in fade-in max-w-6xl">
      <div className="flex justify-between items-center bg-slate-900 p-4 rounded-xl border border-slate-700">
        <h2 className="text-2xl font-black text-blue-500">Plateau Tactique <span className="text-sm font-normal text-slate-400">(1 case = 1,5m)</span></h2>
        <div className="flex gap-4">
          <label className={`font-bold py-2 px-4 rounded cursor-pointer transition-colors shadow-lg ${isUploading ? 'bg-slate-600 text-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}>
            {isUploading ? "Envoi en cours..." : "Importer une Carte"}
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" disabled={isUploading} />
          </label>
          <button onClick={clearMap} className="bg-red-900/50 text-red-500 hover:bg-red-800 hover:text-white font-bold py-2 px-4 rounded transition-colors">
            Vider la carte
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 h-[600px]">
        <div className="w-full md:w-64 bg-slate-900 p-4 rounded-xl border border-slate-700 h-full overflow-y-auto custom-scrollbar">
          <h3 className="font-bold text-slate-400 uppercase text-xs mb-4 tracking-widest">Pions disponibles</h3>
          <div className="flex flex-col gap-2">
            {/* On utilise allEntities ici ! */}
            {allEntities.map((c: any) => (
              <button
                key={c.id}
                onClick={() => setSelectedTokenId(c.id)}
                className={`p-2 text-left rounded-lg font-bold border transition-all truncate ${selectedTokenId === c.id ? 'bg-blue-600 border-blue-400 text-white shadow-[0_0_10px_rgba(59,130,246,0.5)] scale-105' : 'bg-slate-800 border-slate-600 text-slate-300 hover:border-slate-400'}`}
              >
                {c.is_monster ? '👹' : '👤'} {c.name} {c.hp <= 0 && '💀'}
              </button>
            ))}
            {allEntities.length === 0 && (
              <p className="text-xs text-slate-500 italic">Aucun joueur ou monstre trouvé.</p>
            )}
          </div>
        </div>

        <div className="flex-1 bg-slate-950 border-2 border-slate-700 rounded-xl overflow-y-auto custom-scrollbar relative h-full">
            {campaign?.map_state?.imageUrl ? (
                <div className="relative w-full h-auto">
                {/* La vraie balise image qui garde ses proportions ! */}
                <img 
                    src={campaign.map_state.imageUrl} 
                    alt="Carte tactique" 
                    className="w-full h-auto block" 
                />
                
                {/* La grille qui se plaque par-dessus */}
                <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${gridX}, 1fr)`, gridTemplateRows: `repeat(${gridY}, 1fr)` }}>
                    {Array.from({ length: gridX * gridY }).map((_, i) => {
                    const x = i % gridX;
                    const y = Math.floor(i / gridX);
                    const tokenHere = campaign.map_state.tokens?.find((t: any) => t.x === x && t.y === y);
                    
                    // On cherche dans allEntities
                    const combatantInfo = tokenHere ? allEntities.find((c: any) => c.id === tokenHere.id) : null;

                    const isLarge = combatantInfo?.size === 'Grand' || combatantInfo?.size === 'Large';
                    const sizeClass = isLarge ? 'w-16 h-16 z-10' : 'w-8 h-8 z-0';

                    return (
                        <div key={i} onClick={() => handleMapClick(x, y)} className="border border-white/10 hover:bg-white/20 transition-colors flex items-center justify-center cursor-pointer relative">
                        {combatantInfo && (
                            <div className={`absolute rounded-full border-2 flex items-center justify-center shadow-black/50 shadow-lg text-lg transition-all duration-300 ${sizeClass} ${combatantInfo.is_monster ? 'bg-red-600 border-red-300' : 'bg-blue-600 border-blue-300'} ${combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''}`} title={combatantInfo.name}>
                            {combatantInfo.hp <= 0 ? '💀' : (combatantInfo.is_monster ? '👹' : '👤')}
                            </div>
                        )}
                        </div>
                    );
                    })}
                </div>
                </div>
            ) : (
                <div className="flex min-h-[400px] h-full items-center justify-center text-slate-600 font-bold uppercase tracking-widest text-center p-8">
                La table est vide.<br />Importez une image pour commencer.
                </div>
            )}
            </div>
      </div>
    </div>
  );
}