/**
 * @file mapStateUtils.ts
 * Utilitaires pour le système multi-maps : migration, helpers, types.
 * Gère la transition de l'ancien format plat vers le nouveau format multi-cartes.
 */

/** Nombre maximum de cartes préparées simultanément */
export const MAX_MAPS = 10;

/** Un slot de carte individuel avec ses propres tokens, fog, combatants, etc. */
export interface MapSlot {
  id: string;
  name: string;
  imageUrl: string;
  gridX: number;
  gridY: number;
  tokens: any[];
  fog: string[];
  combatants: any[];
}

/** Le nouveau format multi-maps stocké dans campaign.map_state */
export interface MultiMapState {
  active_map_id: string | null;
  maps: MapSlot[];
}

/**
 * Détecte si un map_state est au nouveau format multi-maps.
 */
export function isMultiMapState(raw: any): raw is MultiMapState {
  return raw && Array.isArray(raw.maps);
}

/**
 * Migre l'ancien format plat (imageUrl, tokens, fog, gridX, gridY)
 * vers le nouveau format multi-maps. Si c'est déjà le nouveau format,
 * retourne tel quel.
 *
 * @param raw - L'objet map_state brut depuis Supabase.
 * @returns Le map_state au format MultiMapState.
 */
export function migrateMapState(raw: any): MultiMapState {
  // Déjà au nouveau format
  if (isMultiMapState(raw)) return raw;

  // Pas de map_state du tout
  if (!raw) {
    return { active_map_id: null, maps: [] };
  }

  // Ancien format plat : on le convertit en un seul slot
  const mapId = `map-${Date.now()}`;
  const slot: MapSlot = {
    id: mapId,
    name: "Carte principale",
    imageUrl: raw.imageUrl || "",
    gridX: raw.gridX || 20,
    gridY: raw.gridY || 20,
    tokens: raw.tokens || [],
    fog: raw.fog || [],
    combatants: [],
  };

  // Si pas d'image, c'est une carte vide
  if (!slot.imageUrl) {
    return { active_map_id: null, maps: [] };
  }

  return {
    active_map_id: mapId,
    maps: [slot],
  };
}

/**
 * Retourne la carte active (celle visible par les joueurs).
 */
export function getActiveMap(mapState: any): MapSlot | null {
  const state = isMultiMapState(mapState) ? mapState : migrateMapState(mapState);
  if (!state.active_map_id || state.maps.length === 0) return null;
  return state.maps.find(m => m.id === state.active_map_id) || null;
}

/**
 * Retourne une carte par son ID.
 */
export function getMapById(mapState: MultiMapState, mapId: string): MapSlot | null {
  return mapState.maps.find(m => m.id === mapId) || null;
}

/**
 * Crée un nouveau slot de carte à partir des données du MapExplorer.
 */
export function createMapSlot(name: string, imageUrl: string, gridX: number, gridY: number): MapSlot {
  return {
    id: `map-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name,
    imageUrl,
    gridX,
    gridY,
    tokens: [],
    fog: [],
    combatants: [],
  };
}

/**
 * Met à jour un slot spécifique dans le state multi-maps.
 */
export function updateMapSlot(state: MultiMapState, mapId: string, updates: Partial<MapSlot>): MultiMapState {
  return {
    ...state,
    maps: state.maps.map(m => m.id === mapId ? { ...m, ...updates } : m),
  };
}
