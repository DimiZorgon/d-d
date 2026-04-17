/**
 * @file MapTab.tsx
 * Composant principal de la VTT (Virtual TableTop) côté joueur, gérant la carte visuelle, les déplacements, lignes de vue et effets de zone.
 */
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getTokenImage } from "../../../lib/tokenUtils";
import { generateLoot } from "../../../lib/lootEngine";
import { getConditionFlags } from "../../../lib/conditionEngine";

/**
 * Retourne la classe CSS de taille Tailwind appropriée selon la taille canonique D&D.
 *
 * @param sizeStr - La taille textuelle en entrée (ex: "large").
 * @returns La chaîne de classes CSS définissant la largeur et la hauteur.
 */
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
  
  // Prise en compte des conditions (Entravé, Ralenti, etc.)
  const flags = getConditionFlags(combatant.active_conditions || []);
  let finalCases = Math.floor(baseCases * flags.speedMultiplier);
  
  // Prise en compte du Dash (Ajoute la vitesse une seconde fois)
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

/**
 * Composant de carte interactive côté Joueur. Affiche la grille, la ligne de vue (Fog of War) et permet aux joueurs de déplacer leur pion.
 *
 * @param props.campaign - Données consolidées de la campagne (carte active, exploré).
 * @param props.playerId - Identifiant du joueur pour déterminer la ligne de vue (LoS).
 * @param props.aoeRequest - Entité déclenchant la demande d'action de zone.
 * @param props.setAoeRequest - Met fin ou lance un mode de sélection de zone de sort.
 * @returns Le composant visuel de la carte 2D.
 */
