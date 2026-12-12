/**
 * @file MapTab.tsx
 * Carte virtuelle du côté Maître de Jeu (VD / MD).
 * Gère le brouillard de guerre (Fog of War), les multi-maps et déplace les monstres.
 */
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getTokenImage } from "../../../lib/tokenUtils";
import { getConditionFlags } from "../../../lib/conditionEngine";
import { migrateMapState, getActiveMap, getMapById, createMapSlot, updateMapSlot, MAX_MAPS, type MultiMapState, type MapSlot } from "../../../lib/mapStateUtils";
import MapExplorer from "./MapExplorer";

/**
 * Traduit la taille en unités canoniques D&D vers des classes CSS Tailwind.
 *
 * @param sizeStr - Chaîne définissant la taille du monstre.
 * @returns Classes CSS pour le dimensionnement.
 */
const getSizeClass = (sizeStr: string) => {
  if (!sizeStr) return 'w-full h-full';
  const size = sizeStr.toLowerCase();
  if (size.includes('large') || size.includes('grand')) return 'w-[200%] h-[200%] -ml-[50%] -mt-[50%]';
  if (size.includes('huge') || size.includes('très grand')) return 'w-[300%] h-[300%] -ml-[100%] -mt-[100%]';
  if (size.includes('gargantuan') || size.includes('gigantesque')) return 'w-[400%] h-[400%] -ml-[150%] -mt-[150%]';
  return 'w-full h-full';
};

/**
 * Analyse une chaîne de caractères et en extrait le premier nombre.
 *
 * @param str - La chaîne d'entrée.
 * @returns Le nombre entier extrait, sinon 1.
 */
const extractNumber = (str: any) => {
  if (!str) return 1;
  const match = String(str).match(/(\d+)/);
  const val = match ? parseInt(match[1]) : 1;
  return isNaN(val) ? 1 : val;
};

/**
 * Vérifie si une case spécifique de la grille est ciblée par l'effet de zone en cours.
 *
 * @param startX - Coordonnée X de la source (lanceur).
 * @param startY - Coordonnée Y de la source.
 * @param x - L'abscisse X de la cellule testée.
 * @param y - L'ordonnée Y de la cellule testée.
 * @param req - Objet définissant l'action d'AoE {type, sizeCases, source}.
 * @returns Vrai si la cellule fait partie de l'aire d'effet (AoE).
 */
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
    const distSq = (x - startX) ** 2 + (y - startY) ** 2;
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
        const distToLine = Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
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
      const distSq = (x - source.x) ** 2 + (y - source.y) ** 2;
      if (distSq <= radius ** 2) {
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
  const finalCases = Math.floor(baseCases * flags.speedMultiplier);

  return finalCases;
};

const getHpValue = (hpData: any) => {
  if (hpData === null || hpData === undefined) return 1;
  if (typeof hpData === 'object') return hpData.current !== undefined ? Number(hpData.current) : 1;
  const val = Number(hpData);
  return isNaN(val) ? 1 : val;
};

/**
 * Composant TableTop dédié au Maitre du Jeu permettant de voir *tous* les tokens et de manipuler le brouillard.
 *
 * @param props.campaign - La campagne de jeu courante.
 * @param props.id - L'identifiant de la campagne.
 * @param props.aoeRequest - Entité déclenchant la demande d'action de zone.
 * @param props.setAoeRequest - Met fin ou lance un mode de sélection de zone de sort.
 * @returns Le composant complet de la carte.
 */
