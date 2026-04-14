"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getTokenImage } from "../../../lib/tokenUtils";

const getSizeClass = (sizeStr: string) => {
  const s = (sizeStr || "Medium").toLowerCase();
  if (s.includes("tiny") || s.includes("très petit")) return "w-[50%] h-[50%] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10";
  if (s.includes("small") || s.includes("petit")) return "w-[75%] h-[75%] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10";
  if (s.includes("medium") || s.includes("moyen")) return "w-[90%] h-[90%] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10";
  if (s.includes("large") || s.includes("grand")) return "w-[200%] h-[200%] top-0 left-0 z-20";
  if (s.includes("huge") || s.includes("très grand")) return "w-[300%] h-[300%] top-0 left-0 z-30";
  if (s.includes("gargantuan") || s.includes("gigantesque")) return "w-[400%] h-[400%] top-0 left-0 z-40";
  return "w-[90%] h-[90%] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10";
};

const getSpeedInCases = (combatant: any) => {
  if (!combatant) return 6; 
  let speedStr = "30";
  if (typeof combatant.speed === 'string' || typeof combatant.speed === 'number') speedStr = String(combatant.speed);
  else if (combatant.speed?.walk) speedStr = String(combatant.speed.walk);
  else if (combatant.data?.speed?.walk) speedStr = String(combatant.data.speed.walk);
  else if (typeof combatant.data?.speed === 'string') speedStr = String(combatant.data.speed);

  const match = speedStr.match(/(\d+)/);
  let baseCases = 6;
  if (match) baseCases = Math.max(1, Math.floor(parseInt(match[1], 10) / 5));
  
  const hasDashed = (combatant.active_conditions || []).some((c:any) => c.id === "dash" || c.name?.includes("Dash"));
  return hasDashed ? baseCases * 2 : baseCases;
};

const getHpValue = (hpData: any) => {
  if (hpData === null || hpData === undefined) return 1;
  if (typeof hpData === 'object') return hpData.current !== undefined ? Number(hpData.current) : 1;
  const val = Number(hpData);
  return isNaN(val) ? 1 : val;
};