export default function MapTab({ campaign, playerId, aoeRequest, setAoeRequest }: { campaign: any, playerId: string, aoeRequest?: any, setAoeRequest?: any }) {
  const [characters, setCharacters] = useState<any[]>([]);
  const [inspectedEntity, setInspectedEntity] = useState<any | null>(null);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);

  const [pings, setPings] = useState<{x: number, y: number, id: string, color: string}[]>([]);
  const pingChannelRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverPos, setHoverPos] = useState<{x: number, y: number} | null>(null);

  useEffect(() => {
    if (!campaign?.id) return;
    const fetchChars = async () => {
      const { data, error } = await supabase.from("characters").select("id, name, hp, avatar_url, currency, details").eq("campaign_id", campaign.id);
      if (error) console.error("Erreur de chargement des joueurs", error);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-play-chars-${campaign.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${campaign.id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [campaign?.id]);

  useEffect(() => {
    if (!campaign?.id) return;
    pingChannelRef.current = supabase.channel(`map-pings-${campaign.id}`)
      .on('broadcast', { event: 'ping' }, (payload) => {
        const newPing = payload.payload;
        setPings((prev) => [...prev, newPing]);
        setTimeout(() => {
          setPings((prev) => prev.filter(p => p.id !== newPing.id));
        }, 2000);
      })
      .subscribe();

    return () => { supabase.removeChannel(pingChannelRef.current); };
  }, [campaign?.id]);

  const handlePing = (x: number, y: number) => {
    const pingId = Date.now().toString() + Math.random().toString();
    const color = 'bg-blue-500'; 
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
    id: c.id, 
    name: c.name, 
    hp: getHpValue(c.hp), 
    is_monster: false, 
    avatar_url: c.avatar_url, 
    speed: c.details?.speed || "30",
    active_conditions: c.details?.conditions || c.conditions || []
  }));
  const allEntities = [...monsters, ...players];

  const handleMapClick = async (x: number, y: number) => {
    const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null, fog: [] };
    
    if (currentMapState.fog?.includes(`${x}-${y}`)) return;

    const currentTokens = currentMapState.tokens || [];
    
    if (!selectedTokenId) {
      const tokenHere = currentTokens.find((t: any) => t.x === x && t.y === y);
      if (tokenHere) {
        const entInfo = allEntities.find((c: any) => c.id === tokenHere.id);
        
        if (entInfo && !entInfo.is_monster) {
          if (entInfo.id === playerId) {
            setSelectedTokenId(tokenHere.id);
          }
        }
      }
      return;
    }

    const existingTokenIndex = currentTokens.findIndex((t: any) => t.id === selectedTokenId);
    let newTokens = [...currentTokens];
    const playerInfo = allEntities.find((c: any) => c.id === selectedTokenId);
    const maxCases = getSpeedInCases(playerInfo);

    if (existingTokenIndex >= 0) {
      const existing = newTokens[existingTokenIndex];
      if (existing.x === x && existing.y === y) {
        setSelectedTokenId(null);
        return;
      } else {
        const dist = Math.abs(x - existing.x) + Math.abs(y - existing.y);

        if (dist > maxCases) {
          alert(`🚫 Déplacement impossible !\nVotre vitesse vous limite à ${maxCases} cases maximum par déplacement (vous avez tenté ${dist} cases).`);
          return; 
        }
        newTokens[existingTokenIndex] = { id: selectedTokenId, x, y };
      }
    } else {
      newTokens.push({ id: selectedTokenId, x, y });
    }

    let updatedFog = currentMapState.fog || [];
    let newlyClearedFog: string[] = [];

    // Le joueur dissipe le brouillard
    const oldFog = [...updatedFog];
    updatedFog = updatedFog.filter((fKey: string) => {
      const [fx, fy] = fKey.split('-').map(Number);
      const distToFog = Math.abs(fx - x) + Math.abs(fy - y);
      return distToFog > maxCases; 
    });
    newlyClearedFog = oldFog.filter(k => !updatedFog.includes(k));

    let updatedCombatants = campaign?.combat_state?.combatants || [];
    let combatantsChanged = false;

    //  : Auto-révélation des monstres cachés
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

    await supabase.from('campaigns').update(updates).eq('id', campaign.id);
    setSelectedTokenId(null); 
  };

  const handleLootMonster = async () => {
    if (!inspectedEntity || !campaign?.id) return;
    
    const myToken = campaign.map_state?.tokens?.find((t:any) => t.id === playerId);
    const monsterToken = campaign.map_state?.tokens?.find((t:any) => t.id === inspectedEntity.id);
    
    if (myToken && monsterToken) {
      const dist = Math.abs(myToken.x - monsterToken.x) + Math.abs(myToken.y - monsterToken.y);
      if (dist > 1) {
        alert("❌ Vous êtes trop loin pour fouiller ce cadavre ! Rapprochez-vous (1 case max).");
        return;
      }
    }

    // --- LE  MOTEUR DE BUTIN ---
    const crValue = inspectedEntity.data?.challenge_rating || inspectedEntity.challenge_rating || inspectedEntity.data?.cr || inspectedEntity.cr || 0;    
    const loot = await generateLoot(crValue);
    const char = characters.find(c => c.id === playerId);
    if (char) {
      const oldCur = char.currency || { pc: 0, pa: 0, pe: 0, po: 0, pp: 0 };
      const newCurrency = { 
        pc: (oldCur.pc || 0) + loot.currency.pc,
        pa: (oldCur.pa || 0) + loot.currency.pa,
        pe: (oldCur.pe || 0) + loot.currency.pe,
        po: (oldCur.po || 0) + loot.currency.po,
        pp: (oldCur.pp || 0) + loot.currency.pp,
      };
      await supabase.from('characters').update({ currency: newCurrency }).eq('id', playerId);
    }

    // Préparation du message pour le chat
    let lootMessages = [];
    if (loot.currency.pc > 0) lootMessages.push(`${loot.currency.pc} pc`);
    if (loot.currency.pa > 0) lootMessages.push(`${loot.currency.pa} pa`);
    if (loot.currency.pe > 0) lootMessages.push(`${loot.currency.pe} pe`);
    if (loot.currency.po > 0) lootMessages.push(`${loot.currency.po} po`);
    if (loot.currency.pp > 0) lootMessages.push(`${loot.currency.pp} pp`);
    
    let msg = `💰 **${char?.name}** a fouillé ${inspectedEntity.name} et a trouvé : ${lootMessages.length > 0 ? lootMessages.join(', ') : "Quelques miettes dans les poches"}.`;

    // Si on a drop un objet aléatoire !
    if (loot.itemDrop) {
      msg += `\n✨ INCROYABLE ! Le monstre possédait également : **[${loot.itemDrop.name}]** ! (L'objet a été placé dans le Coffre de groupe).`;
      
      // On place l'objet dans le "Coffre" (Stash) pour que le groupe décide à qui le donner
      const newStash = [...(campaign.shared_inventory || []), loot.itemDrop];
      await supabase.from('campaigns').update({ shared_inventory: newStash }).eq('id', campaign.id);
    }

    // Mise à jour du cadavre (il a été fouillé)
    const updatedCombatants = campaign.combat_state.combatants.map((c: any) => {
      if (c.id === inspectedEntity.id) return { ...c, is_looted: true };
      return c;
    });
    
    await supabase.from('campaigns').update({ combat_state: { ...campaign.combat_state, combatants: updatedCombatants } }).eq('id', campaign.id);
    await supabase.from('campaign_logs').insert({ campaign_id: campaign.id, message: msg });
    
    setInspectedEntity({ ...inspectedEntity, is_looted: true });
  };

  const currentMapState = campaign?.map_state || { tokens: [], imageUrl: null, fog: [] };
  const currentImageUrl = currentMapState.imageUrl;
  const currentTokens = currentMapState.tokens || [];
  const fog = currentMapState.fog || [];
  const gridX = currentMapState.gridX || 20;
  const gridY = currentMapState.gridY || 20;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellW = 100;
    const cellH = 100;
    canvas.width = gridX * cellW;
    canvas.height = gridY * cellH;

    // Remplissage d'une brume très sombre (presque noire) opaque
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(10, 15, 30, 0.98)'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < gridX; x++) {
      for (let y = 0; y < gridY; y++) {
        if (!fog.includes(`${x}-${y}`)) { // On utilise `fog` ici (et pas `localFog`)
          const cx = x * cellW + cellW / 2;
          const cy = y * cellH + cellH / 2;
          const radius = cellW * 0.85; 
          
          const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
          gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
          gradient.addColorStop(0.5, 'rgba(0, 0, 0, 1)');
          gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [fog, gridX, gridY]);

  useEffect(() => { setZoomLevel(100); }, [currentImageUrl]);

  const activeTokenOnMap = selectedTokenId ? currentTokens.find((t: any) => t.id === selectedTokenId) : null;
  const activeTokenInfo = selectedTokenId ? allEntities.find((c: any) => c.id === selectedTokenId) : null;
  const activeMaxCases = activeTokenInfo ? getSpeedInCases(activeTokenInfo) : 0;

  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl flex flex-col h-full overflow-hidden animate-in fade-in relative">
      <div className="p-3 bg-slate-800 border-b border-slate-700 flex justify-between items-center shadow-md z-10 shrink-0">
        <h2 className="text-lg font-black text-blue-400 uppercase tracking-widest flex items-center gap-2">
          🗺️ Plateau Tactique
        </h2>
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

                    const isFogged = fog.includes(`${x}-${y}`);
                    const tilePings = pings.filter(p => p.x === x && p.y === y);
                    
                    //  : Statut caché du monstre
                    const isHiddenMonster = combatantInfo?.is_monster && campaign?.combat_state?.combatants?.find((c:any) => c.id === combatantInfo.id)?.is_hidden;

                    let isReachable = false;
                    let isSelf = false;
                    if (activeTokenOnMap && !isFogged) {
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
                    if (aoeRequest && aoeRequest.maxRange && aoeRequest.source && !isFogged) {
                      const distToSrc = Math.abs(x - aoeRequest.source.x) + Math.abs(y - aoeRequest.source.y);
                      if (distToSrc <= aoeRequest.maxRange) {
                        isWithinRangeLimit = true;
                      }
                    }

                    let tileBg = "border-white/5";
                    let tileZ = "z-0"; // Gestion stricte du plan de profondeur

                    // Si la case contient un token (joueur ou monstre), elle doit passer au-dessus !
                    if (combatantInfo && !isFogged) tileZ = "z-40";

                    if (isFogged) {
                      tileBg += " cursor-not-allowed border-transparent"; 
                      tileZ = "z-50"; 
                    } else if (aoeRequest && isWithinAoE) {
                      tileBg += " bg-red-500/50 border-red-500 animate-pulse cursor-crosshair";
                      tileZ = "z-40";
                    } else if (aoeRequest && isWithinRangeLimit) {
                      tileBg += " bg-yellow-500/10 border-yellow-500/30 cursor-crosshair"; 
                    } else if (isSelf && !aoeRequest) {
                      tileBg += " bg-blue-500/40 border-blue-400 cursor-pointer hover:bg-blue-500/60";
                      if (!combatantInfo) tileZ = "z-10"; // La case bleue ne passe plus par-dessus un monstre adjacent
                    } else if (isReachable && !aoeRequest) {
                      tileBg += " bg-emerald-500/30 border-emerald-500/50 cursor-pointer hover:bg-emerald-500/50";
                    } else {
                      tileBg += " hover:bg-white/20 cursor-pointer";
                    }

                    return (
                      <div 
                        key={i} 
                        onMouseDown={(e) => {
                          if (aoeRequest) { 
                            const hitTokens = currentTokens.filter((t: any) => isTileInAoE(x, y, t.x, t.y, aoeRequest));
                            aoeRequest.resolve(hitTokens); 
                            setAoeRequest(null);
                            return;
                          }
                          if (e.shiftKey) { handlePing(x, y); return; }
                          if (!isFogged) handleMapClick(x, y);
                        }} 
                        onMouseEnter={() => { if (aoeRequest) setHoverPos({x, y}); }}
                        onMouseLeave={() => { if (aoeRequest) setHoverPos(null); }}
                        className={`border transition-colors relative ${tileBg} ${tileZ}`}
                      >
                        {tilePings.map(ping => (
                          <div key={ping.id} className="absolute inset-0 z-[100] flex items-center justify-center pointer-events-none">
                            <div className={`absolute w-full h-full rounded-full opacity-75 animate-ping ${ping.color}`}></div>
                            <div className={`w-4 h-4 rounded-full shadow-[0_0_10px_rgba(0,0,0,0.8)] border-2 border-white ${ping.color}`}></div>
                          </div>
                        ))}

                        {/*  : On cache totalement le token si isHiddenMonster est vrai ! */}
                        {combatantInfo && !isFogged && !isHiddenMonster && (
                          <div 
                            className={`absolute rounded-full border-2 shadow-black/50 shadow-lg text-lg transition-all duration-300 overflow-hidden ${sizeClass} ${combatantInfo.is_monster ? 'bg-slate-900 border-red-500 hover:scale-110 z-20' : 'bg-blue-600 border-blue-300'} ${combatantInfo.is_monster && combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''}`} 
                            title={combatantInfo.name}
                            onClick={(e) => {
                              if (combatantInfo.is_monster) {
                                e.stopPropagation(); 
                                setInspectedEntity(combatantInfo);
                              }
                            }}
                          >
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
                <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[45]" />
              </div>
            </div>
          ) : (
            <div className="flex m-auto items-center justify-center text-slate-600 font-bold uppercase tracking-widest text-center p-8">
              La table est vide...
            </div>
          )}

          
        </div>
        {currentImageUrl && (
            <div className="absolute bottom-24 right-8 bg-slate-800/90 backdrop-blur border border-slate-700 rounded-lg shadow-2xl p-2 flex items-center gap-3 z-[100]">
              <button onClick={() => setZoomLevel(prev => Math.max(30, prev - 20))} className="w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white font-black transition-colors">-</button>
              <span className="text-sm font-bold text-slate-300 w-12 text-center">{zoomLevel}%</span>
              <button onClick={() => setZoomLevel(prev => prev + 20)} className="w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white font-black transition-colors">+</button>
              <div className="w-px h-6 bg-slate-600 mx-1"></div>
              <button onClick={() => setZoomLevel(100)} className="px-2 py-1 text-xs font-bold text-slate-400 hover:text-white transition-colors uppercase">Reset</button>
            </div>
          )}

        <div className="bg-slate-900 border-t border-slate-800 p-3 flex items-center gap-4 overflow-x-auto shrink-0 z-10 shadow-xl">
          <span className="text-xs font-black text-slate-500 uppercase tracking-widest whitespace-nowrap hidden md:block">Les Héros :</span>
          {players.map((ent: any) => {
            const entityImage = ent.avatar_url || getTokenImage(ent.name, ent.id, ent.is_monster);
            const isMe = ent.id === playerId; 
            
            return (
              <div 
                key={ent.id} 
                onClick={() => {
                  if (isMe) setSelectedTokenId(selectedTokenId === ent.id ? null : ent.id);
                }} 
                className={`p-2 rounded-lg text-sm font-bold transition-colors flex items-center gap-2 border ${isMe ? 'cursor-pointer hover:bg-slate-700' : 'cursor-default opacity-70'} ${selectedTokenId === ent.id ? 'bg-blue-900/50 border-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]' : 'bg-slate-800 border-slate-700 text-slate-400'}`}
              >
                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-slate-950 border border-blue-500/50">
                  {entityImage ? <img src={entityImage} className="w-full h-full object-cover" alt={ent.name} /> : <span className="text-lg">👤</span>}
                </div>
                <span className="truncate whitespace-nowrap">{ent.name} {isMe && "(Vous)"}</span>
              </div>
            );
          })}
        </div>

        {inspectedEntity && (
          <div className="fixed inset-0 bg-black/80 z-80 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setInspectedEntity(null)}>
            <div className="bg-slate-900 border-2 border-red-600 rounded-2xl p-8 shadow-2xl relative flex flex-col items-center max-w-sm w-full transform transition-all scale-100" onClick={e => e.stopPropagation()}>
              <button onClick={() => setInspectedEntity(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-2xl z-10 leading-none">×</button>
              <h2 className="text-3xl font-black text-red-500 mb-6 text-center tracking-wide">{inspectedEntity.name}</h2>
              <div className="w-56 h-56 rounded-2xl bg-slate-950 border-4 border-red-900/50 flex items-center justify-center overflow-hidden shadow-[0_0_40px_rgba(220,38,38,0.2)] relative">
                {(() => {
                  if (inspectedEntity.avatar_url) return <img src={inspectedEntity.avatar_url} className="w-full h-full object-cover" alt="" />;
                  const faToken = getTokenImage(inspectedEntity.name, inspectedEntity.id, true);
                  if (faToken) return <img src={faToken} className="w-full h-full object-cover" alt="" />;
                  return <span className="text-8xl">👹</span>;
                })()}
              </div>

              {inspectedEntity.hp <= 0 && (
                <div className="mt-6 flex flex-col gap-2 w-full">
                  <div className="bg-red-950/50 border border-red-900 text-red-500 font-bold px-4 py-2 rounded-lg flex items-center justify-center gap-2">
                    <span>💀</span> Créature vaincue
                  </div>
                  
                  {inspectedEntity.is_monster && !inspectedEntity.is_looted && (
                    <button 
                      onClick={handleLootMonster}
                      className="bg-yellow-600 hover:bg-yellow-500 text-white font-black px-4 py-3 rounded-lg shadow-[0_0_15px_rgba(202,138,4,0.5)] transition-all active:scale-95"
                    >
                      💰 Fouiller le cadavre
                    </button>
                  )}
                  
                  {inspectedEntity.is_monster && inspectedEntity.is_looted && (
                    <div className="bg-slate-800 border border-slate-700 text-slate-500 font-bold px-4 py-2 rounded-lg text-center text-sm">
                      Sac vide (Déjà fouillé)
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
    </div>
  );
}