export default function MapTab({ campaign, id, aoeRequest, setAoeRequest, isCampaignTab }: { campaign: any, id: string, aoeRequest?: any, setAoeRequest?: any, isCampaignTab?: boolean }) {
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [characters, setCharacters] = useState<any[]>([]);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [freeMoveMode, setFreeMoveMode] = useState(true);

  const [fogMode, setFogMode] = useState<"off" | "paint" | "erase">("off");
  const [localFog, setLocalFog] = useState<string[]>([]);
  const isDrawing = useRef(false);

  const [pings, setPings] = useState<{ x: number, y: number, id: string, color: string }[]>([]);
  const pingChannelRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number, y: number } | null>(null);

  const [isRulerMode, setIsRulerMode] = useState(false);
  const [rulerStart, setRulerStart] = useState<{ x: number, y: number } | null>(null);
  const [rulerHover, setRulerHover] = useState<{ x: number, y: number } | null>(null);

  // --- Multi-Maps State ---
  const [multiMapState, setMultiMapState] = useState<MultiMapState>({ active_map_id: null, maps: [] });
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchChars = async () => {
      const { data, error } = await supabase.from("characters").select("id, name, hp, avatar_url, details").eq("campaign_id", id);
      if (error) console.error("Erreur de chargement des joueurs", error);
      if (data) setCharacters(data);
    };
    fetchChars();

    const sub = supabase.channel(`map-dm-chars-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'characters', filter: `campaign_id=eq.${id}` }, fetchChars)
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [id]);

  // --- Multi-Map Sync ---
  useEffect(() => {
    const migrated = migrateMapState(campaign?.map_state);
    setMultiMapState(migrated);
    // En mode campaign tab, toujours la carte active
    if (isCampaignTab) {
      setSelectedMapId(migrated.active_map_id);
    } else if (!selectedMapId || !migrated.maps.find(m => m.id === selectedMapId)) {
      setSelectedMapId(migrated.active_map_id || (migrated.maps[0]?.id ?? null));
    }
  }, [campaign?.map_state, isCampaignTab]);

  // Sync le fog local quand on change de carte sélectionnée
  useEffect(() => {
    const selectedMap = selectedMapId ? multiMapState.maps.find(m => m.id === selectedMapId) : null;
    setLocalFog(selectedMap?.fog || []);
  }, [selectedMapId, multiMapState]);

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

  // --- Carte actuellement éditée par le MD ---
  const currentMap: MapSlot | null = selectedMapId ? multiMapState.maps.find(m => m.id === selectedMapId) || null : null;
  const currentImageUrl = currentMap?.imageUrl || null;
  const currentTokens = currentMap?.tokens || [];
  const gridX = currentMap?.gridX || 20;
  const gridY = currentMap?.gridY || 20;
  const isActiveMap = selectedMapId === multiMapState.active_map_id;

  // Monstres de la carte sélectionnée (pas du combat_state global)
  const monsters = (currentMap?.combatants || []).filter((c: any) => c.is_monster);
  const players = (characters || []).map((c: any) => ({
    id: c.id, name: c.name, hp: getHpValue(c.hp), is_monster: false, avatar_url: c.avatar_url, speed: c.details?.speed || "30", active_conditions: c.details?.conditions || c.conditions || []
  }));
  const npcs = (campaign?.npcs || []).filter((n: any) => !n.map_url || n.map_url === currentImageUrl || n.map_id === selectedMapId).map((n: any) => ({
    id: n.id, name: n.firstname ? `${n.firstname} ${n.name}` : n.name, hp: 1, is_monster: false, is_npc: true, avatar_url: n.image_url, speed: "30", active_conditions: []
  }));
  const allEntities = [...monsters, ...players, ...npcs];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellW = 100;
    const cellH = 100;
    canvas.width = gridX * cellW;
    canvas.height = gridY * cellH;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < gridX; x++) {
      for (let y = 0; y < gridY; y++) {
        if (!localFog.includes(`${x}-${y}`)) {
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
  }, [localFog, gridX, gridY]);

  /** Sauvegarde les changements de la carte sélectionnée dans le format multi-maps */
  const saveCurrentMap = async (slotUpdates: Partial<MapSlot>, extraUpdates?: any) => {
    if (!selectedMapId) return;
    const newState = updateMapSlot(multiMapState, selectedMapId, slotUpdates);
    const updates: any = { map_state: newState, ...extraUpdates };
    await supabase.from('campaigns').update(updates).eq('id', id);
  };

  const handleMapUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setIsUploading(true);

    try {
      const fileName = `${id}-${Date.now()}`;
      await supabase.storage.from('maps').upload(fileName, file, { upsert: true });
      const { data: urlData } = supabase.storage.from('maps').getPublicUrl(fileName);
      const newMapUrl = `${urlData.publicUrl}?t=${Date.now()}`;

      const newSlot = createMapSlot(file.name.replace(/\.[^.]+$/, ''), newMapUrl, 20, 20);
      const newState: MultiMapState = {
        active_map_id: multiMapState.active_map_id || newSlot.id,
        maps: [...multiMapState.maps.slice(0, MAX_MAPS - 1), newSlot],
      };
      await supabase.from('campaigns').update({ map_state: newState }).eq('id', id);
      setSelectedMapId(newSlot.id);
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
    await saveCurrentMap({ fog: localFog });
  };

  const fillAllFog = async () => {
    if (!confirm("Cacher toute la carte aux joueurs ?")) return;
    const allFog = [];
    for (let i = 0; i < gridX; i++) for (let j = 0; j < gridY; j++) allFog.push(`${i}-${j}`);
    setLocalFog(allFog);
    await saveCurrentMap({ fog: allFog });
  };

  const clearAllFog = async () => {
    if (!confirm("Révéler toute la carte aux joueurs ?")) return;
    setLocalFog([]);
    await saveCurrentMap({ fog: [] });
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
    const newTokens = [...currentTokens];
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

    let updatedFog = currentMap?.fog || [];
    let newlyClearedFog: string[] = [];

    if (!combatantInfo?.is_monster && !isRemoving) {
      const oldFog = [...updatedFog];
      updatedFog = (updatedFog || []).filter((fKey: string) => {
        const [fx, fy] = fKey.split('-').map(Number);
        const distToFog = Math.abs(fx - x) + Math.abs(fy - y);
        return distToFog > maxCases;
      });
      newlyClearedFog = oldFog.filter(k => !updatedFog.includes(k));
    }

    let updatedCombatants = campaign?.combat_state?.combatants || [];
    let combatantsChanged = false;

    updatedCombatants = (updatedCombatants || []).map((c: any) => {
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

    const extraUpdates = combatantsChanged ? { combat_state: { ...campaign.combat_state, combatants: updatedCombatants } } : undefined;
    setLocalFog(updatedFog);
    await saveCurrentMap({ tokens: newTokens, fog: updatedFog }, extraUpdates);
    setSelectedTokenId(null);
  };

  const handleClearTokens = async () => {
    if (!confirm("Voulez-vous vraiment retirer tous les pions de la carte ?")) return;
    await saveCurrentMap({ tokens: [] });
  };

  const handleToggleAura = async (tokenId: string, aura: any) => {
    const newTokens = currentTokens.map((t: any) => {
      if (t.id === tokenId) {
        return { ...t, aura: t.aura ? null : aura };
      }
      return t;
    });
    await saveCurrentMap({ tokens: newTokens });
  };

  const activeTokenOnMap = selectedTokenId ? currentTokens.find((t: any) => t.id === selectedTokenId) : null;
  const activeTokenInfo = selectedTokenId ? allEntities.find((c: any) => c.id === selectedTokenId) : null;
  const activeMaxCases = activeTokenInfo ? getSpeedInCases(activeTokenInfo) : 0;

  // --- Multi-Map Handlers ---
  const handleSelectMapFromExplorer = async (selectedMap: any) => {
    if (multiMapState.maps.length >= MAX_MAPS) {
      if (!confirm(`Vous avez déjà ${MAX_MAPS} cartes. La plus ancienne non-active sera remplacée.`)) return;
    }
    const newSlot = createMapSlot(selectedMap.name || 'Nouvelle carte', selectedMap.url, selectedMap.gridX || 20, selectedMap.gridY || 20);
    const maps = [...multiMapState.maps];
    if (maps.length >= MAX_MAPS) {
      const removable = maps.findIndex(m => m.id !== multiMapState.active_map_id);
      if (removable >= 0) maps.splice(removable, 1);
    }
    maps.push(newSlot);
    const newState: MultiMapState = { active_map_id: multiMapState.active_map_id || newSlot.id, maps };
    await supabase.from('campaigns').update({ map_state: newState }).eq('id', id);
    setSelectedMapId(newSlot.id);
    setIsExplorerOpen(false);
    setZoomLevel(100);
  };

  const handleActivateMap = async () => {
    if (!selectedMapId || selectedMapId === multiMapState.active_map_id) return;
    if (!confirm("Mettre cette carte en scène pour les joueurs ?")) return;

    const oldActiveId = multiMapState.active_map_id;
    let updatedMaps = [...multiMapState.maps];

    // Sauvegarder les monstres du combat_state actuel dans l'ancien slot
    if (oldActiveId && campaign?.combat_state?.combatants) {
      const currentMonsters = campaign.combat_state.combatants.filter((c: any) => c.is_monster);
      updatedMaps = updatedMaps.map(m =>
        m.id === oldActiveId ? { ...m, combatants: currentMonsters } : m
      );
    }

    const newState = { ...multiMapState, active_map_id: selectedMapId, maps: updatedMaps };
    const newActiveMap = updatedMaps.find(m => m.id === selectedMapId);
    const newMonsters = newActiveMap?.combatants || [];

    // Charger les monstres de la nouvelle carte dans combat_state
    const updates: any = { map_state: newState };
    if (campaign?.in_combat) {
      const players = (campaign?.combat_state?.combatants || []).filter((c: any) => !c.is_monster);
      const allCombatants = [...players, ...newMonsters].sort((a: any, b: any) => b.initiative - a.initiative);
      updates.combat_state = { ...campaign.combat_state, combatants: allCombatants, turn_index: 0 };
    } else {
      updates.combat_state = { combatants: newMonsters, turn_index: 0, round: 1 };
    }

    await supabase.from('campaigns').update(updates).eq('id', id);
  };

  const handleRemoveMapSlot = async (mapId: string) => {
    if (mapId === multiMapState.active_map_id) return alert("Impossible de supprimer la carte active !");
    if (!confirm("Retirer cette carte préparée ?")) return;
    const maps = multiMapState.maps.filter(m => m.id !== mapId);
    const newState = { ...multiMapState, maps };
    await supabase.from('campaigns').update({ map_state: newState }).eq('id', id);
    if (selectedMapId === mapId) setSelectedMapId(multiMapState.active_map_id);
  };

  return (
    <div data-testid="div-maptab-root" 
      className="min-h-0 min-w-0 bg-stone-900 border border-stone-800 rounded-xl flex flex-col h-full overflow-hidden animate-in fade-in relative shadow-2xl"
      onMouseUp={() => { if (isDrawing.current) { isDrawing.current = false; saveFogToDB(); } }}
      onMouseLeave={() => { if (isDrawing.current) { isDrawing.current = false; saveFogToDB(); } }}
    >
      {/* === BARRE MULTI-MAPS (uniquement en mode MapTab complet) === */}
      {!isCampaignTab && (
        <div className="bg-stone-950 border-b border-stone-800 p-3 flex items-center gap-3 overflow-x-auto shrink-0 z-10 shadow-lg custom-scrollbar">
          {multiMapState.maps.map((slot) => (
            <div
              key={slot.id}
              onClick={() => { setSelectedMapId(slot.id); setIsExplorerOpen(false); setZoomLevel(100); }}
              className={`relative shrink-0 group rounded-xl overflow-hidden border-2 transition-all shadow-lg active:scale-95 cursor-pointer ${selectedMapId === slot.id ? 'border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/30' : 'border-stone-800 hover:border-stone-600'}`}
              style={{ width: 120 }} data-testid={`div-action-${slot.id || slot.name || Math.random().toString(36).substring(7)}`}
            >
              <div className="h-16 bg-stone-900 overflow-hidden">
                {slot.imageUrl && <img src={slot.imageUrl} alt={slot.name} className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity" />}
              </div>
              <div className="px-2 py-1.5 bg-stone-900 flex items-center justify-between gap-1">
                <span className="text-[9px] font-black text-stone-400 truncate uppercase tracking-wider font-serif">{slot.name}</span>
                {slot.id === multiMapState.active_map_id && <span className="text-[8px] font-black text-emerald-500 bg-emerald-950/50 border border-emerald-900/50 px-1.5 py-0.5 rounded-full uppercase tracking-wider shrink-0">Live</span>}
              </div>
              {slot.id !== multiMapState.active_map_id && selectedMapId === slot.id && (
                <button data-testid="btn-maptab-1" onClick={(e) => { e.stopPropagation(); handleRemoveMapSlot(slot.id); }} className="absolute top-1 right-1 w-5 h-5 bg-stone-950/90 text-red-500 hover:text-red-400 rounded-full text-xs font-black flex items-center justify-center border border-stone-800 opacity-0 group-hover:opacity-100 transition-opacity" title="Retirer">×</button>
              )}
            </div>
          ))}
          {multiMapState.maps.length < MAX_MAPS && (
            <button data-testid="btn-maptab-2" onClick={() => setIsExplorerOpen(!isExplorerOpen)} className={`shrink-0 w-16 h-[84px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all active:scale-95 ${isExplorerOpen ? 'border-amber-600 bg-amber-950/20 text-amber-500' : 'border-stone-700 hover:border-stone-500 text-stone-600 hover:text-stone-400'}`}>
              <span className="text-2xl">+</span>
              <span className="text-[8px] font-black uppercase tracking-widest">Carte</span>
            </button>
          )}
          {/* Upload direct */}
          <label className="shrink-0 w-16 h-[84px] rounded-xl border-2 border-dashed border-stone-700 hover:border-red-900/50 flex flex-col items-center justify-center cursor-pointer text-stone-600 hover:text-red-500 transition-all active:scale-95">
            <span className="text-lg">{isUploading ? "⏳" : "📤"}</span>
            <span className="text-[8px] font-black uppercase tracking-widest">{isUploading ? "..." : "Upload"}</span>
            <input data-testid="input-maptab-16" type="file" accept="image/*" className="hidden" disabled={isUploading} onChange={handleMapUpload} />
          </label>
          {/* Bouton Activer */}
          {selectedMapId && selectedMapId !== multiMapState.active_map_id && (
            <button data-testid="btn-maptab-3" onClick={handleActivateMap} className="shrink-0 ml-auto bg-emerald-900 border border-emerald-800 hover:bg-emerald-800 text-emerald-100 font-black py-2 px-5 rounded-xl shadow-xl transition-all active:scale-95 text-[10px] uppercase tracking-widest animate-in fade-in whitespace-nowrap">
              🔴 Mettre en Scène
            </button>
          )}
        </div>
      )}

      {/* === TOOLBAR === */}
      <div className="p-3 bg-stone-800 border-b border-stone-900 flex flex-wrap justify-between items-center shadow-lg z-10 shrink-0 gap-3">
        <h2 className="text-lg font-black text-red-700 font-serif uppercase tracking-[0.2em] flex items-center gap-2 whitespace-nowrap drop-shadow-sm">🗺️ {currentMap?.name || 'Cartographie'}</h2>

        {!isCampaignTab && (
          <div className="flex items-center gap-1.5 bg-stone-950 p-1 rounded-lg border border-stone-900 shadow-inner">
            <span className="text-[9px] font-black text-stone-600 uppercase px-1.5 hidden lg:block tracking-widest font-serif">Fog :</span>
            <button data-testid="btn-maptab-4" onClick={() => setFogMode("off")} className={`text-[10px] font-black px-3 py-1.5 rounded-md transition-all active:scale-95 uppercase tracking-widest ${fogMode === "off" ? 'bg-stone-800 text-amber-50 shadow-md' : 'text-stone-500 hover:text-stone-300'}`}>OFF</button>
            <button data-testid="btn-maptab-5" onClick={() => setFogMode("paint")} className={`text-[10px] font-black px-3 py-1.5 rounded-md transition-all active:scale-95 uppercase tracking-widest ${fogMode === "paint" ? 'bg-red-900 text-amber-50 shadow-md' : 'text-stone-500 hover:text-red-700'}`}>🖌️</button>
            <button data-testid="btn-maptab-6" onClick={() => setFogMode("erase")} className={`text-[10px] font-black px-3 py-1.5 rounded-md transition-all active:scale-95 uppercase tracking-widest ${fogMode === "erase" ? 'bg-amber-700 text-amber-50 shadow-md' : 'text-stone-500 hover:text-amber-600'}`}>🧽</button>
            <button data-testid="btn-maptab-7" onClick={fillAllFog} className="text-sm font-black px-2 py-1 text-stone-500 hover:text-red-700 transition-colors" title="Tout cacher">⬛</button>
            <button data-testid="btn-maptab-8" onClick={clearAllFog} className="text-sm font-black px-2 py-1 text-stone-500 hover:text-amber-600 transition-colors" title="Tout révéler">🔲</button>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button data-testid="btn-maptab-9" onClick={() => { setIsRulerMode(!isRulerMode); setRulerStart(null); setRulerHover(null); }} className={`font-black py-2 px-3 rounded-lg shadow-lg transition-all active:scale-95 text-[10px] uppercase tracking-widest border ${isRulerMode ? 'bg-amber-950/40 text-amber-500 border-amber-900/50' : 'bg-stone-900 text-stone-400 border-stone-800'}`} title="Mesurer">
            📏
          </button>
          <button data-testid="btn-maptab-10" onClick={() => setFreeMoveMode(!freeMoveMode)} className={`font-black py-2 px-3 rounded-lg shadow-lg transition-all active:scale-95 text-[10px] uppercase tracking-widest border ${freeMoveMode ? 'bg-red-950/40 text-red-700 border-red-900/30' : 'bg-stone-900 text-stone-400 border-stone-800'}`}>
            {freeMoveMode ? '🔓' : '🔒'}
          </button>
          <button data-testid="btn-maptab-11" onClick={handleClearTokens} className="bg-stone-900 hover:bg-red-900/20 text-stone-500 hover:text-red-700 border border-stone-800 font-black py-2 px-3 rounded-lg shadow-lg transition-all active:scale-95 text-sm" title="Vider la table">🧹</button>
        </div>
      </div>

      <div data-testid="div-maptab-entities" className="min-h-0 min-w-0 flex-1 flex flex-col md:flex-row overflow-hidden relative">
        <div className="w-full md:w-56 max-h-32 md:max-h-none bg-stone-950/80 border-b md:border-b-0 md:border-r border-stone-900 p-2 md:p-4 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-y-auto shrink-0 z-10 shadow-2xl backdrop-blur-md custom-scrollbar">
          <h3 className="w-20 md:w-auto shrink-0 text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] md:mb-3 md:border-b md:border-stone-900 md:pb-3 font-serif flex items-center">Bestiaire & Héros</h3>
          {allEntities.map((ent: any) => {
            const entityImage = ent.avatar_url || getTokenImage(ent.name, ent.id, ent.is_monster);
            const isHiddenMonster = ent.is_monster && campaign?.combat_state?.combatants?.find((c: any) => c.id === ent.id)?.is_hidden;

            return (
              <div key={ent.id} className="w-40 md:w-auto shrink-0 flex flex-col gap-1">
                <div
                  onClick={() => setSelectedTokenId(selectedTokenId === ent.id ? null : ent.id)}
                  className={`p-2.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-3 border shadow-sm ${selectedTokenId === ent.id ? 'bg-stone-800 border-amber-900/40 text-amber-50 shadow-[0_0_15px_rgba(217,119,6,0.15)] ring-1 ring-amber-900/20' : 'bg-stone-900/60 border-stone-800 text-stone-500 hover:bg-stone-800'}`} data-testid={`div-set-selected-token-id-${ent.id || ent.name || Math.random().toString(36).substring(7)}`}
                >
                  <div className={`w-9 h-9 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-stone-950 border-2 ${ent.is_monster ? 'border-red-900/50' : ent.is_npc ? 'border-emerald-900/50' : 'border-amber-900/50'}`}>
                    {entityImage ? <img src={entityImage} className="w-full h-full object-cover grayscale-[0.2]" alt={ent.name} /> : <span className="text-xl">{ent.is_monster ? '👹' : ent.is_npc ? '🎭' : '👤'}</span>}
                  </div>
                  <span className="truncate flex-1 font-serif tracking-tight uppercase">
                    {isHiddenMonster && <span title="Caché">🙈 </span>}
                    {ent.name}
                  </span>
                  {ent.is_monster && ent.hp <= 0 && <span className="text-sm opacity-60">💀</span>}
                </div>
                {selectedTokenId === ent.id && (
                  <div className="pl-3 flex gap-1.5 items-center animate-in fade-in slide-in-from-top-1 mt-1">
                    <span className="text-[8px] text-stone-600 font-black uppercase mr-1">Aura:</span>
                    {[
                      { color: "rgba(217,119,6,0.15)", border: "rgba(217,119,6,0.6)", bg: "bg-amber-500", radius: 3, label: "Dorée" },
                      { color: "rgba(22,163,74,0.15)", border: "rgba(22,163,74,0.6)", bg: "bg-emerald-500", radius: 3, label: "Verte" },
                      { color: "rgba(185,28,28,0.15)", border: "rgba(185,28,28,0.6)", bg: "bg-red-500", radius: 3, label: "Rouge" },
                      { color: "rgba(168,162,158,0.15)", border: "rgba(168,162,158,0.6)", bg: "bg-stone-400", radius: 1, label: "Petite" },
                    ].map(aura => {
                      const token = currentTokens.find((t: any) => t.id === ent.id);
                      const isActive = token?.aura?.color === aura.color;
                      return (
                        <button data-testid="btn-maptab-12"
                          key={aura.label}
                          onClick={() => handleToggleAura(ent.id, { radius: aura.radius, color: aura.color, border: aura.border })}
                          className={`w-6 h-6 rounded-full border-2 transition-all active:scale-90 hover:scale-110 ${aura.bg} ${isActive ? 'ring-2 ring-white shadow-lg scale-110' : 'opacity-60 hover:opacity-100 border-transparent'}`}
                          title={isActive ? `Retirer ${aura.label}` : aura.label}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* === EXPLORATEUR INTÉGRÉ ou CARTE === */}
        {!isCampaignTab && isExplorerOpen ? (
          <div className="flex-1 overflow-hidden">
            <MapExplorer onSelectMap={handleSelectMapFromExplorer} onCancel={() => setIsExplorerOpen(false)} />
          </div>
        ) : (
          <div className={`min-h-0 min-w-0 flex-1 overflow-auto bg-stone-950 p-8 relative custom-scrollbar flex ${fogMode !== "off" ? "cursor-crosshair" : ""}`}>
            {currentImageUrl ? (
              <div
                className="relative m-auto border-4 border-stone-900 rounded-2xl shadow-[0_0_100px_rgba(0,0,0,0.8)] shrink-0 transition-all duration-300 origin-top-left ring-2 ring-stone-800"
                style={{ width: `${zoomLevel}%`, minWidth: '800px' }}
              >
                <div className="relative w-full h-full">
                  <img src={currentImageUrl} alt="Battlemap" className="w-full h-auto opacity-95 block pointer-events-none" />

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

                      const isHiddenMonster = combatantInfo?.is_monster && campaign?.combat_state?.combatants?.find((c: any) => c.id === combatantInfo.id)?.is_hidden;

                      let isReachable = false;
                      let isSelf = false;
                      if (activeTokenOnMap && fogMode === "off") {
                        const dist = Math.abs(x - activeTokenOnMap.x) + Math.abs(y - activeTokenOnMap.y);
                        if (dist > 0 && dist <= activeMaxCases) isReachable = true;
                        if (dist === 0) isSelf = true;
                      }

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
                        ? "bg-red-900/60 border-red-500 z-40 animate-pulse cursor-crosshair shadow-[inset_0_0_20px_rgba(153,27,27,0.5)]"
                        : (aoeRequest && isWithinRangeLimit)
                          ? "bg-amber-900/10 border-amber-900/30 cursor-crosshair"
                          : isSelf && !aoeRequest
                            ? "bg-amber-500/30 border-amber-400 z-10 hover:bg-amber-50/10"
                            : isReachable && !aoeRequest
                              ? "bg-green-900/20 border-green-900/40 z-0 hover:bg-amber-50/10"
                              : "border-stone-800/20 z-0 hover:bg-amber-50/5";

                      return (
                        <div
                          key={i}
                          onMouseDown={(e) => {
                            if (isRulerMode || e.altKey) {
                              if (!rulerStart) {
                                setRulerStart({ x, y });
                                setRulerHover({ x, y });
                              } else {
                                setRulerStart(null);
                                setRulerHover(null);
                              }
                              return;
                            }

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
                          onMouseEnter={(e) => {
                            if ((isRulerMode || e.altKey) && rulerStart) setRulerHover({ x, y });
                            if (aoeRequest) setHoverPos({ x, y });
                            if (fogMode !== "off" && isDrawing.current) {
                              handleFogDraw(x, y);
                            }
                          }}
                          onMouseLeave={() => {
                            if (aoeRequest) setHoverPos(null);
                          }}
                          className={`border transition-colors relative ${tileBg} ${fogMode === "off" && !aoeRequest ? "hover:bg-amber-50/10 cursor-pointer" : ""}`}
                        >
                          {tilePings.map(ping => (
                            <div key={ping.id} className="absolute inset-0 z-[100] flex items-center justify-center pointer-events-none">
                              <div className={`absolute w-full h-full rounded-full opacity-75 animate-ping ${ping.color}`}></div>
                              <div className={`w-4 h-4 rounded-full shadow-[0_0_10px_rgba(0,0,0,0.8)] border-2 border-white ${ping.color}`}></div>
                            </div>
                          ))}

                          {tokenHere?.aura && (
                            <div
                              className="absolute z-0 rounded-full animate-pulse pointer-events-none"
                              style={{
                                width: `calc(100% + ${tokenHere.aura.radius * 2 * 100}%)`,
                                height: `calc(100% + ${tokenHere.aura.radius * 2 * 100}%)`,
                                top: `-${tokenHere.aura.radius * 100}%`,
                                left: `-${tokenHere.aura.radius * 100}%`,
                                backgroundColor: tokenHere.aura.color,
                                border: `2px dashed ${tokenHere.aura.border}`,
                              }}
                            ></div>
                          )}

                          {combatantInfo && (
                            <div className={`absolute inset-0 rounded-full border-2 shadow-black/80 shadow-2xl text-lg transition-all duration-300 overflow-hidden z-10 ${sizeClass} ${combatantInfo.is_monster ? 'bg-stone-900 border-red-700' : 'bg-amber-700 border-amber-400'} ${combatantInfo.is_monster && combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''} ${isHiddenMonster ? 'ring-4 ring-red-900/50 opacity-60' : ''}`} title={combatantInfo.name}>
                              {isHiddenMonster && <div className="absolute top-0 right-0 text-[8px] bg-stone-950 border border-red-900/50 rounded-full p-0.5 z-50">🙈</div>}

                              {combatantInfo.is_monster && combatantInfo.hp <= 0 ? (
                                <div className="w-full h-full flex items-center justify-center font-sans">💀</div>
                              ) : (
                                (() => {
                                  if (combatantInfo.avatar_url) return <img src={combatantInfo.avatar_url} className="w-full h-full object-cover bg-stone-950" alt="" />;
                                  const faToken = getTokenImage(combatantInfo.name, combatantInfo.id, combatantInfo.is_monster);
                                  if (faToken) return <img src={faToken} className="w-full h-full object-cover bg-stone-950" alt="" />;
                                  return <div className="w-full h-full flex items-center justify-center font-black bg-stone-950 text-amber-50">{combatantInfo.is_monster ? '👹' : combatantInfo.is_npc ? '🎭' : '👤'}</div>;
                                })()
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[45]" />

                  {(isRulerMode || rulerStart) && rulerStart && rulerHover && (
                    <>
                      <svg className="absolute inset-0 w-full h-full pointer-events-none z-[150] overflow-visible">
                        <line
                          x1={`${(rulerStart.x + 0.5) * (100 / gridX)}%`}
                          y1={`${(rulerStart.y + 0.5) * (100 / gridY)}%`}
                          x2={`${(rulerHover.x + 0.5) * (100 / gridX)}%`}
                          y2={`${(rulerHover.y + 0.5) * (100 / gridY)}%`}
                          stroke="rgba(245, 158, 11, 0.9)"
                          strokeWidth="6"
                          strokeDasharray="12 6"
                          strokeLinecap="round"
                        />
                        <circle cx={`${(rulerStart.x + 0.5) * (100 / gridX)}%`} cy={`${(rulerStart.y + 0.5) * (100 / gridY)}%`} r="8" fill="rgba(245, 158, 11, 0.9)" />
                        <circle cx={`${(rulerHover.x + 0.5) * (100 / gridX)}%`} cy={`${(rulerHover.y + 0.5) * (100 / gridY)}%`} r="8" fill="rgba(245, 158, 11, 0.9)" />
                      </svg>

                      {(() => {
                        const distCases = Math.max(Math.abs(rulerStart.x - rulerHover.x), Math.abs(rulerStart.y - rulerHover.y));
                        if (distCases === 0) return null;
                        return (
                          <div
                            className="absolute z-[160] pointer-events-none flex items-center justify-center bg-stone-900/95 border-2 border-amber-500 text-amber-100 px-3 py-1.5 rounded-lg text-sm font-mono font-black shadow-2xl"
                            style={{
                              left: `calc(${(rulerHover.x + 0.5) * (100 / gridX)}% + 20px)`,
                              top: `calc(${(rulerHover.y + 0.5) * (100 / gridY)}% - 20px)`,
                              transform: 'translate(0, -50%)'
                            }}
                          >
                            {distCases * 1.5}m
                          </div>
                        );
                      })()}
                    </>
                  )}

                </div>
              </div>
            ) : (
              <div className="flex m-auto items-center justify-center text-stone-700 font-black uppercase tracking-[0.3em] text-center p-12 font-serif italic border-2 border-dashed border-stone-900/50 rounded-3xl">
                La table est vide... l&apos;aventure n&apos;attends que vous.
              </div>
            )}
          </div>
        )}
      </div>

      {currentImageUrl && (
        <div className="absolute bottom-24 right-8 bg-stone-900/90 backdrop-blur border border-stone-800 rounded-xl shadow-2xl p-2 flex items-center gap-3 z-[100]">
          <button data-testid="btn-maptab-13" onClick={() => setZoomLevel(prev => Math.max(30, prev - 20))} className="w-9 h-9 flex items-center justify-center bg-stone-800 hover:bg-stone-700 rounded-lg text-amber-500 font-black transition-all active:scale-90">-</button>
          <span className="text-xs font-black text-stone-400 w-12 text-center font-mono">{zoomLevel}%</span>
          <button data-testid="btn-maptab-14" onClick={() => setZoomLevel(prev => prev + 20)} className="w-9 h-9 flex items-center justify-center bg-stone-800 hover:bg-stone-700 rounded-lg text-amber-500 font-black transition-all active:scale-95">+</button>
          <div className="w-px h-6 bg-stone-800 mx-1"></div>
          <button data-testid="btn-maptab-15" onClick={() => setZoomLevel(100)} className="px-3 py-1.5 text-[10px] font-black text-stone-500 hover:text-amber-500 transition-colors uppercase tracking-widest">Reset</button>
        </div>
      )}
    </div>
  );
}