/**
 * @file MapTab.tsx
 * Composant principal de la VTT (Virtual TableTop) côté joueur, gérant la carte visuelle, les déplacements, lignes de vue et effets de zone.
 */
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { getTokenImage } from "../../../lib/tokenUtils";
import { generateLoot, isLootTargetInRange } from "../../../lib/lootEngine";
import { getConditionFlags } from "../../../lib/conditionEngine";
import { calculateDistance, calculateEffectiveSpeed } from "../../../lib/dndMath";
import { getActiveMap } from "../../../lib/mapStateUtils";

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
            const dist = calculateDistance({ x: startX, y: startY }, source);
            if (dist !== null && dist > req.maxRange) return false;
        }
        return x === startX && y === startY;
    }                
    if (req.type === 'circle' || req.type === 'sphere' || req.type === 'cylinder' || req.type === 'radius') {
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
  // Extraction de la vitesse de base (30 par défaut)
  let speedFt = 30;
  if (typeof combatant.speed === 'number') speedFt = combatant.speed;
  else if (typeof combatant.speed === 'string') speedFt = parseInt(combatant.speed, 10) || 30;
  else if (combatant.speed?.walk) speedFt = parseInt(combatant.speed.walk, 10) || 30;
  else if (combatant.data?.speed?.walk) speedFt = parseInt(combatant.data.speed.walk, 10) || 30;

  const flags = getConditionFlags(combatant.active_conditions || []);
  const effectiveSpeedFt = calculateEffectiveSpeed(speedFt, flags.speedMultiplier);
  
  return Math.floor(effectiveSpeedFt / 5);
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
 * @param props.movementUsed - Mouvement déjà consommé ce tour (en pieds).
 * @param props.setMovementUsed - Fonction pour mettre à jour le mouvement consommé.
 * @param props.isMyTurn - Indique si c'est le tour du joueur actuel.
 * @returns Le composant visuel de la carte 2D.
 */
export default function MapTab({ 
  campaign, 
  playerId, 
  aoeRequest, 
  setAoeRequest,
  movementUsed = 0,
  setMovementUsed,
  isMyTurn
}: { 
  campaign: any, 
  playerId: string, 
  aoeRequest?: any, 
  setAoeRequest?: any,
  movementUsed?: number,
  setMovementUsed?: (val: any) => void,
  isMyTurn?: boolean
}) {
  const [characters, setCharacters] = useState<any[]>([]);
  const [inspectedEntity, setInspectedEntity] = useState<any | null>(null);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);

  const [pings, setPings] = useState<{x: number, y: number, id: string, color: string}[]>([]);
  const pingChannelRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverPos, setHoverPos] = useState<{x: number, y: number} | null>(null);

  const [isRulerMode, setIsRulerMode] = useState(false);
  const [rulerStart, setRulerStart] = useState<{x: number, y: number} | null>(null);
  const [rulerHover, setRulerHover] = useState<{x: number, y: number} | null>(null);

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

  const activeMap = getActiveMap(campaign?.map_state);
  const currentImageUrl = activeMap?.imageUrl || null;
  const currentTokens = activeMap?.tokens || [];
  const fog = activeMap?.fog || [];
  const gridX = activeMap?.gridX || 20;
  const gridY = activeMap?.gridY || 20;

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
  const npcs = (campaign?.npcs || []).filter((n: any) => !n.map_url || n.map_url === currentImageUrl).map((n: any) => ({
    id: n.id, name: n.firstname ? `${n.firstname} ${n.name}` : n.name, hp: 1, is_monster: false, is_npc: true, avatar_url: n.image_url, speed: "30", active_conditions: [], public_message: n.public_message
  }));
  const allEntities = [...monsters, ...players, ...npcs];

  const handleMapClick = async (x: number, y: number) => {
    if (currentImageUrl && fog.includes(`${x}-${y}`)) return;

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
    const newTokens = [...currentTokens];
    const playerInfo = allEntities.find((c: any) => c.id === selectedTokenId);
    const totalCases = getSpeedInCases(playerInfo);
    
    // Si on est en combat et que c'est notre tour, on limite le mouvement par la réserve restante
    let allowedDist = totalCases;
    const isCombatTurn = campaign?.in_combat && isMyTurn && selectedTokenId === playerId;
    if (isCombatTurn) {
      allowedDist = Math.max(0, totalCases - Math.floor(movementUsed / 5));
    }

    if (existingTokenIndex >= 0) {
      const existing = newTokens[existingTokenIndex];
      if (existing.x === x && existing.y === y) {
        setSelectedTokenId(null);
        return;
      } else {
        const dist = Math.abs(x - existing.x) + Math.abs(y - existing.y);

        if (dist > allowedDist) {
          // alert(`🚫 Déplacement impossible !\nMouvement restant : ${allowedDist} cases (demandé : ${dist}).`);
          return; 
        }
        newTokens[existingTokenIndex] = { id: selectedTokenId, x, y };
        
        // Mise à jour de la réserve de mouvement du joueur
        if (isCombatTurn && setMovementUsed) {
          setMovementUsed((prev: number) => prev + dist * 5);
        }
      }
    } else {
      newTokens.push({ id: selectedTokenId, x, y });
    }

    let updatedFog = activeMap?.fog || [];
    let newlyClearedFog: string[] = [];

    // Le joueur dissipe le brouillard
    const oldFog = [...updatedFog];
    updatedFog = updatedFog.filter((fKey: string) => {
      const [fx, fy] = fKey.split('-').map(Number);
      const distToFog = Math.abs(fx - x) + Math.abs(fy - y);
      return distToFog > totalCases; 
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

    // Build the updated active map and save it within the multi-map state
    const { migrateMapState, updateMapSlot } = await import("../../../lib/mapStateUtils");
    const multiState = migrateMapState(campaign?.map_state);
    if (!multiState.active_map_id) return;

    const mapUpdates: any = { tokens: newTokens, fog: updatedFog };
    const updatedMultiState = updateMapSlot(multiState, multiState.active_map_id, mapUpdates);

    const updates: any = { map_state: updatedMultiState };
    if (combatantsChanged) {
      updates.combat_state = { ...campaign.combat_state, combatants: updatedCombatants };
    }

    await supabase.from('campaigns').update(updates).eq('id', campaign.id);
    setSelectedTokenId(null); 
  };

  const handleLootMonster = async () => {
    if (!inspectedEntity || !campaign?.id) return;
    
    const activeMapForLoot = getActiveMap(campaign?.map_state);
    const myToken = (activeMapForLoot?.tokens || []).find((t:any) => t.id === playerId);
    const monsterToken = (activeMapForLoot?.tokens || []).find((t:any) => t.id === inspectedEntity.id);
    
    if (!myToken || !monsterToken) {
      alert("Impossible de vérifier la proximité : votre pion ou le monstre manque sur la carte.");
      return;
    }

    if (!isLootTargetInRange(myToken, monsterToken)) {
      alert("Vous devez être à une case du monstre pour fouiller son cadavre.");
      return;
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
    const lootMessages = [];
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

  const handleNpcClick = async (npc: any) => {
    if (!npc.public_message) return;
    const char = characters.find(c => c.id === playerId);
    const msg = `🎭 **${npc.name}** à ${char?.name || 'un joueur'} : "${npc.public_message}"`;
    await supabase.from('campaign_logs').insert({ campaign_id: campaign.id, message: msg });
  };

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
  const totalMaxCases = activeTokenInfo ? getSpeedInCases(activeTokenInfo) : 0;
  
  // Calcul du mouvement restant affichable (en cases)
  let remainingMaxCases = totalMaxCases;
  if (campaign?.in_combat && isMyTurn && selectedTokenId === playerId) {
    remainingMaxCases = Math.max(0, totalMaxCases - Math.floor(movementUsed / 5));
  }

  return (
    <div className="bg-stone-900/40 border border-stone-800 rounded-2xl flex flex-col h-full overflow-hidden animate-in fade-in relative backdrop-blur-md shadow-2xl">
      <div className="p-3 sm:p-4 bg-stone-900/50 border-b border-stone-800 flex flex-wrap justify-between items-center gap-3 shadow-md z-10 shrink-0">
        <h2 className="text-sm font-black text-amber-500 uppercase tracking-[0.2em] flex items-center gap-2 font-serif">
          Plateau tactique
        </h2>

        {aoeRequest && (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2" role="status" aria-live="polite">
            <p className="min-w-0 text-xs text-stone-200">
              <span className="font-bold text-red-300">{aoeRequest.label || (aoeRequest.type === 'single' ? 'Choisissez une cible dans la zone rouge.' : 'Choisissez une zone sur la carte.')}</span>
              {aoeRequest.type === 'single' && aoeRequest.maxRange && (
                <span className="ml-2 text-stone-400">
                  {aoeRequest.normalRangeCases && aoeRequest.normalRangeCases < aoeRequest.maxRange
                    ? `${aoeRequest.normalRangeCases} cases normales, ${aoeRequest.maxRange} max. (désavantage au-delà)`
                    : `Portée : ${aoeRequest.maxRange} cases`}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                aoeRequest.resolve([]);
                setAoeRequest(null);
              }}
              className="shrink-0 rounded-md border border-stone-700 px-3 py-1.5 text-xs font-bold text-stone-300 hover:bg-stone-800"
            >
              Annuler
            </button>
          </div>
        )}
        
        <button data-testid="btn-maptab-1" 
          onClick={() => {
            setIsRulerMode(!isRulerMode);
            setRulerStart(null);
            setRulerHover(null);
          }} 
          className={`font-black py-1.5 px-4 rounded-lg shadow-md transition-all active:scale-95 text-[10px] uppercase tracking-widest border ${isRulerMode ? 'bg-amber-950/40 text-amber-500 border-amber-900/50 shadow-[0_0_10px_rgba(245,158,11,0.3)]' : 'bg-stone-900 text-stone-400 border-stone-800'}`}
          title="Outil de Mesure"
        >
          📏 {isRulerMode ? 'Mesure...' : 'Mesurer'}
        </button>
      </div>

      <div data-testid="div-play-maptab-content"  className="flex-1 overflow-auto bg-stone-950 p-4 relative custom-scrollbar flex">
          {currentImageUrl ? (
            <div 
              className="relative m-auto border-[6px] border-stone-800 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.8)] shrink-0 transition-all duration-300 origin-top-left"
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
                      if (dist > 0 && dist <= remainingMaxCases) isReachable = true;
                      if (dist === 0) isSelf = true;
                    }

                    // --- GESTION DU GABARIT DE ZONE (AoE) ---
                    let isWithinAoE = false;
                    if (aoeRequest && hoverPos) {
                      isWithinAoE = isTileInAoE(hoverPos.x, hoverPos.y, x, y, aoeRequest);
                    }

                    let isWithinRangeLimit = false;
                    let distanceFromSource: number | null = null;
                    if (aoeRequest && aoeRequest.maxRange && aoeRequest.source && !isFogged) {
                      distanceFromSource = calculateDistance({ x, y }, aoeRequest.source);
                      if (distanceFromSource !== null && distanceFromSource <= aoeRequest.maxRange && (aoeRequest.type !== 'single' || distanceFromSource > 0 || aoeRequest.allowSelfTarget)) {
                        isWithinRangeLimit = true;
                      }
                    }

                    let tileBg = "border-white/5";
                    let tileZ = "z-0"; // Gestion stricte du plan de profondeur
                    let tileStyle = {};

                    // Si la case contient un token (joueur ou monstre), elle doit passer au-dessus !
                    if (combatantInfo && !isFogged) tileZ = "z-40";

                    if (isFogged) {
                      tileBg += " cursor-not-allowed border-transparent"; 
                      tileZ = "z-50"; 
                    } else if (aoeRequest && isWithinAoE) {
                      const aoeColor = aoeRequest.color || 'rgba(239, 68, 68, 0.5)';
                      tileBg += ` border-red-200 cursor-crosshair`;
                      tileStyle = { backgroundColor: aoeColor };
                      tileZ = "z-40";
                    } else if (aoeRequest?.type === 'single' && isWithinRangeLimit) {
                      tileBg += distanceFromSource !== null && aoeRequest.normalRangeCases && distanceFromSource > aoeRequest.normalRangeCases
                        ? " bg-red-950/25 border-amber-500/40 cursor-crosshair"
                        : " bg-red-900/30 border-red-500/40 cursor-crosshair";
                    } else if (aoeRequest && isWithinRangeLimit) {
                      tileBg += " bg-yellow-500/10 border-yellow-500/30 cursor-crosshair"; 
                    } else if (isSelf && !aoeRequest) {
                      tileBg += " bg-red-900/40 border-red-500/50 cursor-pointer hover:bg-red-900/60";
                      if (!combatantInfo) tileZ = "z-10"; // La case rouge ne passe plus par-dessus un monstre adjacent
                    } else if (isReachable && !aoeRequest) {
                      tileBg += " bg-amber-900/30 border-amber-500/40 cursor-pointer hover:bg-amber-900/50";
                    } else {
                      tileBg += " hover:bg-white/20 cursor-pointer";
                    }

                    return (
                      <div 
                        key={i} 
                        onMouseDown={(e) => {
                          if (isRulerMode || e.altKey) {
                            if (!rulerStart) {
                              setRulerStart({x, y});
                              setRulerHover({x, y});
                            } else {
                              setRulerStart(null);
                              setRulerHover(null);
                            }
                            return;
                          }

                          if (aoeRequest) {
                            const distanceFromSource = aoeRequest.source
                              ? calculateDistance({ x, y }, aoeRequest.source)
                              : null;
                            if (aoeRequest.maxRange && distanceFromSource !== null && distanceFromSource > aoeRequest.maxRange) return;

                            if (aoeRequest.type === 'single') {
                              const selectedToken = currentTokens.find((token: any) => token.x === x && token.y === y);
                              const selectedCombatant = campaign?.combat_state?.combatants?.find((combatant: any) => combatant.id === selectedToken?.id);
                              if (!selectedToken || !selectedCombatant || selectedCombatant.is_hidden) return;
                              aoeRequest.resolve([selectedToken]);
                            } else {
                              const hitTokens = currentTokens.filter((token: any) => isTileInAoE(x, y, token.x, token.y, aoeRequest));
                              aoeRequest.resolve(hitTokens);
                            }
                            setAoeRequest(null);
                            return;
                          }
                          if (e.shiftKey) { handlePing(x, y); return; }
                          if (!isFogged) handleMapClick(x, y);
                        }} 
                        onMouseEnter={(e) => { 
                          if ((isRulerMode || e.altKey) && rulerStart) setRulerHover({x, y});
                          if (aoeRequest) setHoverPos({x, y}); 
                        }}
                        onMouseLeave={() => { if (aoeRequest) setHoverPos(null); }}
                        className={`border transition-colors relative ${tileBg} ${tileZ}`}
                        style={tileStyle}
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

                        {combatantInfo && !isFogged && !isHiddenMonster && (
                          <div 
                            className={`absolute rounded-full border-2 shadow-black/50 shadow-lg text-lg transition-all duration-300 overflow-hidden ${sizeClass} ${combatantInfo.is_monster ? 'bg-stone-900 border-red-700 hover:scale-110 z-20' : 'bg-red-900 border-amber-400/40'} ${combatantInfo.is_monster && combatantInfo.hp <= 0 ? 'opacity-50 grayscale' : ''}`} 
                            title={combatantInfo.name}
                            onClick={(e) => {
                              if (aoeRequest) return;
                              if (combatantInfo.is_monster) {
                                e.stopPropagation(); 
                                setInspectedEntity(combatantInfo);
                              } else if (combatantInfo.is_npc) {
                                e.stopPropagation();
                                handleNpcClick(combatantInfo);
                              }
                            }} data-testid={`div-action-${combatantInfo.id || combatantInfo.name || Math.random().toString(36).substring(7)}`}
                          >
                            {combatantInfo.is_monster && combatantInfo.hp <= 0 ? (
                               <div className="w-full h-full flex items-center justify-center">💀</div>
                            ) : (
                              (() => {
                                if (combatantInfo.avatar_url) return <img src={combatantInfo.avatar_url} className="w-full h-full object-cover bg-stone-950" alt="" />;
                                const faToken = getTokenImage(combatantInfo.name, combatantInfo.id, combatantInfo.is_monster);
                                if (faToken) return <img src={faToken} className="w-full h-full object-cover bg-stone-950" alt="" />;
                                return <div className="w-full h-full flex items-center justify-center font-bold bg-stone-950 text-white">{combatantInfo.is_monster ? '👹' : combatantInfo.is_npc ? '🎭' : '👤'}</div>;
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
            <div className="flex m-auto items-center justify-center text-stone-700 font-black uppercase tracking-[0.2em] text-center p-8 font-serif italic">
              — La table est vide —
            </div>
          )}

          
        </div>
        {currentImageUrl && (
            <div className="absolute bottom-24 right-8 bg-stone-900/90 backdrop-blur border border-stone-800 rounded-xl shadow-2xl p-2 flex items-center gap-3 z-[100]">
              <button data-testid="btn-maptab-2" onClick={() => setZoomLevel(prev => Math.max(30, prev - 20))} className="w-9 h-9 flex items-center justify-center bg-stone-800 hover:bg-stone-700 rounded-lg text-amber-500 font-black transition-all active:scale-90">-</button>
              <span className="text-xs font-black text-stone-400 w-12 text-center font-mono">{zoomLevel}%</span>
              <button data-testid="btn-maptab-3" onClick={() => setZoomLevel(prev => prev + 20)} className="w-9 h-9 flex items-center justify-center bg-stone-800 hover:bg-stone-700 rounded-lg text-amber-500 font-black transition-all active:scale-95">+</button>
              <div className="w-px h-6 bg-stone-800 mx-1"></div>
              <button data-testid="btn-maptab-4" onClick={() => setZoomLevel(100)} className="px-3 py-1.5 text-[10px] font-black text-stone-500 hover:text-amber-500 transition-colors uppercase tracking-widest">Reset</button>
            </div>
          )}

        <div data-testid="div-play-maptab-heroes"  className="bg-stone-900 border-t border-stone-800 p-4 flex items-center gap-4 overflow-x-auto shrink-0 z-10 shadow-[0_-10px_30px_rgba(0,0,0,0.4)]">
          <span data-testid="span-play-maptab-heroes-label"  className="text-[10px] font-black text-stone-600 uppercase tracking-[0.2em] whitespace-nowrap hidden md:block font-serif ml-2">Les Héros vifs :</span>
          {players.map((ent: any) => {
            const entityImage = ent.avatar_url || getTokenImage(ent.name, ent.id, ent.is_monster);
            const isMe = ent.id === playerId; 
            
            return (
              <div 
                key={ent.id} 
                onClick={() => {
                  if (isMe) setSelectedTokenId(selectedTokenId === ent.id ? null : ent.id);
                }} 
                className={`p-2.5 pr-4 rounded-xl text-xs font-black transition-all flex items-center gap-3 border uppercase tracking-tight ${isMe ? 'cursor-pointer hover:shadow-inner' : 'cursor-default opacity-60'} ${selectedTokenId === ent.id ? 'bg-red-900/40 border-red-900 text-amber-50 shadow-[0_0_15px_rgba(153,27,27,0.3)]' : 'bg-stone-950/50 border-stone-800 text-stone-500'}`} data-testid={`div-action-${ent.id || ent.name || Math.random().toString(36).substring(7)}`}
              >
                <div data-testid={`div-ent-avatar-${ent.id}`}  className={`w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-stone-900 border ${selectedTokenId === ent.id ? 'border-amber-400/50' : 'border-stone-800'}`}>
                  {entityImage ? <img src={entityImage} className="w-full h-full object-cover" alt={ent.name} /> : <span data-testid="span-click-maptab-12" className="text-base">👤</span>}
                </div>
                <span className="truncate whitespace-nowrap">{ent.name} {isMe && "(Vous)"}</span>
              </div>
            );
          })}
        </div>

        {inspectedEntity && (
          <div className="fixed inset-0 bg-stone-950/90 z-[100] flex items-center justify-center p-4 animate-in fade-in backdrop-blur-md" onClick={() => setInspectedEntity(null)} data-testid="div-set-inspected-entity">
            <div data-testid="div-click-maptab-10" className="bg-stone-900 border-2 border-red-900 rounded-[2rem] p-10 shadow-[0_0_80px_rgba(0,0,0,0.8)] relative flex flex-col items-center max-w-sm w-full transform transition-all scale-100 ring-4 ring-red-950/20" onClick={e => e.stopPropagation()}>
              <button data-testid="btn-maptab-5" onClick={() => setInspectedEntity(null)} className="absolute top-6 right-6 text-stone-600 hover:text-amber-500 font-black text-2xl z-10 leading-none transition-colors">×</button>
              <h2 className="text-3xl font-black text-red-700 mb-8 text-center uppercase tracking-widest font-serif drop-shadow-md">{inspectedEntity.name}</h2>
              <div className="w-60 h-60 rounded-2xl bg-stone-950 border-4 border-red-950 flex items-center justify-center overflow-hidden shadow-2xl relative">
                {(() => {
                  if (inspectedEntity.avatar_url) return <img src={inspectedEntity.avatar_url} className="w-full h-full object-cover" alt="" />;
                  const faToken = getTokenImage(inspectedEntity.name, inspectedEntity.id, true);
                  if (faToken) return <img src={faToken} className="w-full h-full object-cover" alt="" />;
                  return <span className="text-8xl">👹</span>;
                })()}
              </div>

              {inspectedEntity.hp <= 0 && (
                <div className="mt-10 flex flex-col gap-4 w-full">
                  <div className="bg-red-950/40 border border-red-900/50 text-red-600 font-black px-4 py-3 rounded-xl flex items-center justify-center gap-3 uppercase tracking-widest text-xs font-serif italic">
                    <span className="text-lg">💀</span> Créature vaincue
                  </div>
                  
                  {inspectedEntity.is_monster && !inspectedEntity.is_looted && (
                    <button data-testid="btn-maptab-6" 
                      onClick={handleLootMonster}
                      className="bg-amber-700 hover:bg-amber-600 text-amber-50 font-black px-6 py-4 rounded-xl shadow-2xl transition-all active:scale-95 uppercase tracking-widest text-xs border border-amber-800"
                    >
                      💰 Fouiller le cadavre
                    </button>
                  )}
                  
                  {inspectedEntity.is_monster && inspectedEntity.is_looted && (
                    <div className="bg-stone-950/40 border border-stone-800 text-stone-600 font-black px-4 py-3 rounded-xl text-center text-[10px] uppercase tracking-widest font-serif italic">
                      Déjà fouillé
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
