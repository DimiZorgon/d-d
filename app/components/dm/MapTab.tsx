"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getTokenImage } from "../../../lib/tokenUtils";
import { getConditionFlags } from "../../../lib/conditionEngine";

const getSizeClass = (sizeStr: string) => {
  if (!sizeStr) return 'w-full h-full';
  const size = sizeStr.toLowerCase();
  if (size.includes('large') || size.includes('grand')) return 'w-[200%] h-[200%] -ml-[50%] -mt-[50%]';
  if (size.includes('huge') || size.includes('très grand')) return 'w-[300%] h-[300%] -ml-[100%] -mt-[100%]';
  if (size.includes('gargantuan') || size.includes('gigantesque')) return 'w-[400%] h-[400%] -ml-[150%] -mt-[150%]';
  return 'w-full h-full';
};

const extractNumber = (str: any) => {
  if (!str) return 1;
  const match = String(str).match(/(\d+)/);
  const val = match ? parseInt(match[1]) : 1;
  return isNaN(val) ? 1 : val;
};

const isTileInAoE = (startX: number, startY: number, x: number, y: number, req: any): boolean => {
    if (!req) return false;
    const radius = req.sizeCases;
    const source = req.source;
    
    if (req.type === 'single') {
        if (req.maxRange && source) {
            const dist = Math.abs(startX - source.x) + Math.abs(startY - source.y);
            if (dist > req.maxRange) return false; 
        }
        return x === startX && y === startY;
    }                
    if (req.type === 'circle' || req.type === 'sphere' || req.type === 'radius') {
        const distSq = (x - startX)**2 + (y - startY)**2;
        return distSq <= Math.pow(Math.max(1, radius), 2);
    } 
    else if (req.type === 'line') {
        if (source) {
            const dx = startX - source.x;
            const dy = startY - source.y;
            const lenSq = dx * dx + dy * dy;
            if (lenSq === 0) return false;
            const dot = ((x - source.x) * dx + (y - source.y) * dy) / lenSq;
            if (dot >= 0 && dot <= (radius / Math.sqrt(lenSq))) { 
                const projX = source.x + dot * dx;
                const projY = source.y + dot * dy;
                const distToLine = Math.sqrt((x - projX)**2 + (y - projY)**2);
                return distToLine <= 0.8;
            }
            return false;
        } else {
            return (Math.abs(x - startX) === 0 && Math.abs(y - startY) <= radius) || (Math.abs(y - startY) === 0 && Math.abs(x - startX) <= radius);
        }
    }
    else if (req.type === 'cone') {
        if (source) {
            const dx = startX - source.x;
            const dy = startY - source.y;
            if (x === source.x && y === source.y) return false;
            const distSq = (x - source.x)**2 + (y - source.y)**2;
            if (distSq <= radius**2) {
                const angleCenter = Math.atan2(dy, dx);
                const angleTile = Math.atan2(y - source.y, x - source.x);
                let diff = Math.abs(angleCenter - angleTile);
                if (diff > Math.PI) diff = 2 * Math.PI - diff;
                return diff <= Math.PI / 4;
            }
            return false;
        } else {
            const dist = Math.max(Math.abs(x - startX), Math.abs(y - startY)); 
            return dist <= Math.ceil(radius / 2);
        }
    }
    else {
        const dist = Math.max(Math.abs(x - startX), Math.abs(y - startY)); 
        return dist <= Math.max(1, Math.ceil(radius / 2));
    }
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
  
  const flags = getConditionFlags(combatant.active_conditions || []);
  let finalCases = Math.floor(baseCases * flags.speedMultiplier);
  
  const hasDashed = (combatant.active_conditions || []).some((c:any) => c.id === "dash" || c.name?.includes("Dash"));
  if (hasDashed) finalCases += Math.floor(baseCases * flags.speedMultiplier);
  
  return finalCases;
};

const getHpValue = (hpData: any) => {
  if (hpData === null || hpData === undefined) return 1;
  if (typeof hpData === 'object') return hpData.current !== undefined ? Number(hpData.current) : 1;
  const val = Number(hpData);
  return isNaN(val) ? 1 : val;
};