export default function MapTab({ campaign, id }: { campaign: any, id: string }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [characters, setCharacters] = useState<any[]>([]);
  const [groupedMaps, setGroupedMaps] = useState<Record<string, any[]>>({});
  const [zoomLevel, setZoomLevel] = useState(100);
  const [freeMoveMode, setFreeMoveMode] = useState(true);

  useEffect(() => {
    const fetchMaps = async () => {
      try {
        const res = await fetch('/api/maps');
        if (res.ok) setGroupedMaps(await res.json());
      } catch (error) {
        console.error("Erreur de chargement des cartes", error);
      }
    };
    fetchMaps();
  }, []);

  useEffect(() => {
    if (!id) return;
    const fetchChars = async () => {
      const { data, error } = await supabase.from("characters").select("id, name, hp, avatar_url").eq("campaign_id", id);
      if (error) console.error("Erreur de chargement des joueurs", error);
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
    id: c.id, name: c.name, hp: getHpValue(c.hp), is_monster: false, avatar_url: c.avatar_url, speed: "30"
  }));
  const allEntities = [...monsters, ...players];

  const handleSelectDefaultMap = async (url: string) => {
    if (!url) return;
    let selectedMap = null;
    for (const theme in groupedMaps) {
      const found = groupedMaps[theme].find(m => m.url === url);
      if (found) { selectedMap = found; break; }
    }
    const gridX = selectedMap ? selectedMap.gridX : 20;
    const gridY = selectedMap ? selectedMap.gridY : 20;

    try {
      const currentMapState = campaign?.map_state || { tokens: [] };
      await supabase.from('campaigns').update({ map_state: { ...currentMapState, imageUrl: url, gridX, gridY } }).eq('id', id);
      setZoomLevel(100);
    } catch (error: any) { alert("Erreur : " + error.message); }
  };

  const handleMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setIsUploading(true);

    try {
      const fileName = id; 
      await supabase.storage.from('maps').upload(fileName, file, { upsert: true });
      const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fileName);
      const newMapUrl = `${urlData.publicUrl}?t=${Date.now()}`; 

      const currentMapState = campaign?.map_state || { tokens: [] };
      await supabase.from('campaigns').update({ map_state: { ...currentMapState, imageUrl: newMapUrl, gridX: 20, gridY: 20 } }).eq('id', id);
      setZoomLevel(100);
    } catch (error: any) { alert("Erreur : " + error.message); } 
    finally { setIsUploading(false); e.target.value = ''; }
  };

  const handleMapClick = async (x: number, y: number) => {
    const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null };
    const currentTokens = currentMapState.tokens || [];

    if (!selectedTokenId) {
      const tokenHere = currentTokens.find((t: any) => t.x === x && t.y === y);
      if (tokenHere) setSelectedTokenId(tokenHere.id);
      return;
    }

    const existingTokenIndex = currentTokens.findIndex((t: any) => t.id === selectedTokenId);
    let newTokens = [...currentTokens];
    const combatantInfo = allEntities.find((c: any) => c.id === selectedTokenId);

    if (existingTokenIndex >= 0) {
      const existing = newTokens[existingTokenIndex];
      if (existing.x === x && existing.y === y) {
        newTokens.splice(existingTokenIndex, 1);
      } else {
        // NOUVEAU : Calcul de la distance de Manhattan (Losange)
        const dist = Math.abs(x - existing.x) + Math.abs(y - existing.y);
        const maxCases = getSpeedInCases(combatantInfo);

        if (!freeMoveMode && dist > maxCases) {
          if (!confirm(`⚠️ Déplacement de ${dist} cases !\nLa vitesse max est de ${maxCases} cases.\n\nVoulez-vous forcer ce déplacement ?`)) return;
        }
        newTokens[existingTokenIndex] = { id: selectedTokenId, x, y };
      }
    } else {
      newTokens.push({ id: selectedTokenId, x, y });
    }

    await supabase.from('campaigns').update({ map_state: { ...currentMapState, tokens: newTokens } }).eq('id', id);
    setSelectedTokenId(null);
  };

  const handleClearTokens = async () => {
    if (!confirm("Voulez-vous vraiment retirer tous les pions de la carte ?")) return;
    const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null };
    await supabase.from('campaigns').update({ map_state: { ...currentMapState, tokens: [] } }).eq('id', id);
  };

  const currentImageUrl = campaign?.map_state?.imageUrl;
  const currentTokens = campaign?.map_state?.tokens || [];
  const gridX = campaign?.map_state?.gridX || 20;
  const gridY = campaign?.map_state?.gridY || 20;

  const activeTokenOnMap = selectedTokenId ? currentTokens.find((t: any) => t.id === selectedTokenId) : null;
  const activeTokenInfo = selectedTokenId ? allEntities.find((c: any) => c.id === selectedTokenId) : null;
  const activeMaxCases = activeTokenInfo ? getSpeedInCases(activeTokenInfo) : 0;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col h-[calc(100vh-8rem)] overflow-hidden animate-in fade-in relative">
      <div className="p-4 bg-slate-800 border-b border-slate-700 flex justify-between items-center shadow-md z-10 shrink-0 overflow-x-auto">
        <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest flex items-center gap-2 whitespace-nowrap">🗺️ Cartographie</h2>
        
        <div className="flex items-center gap-3 shrink-0">
          <button 
            onClick={() => setFreeMoveMode(!freeMoveMode)} 
            className={`font-bold py-2 px-3 rounded-lg shadow-lg transition-colors text-sm flex items-center gap-1 border ${freeMoveMode ? 'bg-emerald-900/50 text-emerald-300 hover:bg-emerald-800 border-emerald-500' : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border-slate-600'}`}
          >
            {freeMoveMode ? '🔓 Placement Libre' : '🔒 Combat Strict'}
          </button>

          <button onClick={handleClearTokens} className="bg-slate-900 hover:bg-red-900/50 text-slate-300 hover:text-red-400 border border-slate-600 hover:border-red-500 font-bold py-2 px-3 rounded-lg shadow-lg transition-colors text-sm flex items-center gap-1">
            🧹
          </button>
          
          <select 
            onChange={(e) => { handleSelectDefaultMap(e.target.value); e.target.value = ""; }}
            className="bg-slate-900 border border-slate-600 text-slate-200 text-sm font-bold rounded-lg p-2 focus:outline-none focus:border-blue-500 cursor-pointer shadow-lg max-w-[200px]"
            defaultValue=""
          >
            <option value="" disabled>🗺️ {Object.keys(groupedMaps).length > 0 ? "Cartes..." : "Aucune"}</option>
            {Object.entries(groupedMaps).map(([theme, maps]) => (
              <optgroup key={theme} label={theme}>
                {maps.map((map, idx) => (
                  <option key={idx} value={map.url}>{map.name} ({map.gridX}x{map.gridY})</option>
                ))}
              </optgroup>
            ))}
          </select>

          <label className="bg-blue-700 hover:bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-lg cursor-pointer transition-colors text-sm whitespace-nowrap">
            {isUploading ? "..." : "Importer"}
            <input type="file" accept="image/*" className="hidden" disabled={isUploading} onChange={handleMapUpload} />
          </label>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden relative">
        <div className="w-48 bg-slate-900 border-r border-slate-800 p-4 flex flex-col gap-2 overflow-y-auto shrink-0 z-10 shadow-xl">
          <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-2 border-b border-slate-700 pb-2">Entités</h3>
          {allEntities.map((ent: any) => {
            const entityImage = ent.avatar_url || getTokenImage(ent.name, ent.id, ent.is_monster);
            return (
              <div 
                key={ent.id} 
                onClick={() => setSelectedTokenId(selectedTokenId === ent.id ? null : ent.id)} 
                className={`p-2 rounded-lg text-sm font-bold cursor-pointer transition-colors flex items-center gap-2 border ${selectedTokenId === ent.id ? 'bg-blue-900/50 border-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}
              >
                <div className={`w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-slate-950 border ${ent.is_monster ? 'border-red-500/50' : 'border-blue-500/50'}`}>
                  {entityImage ? <img src={entityImage} className="w-full h-full object-cover" alt={ent.name} /> : <span className="text-lg">{ent.is_monster ? '👹' : '👤'}</span>}
                </div>
                <span className="truncate flex-1">{ent.name}</span>
                {ent.is_monster && ent.hp <= 0 && <span className="text-xs">💀</span>}
              </div>
            );
          })}
        </div>

        <div className="flex-1 overflow-auto bg-slate-950 p-4 relative custom-scrollbar flex">
          {currentImageUrl ? (
            <div 
              className="relative m-auto border-4 border-slate-800 rounded-xl shadow-2xl shrink-0 transition-all duration-300 origin-top-left"
              style={{ width: `${zoomLevel}%`, minWidth: '800px' }}
            >
              <div className="relative w-full h-full">
                <img src={currentImageUrl} alt="Battlemap" className="w-full h-auto opacity-90 block pointer-events-none" />
                
                <div 
                  className="absolute inset-0 grid"
                  style={{ gridTemplateColumns: `repeat(${gridX}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${gridY}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: gridX * gridY }).map((_, i) => {
                    const x = i % gridX; const y = Math.floor(i / gridX);
                    const tokenHere = currentTokens.find((t: any) => t.x === x && t.y === y);
                    const combatantInfo = tokenHere ? allEntities.find((c: any) => c.id === tokenHere.id) : null;
                    const sizeClass = combatantInfo ? getSizeClass(combatantInfo.size || combatantInfo.data?.size) : '';

                    let isReachable = false;
                    let isSelf = false;
                    if (activeTokenOnMap) {
                      // NOUVEAU : Calcul de la distance de Manhattan (Losange) pour l'affichage vert
                      const dist = Math.abs(x - activeTokenOnMap.x) + Math.abs(y - activeTokenOnMap.y);
                      if (dist > 0 && dist <= activeMaxCases) isReachable = true;
                      if (dist === 0) isSelf = true;
                    }

                    const tileBg = isSelf 
                      ? "bg-blue-500/40 border-blue-400 z-10" 
                      : isReachable 
                        ? "bg-emerald-500/30 hover:bg-emerald-500/50 border-emerald-500/50 z-0" 
                        : "border-white/5 hover:bg-white/20 z-0";

                    return (
                      <div key={i} onClick={() => handleMapClick(x, y)} className={`border transition-colors cursor-pointer relative ${tileBg}`}>
                        {combatantInfo && (
                          <div className={`absolute rounded-full border-2 shadow-black/50 shadow-lg text-lg transition-all duration-300 overflow-hidden ${sizeClass} ${combatantInfo.is_monster ? 'bg-slate-900 border-red-500' : 'bg-blue-600 border-blue-300'} ${combatantInfo.is_monster && combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''}`} title={combatantInfo.name}>
                            {combatantInfo.is_monster && combatantInfo.hp <= 0 ? (
                               <div className="w-full h-full flex items-center justify-center">💀</div>
                            ) : (
                              (() => {
                                if (combatantInfo.avatar_url) return <img src={combatantInfo.avatar_url} className="w-full h-full object-cover bg-slate-800" alt="" />;
                                const faToken = getTokenImage(combatantInfo.name, combatantInfo.id, combatantInfo.is_monster);
                                if (faToken) return <img src={faToken} className="w-full h-full object-cover bg-slate-800" alt="" />;
                                return <div className="w-full h-full flex items-center justify-center font-bold bg-slate-800 text-white">{combatantInfo.is_monster ? '👹' : '👤'}</div>;
                              })()
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex m-auto items-center justify-center text-slate-600 font-bold uppercase tracking-widest text-center p-8">
              La table est vide...
            </div>
          )}
        </div>
      </div>

      {currentImageUrl && (
        <div className="fixed bottom-8 right-8 bg-slate-800/90 backdrop-blur border border-slate-700 rounded-lg shadow-2xl p-2 flex items-center gap-3 z-[100]">
          <button onClick={() => setZoomLevel(prev => Math.max(30, prev - 20))} className="w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white font-black transition-colors">-</button>
          <span className="text-sm font-bold text-slate-300 w-12 text-center">{zoomLevel}%</span>
          <button onClick={() => setZoomLevel(prev => prev + 20)} className="w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white font-black transition-colors">+</button>
          <div className="w-px h-6 bg-slate-600 mx-1"></div>
          <button onClick={() => setZoomLevel(100)} className="px-2 py-1 text-xs font-bold text-slate-400 hover:text-white transition-colors uppercase">Reset</button>
        </div>
      )}
    </div>
  );
}