export default function MapTab({ campaign, id, aoeRequest, setAoeRequest }: { campaign: any, id: string, aoeRequest?: any, setAoeRequest?: any }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [characters, setCharacters] = useState<any[]>([]);
  const [groupedMaps, setGroupedMaps] = useState<Record<string, any[]>>({});
  const [zoomLevel, setZoomLevel] = useState(100);
  const [freeMoveMode, setFreeMoveMode] = useState(true);

  const [fogMode, setFogMode] = useState<"off" | "paint" | "erase">("off");
  const [localFog, setLocalFog] = useState<string[]>([]);
  const isDrawing = useRef(false);

  const [pings, setPings] = useState<{x: number, y: number, id: string, color: string}[]>([]);
  const pingChannelRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverPos, setHoverPos] = useState<{x: number, y: number} | null>(null);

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

  useEffect(() => {
    if (campaign?.map_state?.fog) {
      setLocalFog(campaign.map_state.fog);
    }
  }, [campaign?.map_state?.fog]);

  useEffect(() => {
    if (!id) return;
    pingChannelRef.current = supabase.channel(`map-pings-${id}`)
      .on('broadcast', { event: 'ping' }, (payload) => {
        const newPing = payload.payload;
        setPings((prev) => [...prev, newPing]);
        setTimeout(() => {
          setPings((prev) => prev.filter(p => p.id !== newPing.id));
        }, 2000);
      })
      .subscribe();

    return () => { supabase.removeChannel(pingChannelRef.current); };
  }, [id]);

  

  const handlePing = (x: number, y: number) => {
    const pingId = Date.now().toString() + Math.random().toString();
    const color = 'bg-red-500'; 
    const payload = { x, y, id: pingId, color };

    setPings((prev) => [...prev, payload]);
    setTimeout(() => {
      setPings((prev) => prev.filter(p => p.id !== pingId));
    }, 2000);

    if (pingChannelRef.current) {
      pingChannelRef.current.send({
        type: 'broadcast',
        event: 'ping',
        payload: payload
      });
    }
  };

  const monsters = (campaign?.combat_state?.combatants || []).filter((c: any) => c.is_monster);
  const players = characters.map((c: any) => ({
    id: c.id, name: c.name, hp: getHpValue(c.hp), is_monster: false, avatar_url: c.avatar_url, speed: "30"
  }));
  const allEntities = [...monsters, ...players];

  const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null, fog: [] };
  const currentImageUrl = currentMapState.imageUrl;
  const currentTokens = currentMapState.tokens || [];
  const gridX = currentMapState.gridX || 20;
  const gridY = currentMapState.gridY || 20;


  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dimensions logiques (100px par case, CSS se chargera de l'étirer)
    const cellW = 100;
    const cellH = 100;
    canvas.width = gridX * cellW;
    canvas.height = gridY * cellH;

    // 1. Remplir toute la carte d'une brume semi-transparente (Opacité 0.65 pour le MD)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Percer des trous circulaires flous pour chaque case révélée
    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < gridX; x++) {
      for (let y = 0; y < gridY; y++) {
        if (!localFog.includes(`${x}-${y}`)) { // Si la case n'est PAS dans le brouillard
          const cx = x * cellW + cellW / 2;
          const cy = y * cellH + cellH / 2;
          const radius = cellW * 0.85; // Rayon baveux pour fusionner avec les voisins
          
          const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');    // Centre totalement effacé
          gradient.addColorStop(0.5, 'rgba(0, 0, 0, 1)');  // Cœur de la case effacé
          gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');    // Bords adoucis

          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [localFog, gridX, gridY]);

  const handleSelectDefaultMap = async (url: string) => {
    if (!url) return;
    let selectedMap = null;
    for (const theme in groupedMaps) {
      const found = groupedMaps[theme].find(m => m.url === url);
      if (found) { selectedMap = found; break; }
    }
    const newGridX = selectedMap ? selectedMap.gridX : 20;
    const newGridY = selectedMap ? selectedMap.gridY : 20;

    try {
      await supabase.from('campaigns').update({ map_state: { ...currentMapState, imageUrl: url, gridX: newGridX, gridY: newGridY, fog: [] } }).eq('id', id);
      setZoomLevel(100);
      setLocalFog([]);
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

      await supabase.from('campaigns').update({ map_state: { ...currentMapState, imageUrl: newMapUrl, gridX: 20, gridY: 20, fog: [] } }).eq('id', id);
      setZoomLevel(100);
      setLocalFog([]);
    } catch (error: any) { alert("Erreur : " + error.message); } 
    finally { setIsUploading(false); e.target.value = ''; }
  };

  const handleFogDraw = (x: number, y: number) => {
    if (fogMode === "off") return;
    const key = `${x}-${y}`;
    setLocalFog(prev => {
      let next = [...prev];
      if (fogMode === "paint" && !next.includes(key)) next.push(key);
      if (fogMode === "erase") next = next.filter(k => k !== key);
      return next;
    });
  };

  const saveFogToDB = async () => {
    await supabase.from('campaigns').update({ map_state: { ...currentMapState, fog: localFog } }).eq('id', id);
  };

  const fillAllFog = async () => {
    if(!confirm("Cacher toute la carte aux joueurs ?")) return;
    const allFog = [];
    for(let i=0; i<gridX; i++) for(let j=0; j<gridY; j++) allFog.push(`${i}-${j}`);
    setLocalFog(allFog);
    await supabase.from('campaigns').update({ map_state: { ...currentMapState, fog: allFog } }).eq('id', id);
  };

  const clearAllFog = async () => {
    if(!confirm("Révéler toute la carte aux joueurs ?")) return;
    setLocalFog([]);
    await supabase.from('campaigns').update({ map_state: { ...currentMapState, fog: [] } }).eq('id', id);
  };

  const handleMapClick = async (x: number, y: number) => {
    if (fogMode !== "off") return; 

    if (!selectedTokenId) {
  const tokenHere = currentTokens.find((t: any) => t.x === x && t.y === y);
  if (tokenHere) {
    const entInfo = allEntities.find((c: any) => c.id === tokenHere.id);
    
    const hp = entInfo?.hp?.current !== undefined ? entInfo.hp.current : entInfo?.hp;
    if (hp > 0) {
      setSelectedTokenId(tokenHere.id);
    } else {
      console.log("On ne fait pas courir les cadavres !");
    }
  }
  return;
}

    const existingTokenIndex = currentTokens.findIndex((t: any) => t.id === selectedTokenId);
    let newTokens = [...currentTokens];
    const combatantInfo = allEntities.find((c: any) => c.id === selectedTokenId);
    const maxCases = getSpeedInCases(combatantInfo);

    let isRemoving = false;

    if (existingTokenIndex >= 0) {
      const existing = newTokens[existingTokenIndex];
      if (existing.x === x && existing.y === y) {
        newTokens.splice(existingTokenIndex, 1);
        isRemoving = true;
      } else {
        const dist = Math.abs(x - existing.x) + Math.abs(y - existing.y);

        if (!freeMoveMode && dist > maxCases) {
          if (!confirm(`⚠️ Déplacement de ${dist} cases !\nLa vitesse max est de ${maxCases} cases.\n\nVoulez-vous forcer ce déplacement ?`)) return;
        }
        newTokens[existingTokenIndex] = { id: selectedTokenId, x, y };
      }
    } else {
      newTokens.push({ id: selectedTokenId, x, y });
    }

    let updatedFog = currentMapState.fog || [];
    let newlyClearedFog: string[] = [];

    // NOUVEAU : Seuls les Joueurs dissipent le brouillard (et seulement lors d'un déplacement)
    if (!combatantInfo?.is_monster && !isRemoving) {
      const oldFog = [...updatedFog];
      updatedFog = updatedFog.filter((fKey: string) => {
        const [fx, fy] = fKey.split('-').map(Number);
        const distToFog = Math.abs(fx - x) + Math.abs(fy - y);
        return distToFog > maxCases; 
      });
      newlyClearedFog = oldFog.filter(k => !updatedFog.includes(k));
    }

    let updatedCombatants = campaign?.combat_state?.combatants || [];
    let combatantsChanged = false;

    // NOUVEAU : Auto-révéler les monstres qui étaient dans le brouillard nouvellement dissipé
    updatedCombatants = updatedCombatants.map((c: any) => {
      if (c.is_monster && c.is_hidden) {
        const mToken = newTokens.find((t: any) => t.id === c.id);
        if (mToken) {
           const mKey = `${mToken.x}-${mToken.y}`;
           if (newlyClearedFog.includes(mKey)) {
             combatantsChanged = true;
             return { ...c, is_hidden: false };
           }
        }
      }
      return c;
    });

    const updates: any = { map_state: { ...currentMapState, tokens: newTokens, fog: updatedFog } };
    if (combatantsChanged) {
      updates.combat_state = { ...campaign.combat_state, combatants: updatedCombatants };
    }

    setLocalFog(updatedFog);
    await supabase.from('campaigns').update(updates).eq('id', id);
    setSelectedTokenId(null);
  };

  const handleClearTokens = async () => {
    if (!confirm("Voulez-vous vraiment retirer tous les pions de la carte ?")) return;
    await supabase.from('campaigns').update({ map_state: { ...currentMapState, tokens: [] } }).eq('id', id);
  };

  const activeTokenOnMap = selectedTokenId ? currentTokens.find((t: any) => t.id === selectedTokenId) : null;
  const activeTokenInfo = selectedTokenId ? allEntities.find((c: any) => c.id === selectedTokenId) : null;
  const activeMaxCases = activeTokenInfo ? getSpeedInCases(activeTokenInfo) : 0;

  return (
    <div 
      className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col h-full overflow-hidden animate-in fade-in relative"
      onMouseUp={() => { if (isDrawing.current) { isDrawing.current = false; saveFogToDB(); } }}
      onMouseLeave={() => { if (isDrawing.current) { isDrawing.current = false; saveFogToDB(); } }}
    >
      <div className="p-4 bg-slate-800 border-b border-slate-700 flex flex-wrap justify-between items-center shadow-md z-10 shrink-0 gap-4">
        <h2 className="text-xl font-black text-blue-500 uppercase tracking-widest flex items-center gap-2 whitespace-nowrap">🗺️ Cartographie</h2>
        
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-700 shadow-inner">
          <span className="text-xs font-bold text-slate-500 uppercase px-2 hidden lg:block">Brouillard :</span>
          <button onClick={() => setFogMode("off")} className={`text-xs font-bold px-3 py-1.5 rounded transition-colors ${fogMode === "off" ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>OFF</button>
          <button onClick={() => setFogMode("paint")} className={`text-xs font-bold px-3 py-1.5 rounded transition-colors ${fogMode === "paint" ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>🖌️ Cacher</button>
          <button onClick={() => setFogMode("erase")} className={`text-xs font-bold px-3 py-1.5 rounded transition-colors ${fogMode === "erase" ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'}`}>🧽 Révéler</button>
          <div className="w-px h-4 bg-slate-700 mx-1"></div>
          <button onClick={fillAllFog} className="text-xs font-bold px-2 py-1.5 text-slate-400 hover:text-indigo-400" title="Tout cacher">⬛</button>
          <button onClick={clearAllFog} className="text-xs font-bold px-2 py-1.5 text-slate-400 hover:text-amber-400" title="Tout révéler">🔲</button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button 
            onClick={() => setFreeMoveMode(!freeMoveMode)} 
            className={`font-bold py-2 px-3 rounded-lg shadow-lg transition-colors text-sm flex items-center gap-1 border ${freeMoveMode ? 'bg-emerald-900/50 text-emerald-300 hover:bg-emerald-800 border-emerald-500' : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border-slate-600'}`}
          >
            {freeMoveMode ? '🔓 Libre' : '🔒 Strict'}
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
            const isHiddenMonster = ent.is_monster && campaign?.combat_state?.combatants?.find((c:any) => c.id === ent.id)?.is_hidden;

            return (
              <div 
                key={ent.id} 
                onClick={() => setSelectedTokenId(selectedTokenId === ent.id ? null : ent.id)} 
                className={`p-2 rounded-lg text-sm font-bold cursor-pointer transition-colors flex items-center gap-2 border ${selectedTokenId === ent.id ? 'bg-blue-900/50 border-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}
              >
                <div className={`w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-slate-950 border ${ent.is_monster ? 'border-red-500/50' : 'border-blue-500/50'}`}>
                  {entityImage ? <img src={entityImage} className="w-full h-full object-cover" alt={ent.name} /> : <span className="text-lg">{ent.is_monster ? '👹' : '👤'}</span>}
                </div>
                <span className="truncate flex-1">
                  {isHiddenMonster && <span title="Caché aux joueurs">🙈 </span>}
                  {ent.name}
                </span>
                {ent.is_monster && ent.hp <= 0 && <span className="text-xs">💀</span>}
              </div>
            );
          })}
        </div>

        <div className={`flex-1 overflow-auto bg-slate-950 p-4 relative custom-scrollbar flex ${fogMode !== "off" ? "cursor-crosshair" : ""}`}>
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

                    const tilePings = pings.filter(p => p.x === x && p.y === y);
                    
                    const isHiddenMonster = combatantInfo?.is_monster && campaign?.combat_state?.combatants?.find((c:any) => c.id === combatantInfo.id)?.is_hidden;

                    let isReachable = false;
                    let isSelf = false;
                    if (activeTokenOnMap && fogMode === "off") {
                      const dist = Math.abs(x - activeTokenOnMap.x) + Math.abs(y - activeTokenOnMap.y);
                      if (dist > 0 && dist <= activeMaxCases) isReachable = true;
                      if (dist === 0) isSelf = true;
                    }

                    // --- GESTION DU GABARIT DE ZONE (AoE) ---
                    let isWithinAoE = false;
                    if (aoeRequest && hoverPos) {
                      isWithinAoE = isTileInAoE(hoverPos.x, hoverPos.y, x, y, aoeRequest);
                    }

                    let isWithinRangeLimit = false;
                    if (aoeRequest && aoeRequest.maxRange && aoeRequest.source) {
                      const distToSrc = Math.abs(x - aoeRequest.source.x) + Math.abs(y - aoeRequest.source.y);
                      if (distToSrc <= aoeRequest.maxRange) {
                        isWithinRangeLimit = true;
                      }
                    }

                    const tileBg = (aoeRequest && isWithinAoE) 
                      ? "bg-red-500/50 border-red-500 z-40 animate-pulse cursor-crosshair" 
                      : (aoeRequest && isWithinRangeLimit)
                        ? "bg-yellow-500/10 border-yellow-500/30 cursor-crosshair"
                        : isSelf && !aoeRequest
                          ? "bg-blue-500/40 border-blue-400 z-10 hover:bg-white/20" 
                          : isReachable && !aoeRequest
                            ? "bg-emerald-500/30 border-emerald-500/50 z-0 hover:bg-white/20" 
                            : "border-white/5 z-0 hover:bg-white/20";

                    return (
                      <div 
                        key={i} 
                        onMouseDown={(e) => {
                          if (aoeRequest) {
                            const hitTokens = currentTokens.filter((t: any) => {
                               return isTileInAoE(x, y, t.x, t.y, aoeRequest);
                            });
                            aoeRequest.resolve(hitTokens);
                            setAoeRequest(null);
                            return;
                          }

                          if (e.shiftKey) { handlePing(x, y); return; }

                          if (fogMode !== "off") {
                            isDrawing.current = true;
                            handleFogDraw(x, y);
                          } else {
                            handleMapClick(x, y);
                          }
                        }}
                        onMouseEnter={() => {
                          if (aoeRequest) setHoverPos({x, y});
                          if (fogMode !== "off" && isDrawing.current) {
                            handleFogDraw(x, y);
                          }
                        }}
                        onMouseLeave={() => {
                          if (aoeRequest) setHoverPos(null);
                        }}
                        className={`border transition-colors relative ${tileBg} ${fogMode === "off" && !aoeRequest ? "hover:bg-white/20 cursor-pointer" : ""}`}
                      >
                        {tilePings.map(ping => (
                          <div key={ping.id} className="absolute inset-0 z-[100] flex items-center justify-center pointer-events-none">
                            <div className={`absolute w-full h-full rounded-full opacity-75 animate-ping ${ping.color}`}></div>
                            <div className={`w-4 h-4 rounded-full shadow-[0_0_10px_rgba(0,0,0,0.8)] border-2 border-white ${ping.color}`}></div>
                          </div>
                        ))}

                        {/* ANCIEN BROUILLARD HTML SUPPRIMÉ ICI */}

                        {combatantInfo && (
                          <div className={`absolute rounded-full border-2 shadow-black/50 shadow-lg text-lg transition-all duration-300 overflow-hidden ${sizeClass} ${combatantInfo.is_monster ? 'bg-slate-900 border-red-500' : 'bg-blue-600 border-blue-300'} ${combatantInfo.is_monster && combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''} ${isHiddenMonster ? 'ring-4 ring-purple-500 opacity-60' : ''}`} title={combatantInfo.name}>
                            {isHiddenMonster && <div className="absolute -top-2 -right-2 text-[10px] bg-slate-900 rounded-full p-0.5 z-50">🙈</div>}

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

                {/* AJOUT DU CANVAS DE MASQUAGE DU BROUILLARD ICI */}
                <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[45]" />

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
        <div className="absolute bottom-8 right-8 bg-slate-800/90 backdrop-blur border border-slate-700 rounded-lg shadow-2xl p-2 flex items-center gap-3 z-[45]">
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