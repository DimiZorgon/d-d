// lib/conditionEngine.ts

// =============================================================================
// TYPES
// =============================================================================

export interface ConditionEffect {
  /** Types d'actions sur lesquels cette condition accorde l'avantage.
   *  Hiérarchique : "roll" englobe "roll.str", "roll.str.perception", etc.
   *  Exemples : "attack", "attack.melee.str", "save.dex", "roll", "roll.str" */
  advantage?: string[];
  /** Types d'actions sur lesquels cette condition impose le désavantage. */
  disadvantage?: string[];
  /** Sauvegardes ratées automatiquement (ex: paralysé → str, dex). */
  autoFailSave?: ('str' | 'dex' | 'con' | 'int' | 'wis' | 'cha')[];
  /** Bonus de dégâts plat pour un type d'attaque donné. */
  damageBonus?: { type: string; value: number };
  /** La créature ne peut pas faire d'action ni d'action bonus. */
  preventsAction?: boolean;
  /** La vitesse de la créature est réduite à 0. */
  preventsMovement?: boolean;
  /** La créature ne peut pas prendre de réaction. */
  preventsReaction?: boolean;
  /** Multiplicateur de vitesse (0 = réduite à 0, 0.5 = divisée par 2). */
  speedMultiplier?: number;
  /** Types de dégâts auxquels la créature est résistante. */
  resistance?: string[];
  /** Types de dégâts / conditions dont la créature est immunisée. */
  immunity?: string[];
  /** Toute attaque au contact (≤1,50m) contre cette créature est un coup critique. */
  critVulnerability?: boolean;
  /** Tous les attaquants ont l'avantage contre cette créature. */
  attackersHaveAdvantage?: boolean;
}

export interface ConditionDefinition {
  id: string;
  name: string;
  icon: string;
  /** Durée en rounds. null = permanente jusqu'à suppression manuelle. */
  duration: number | null;
  description: string;
  effects: ConditionEffect;
  /** Pour l'Épuisement : les effets varient selon le niveau (1-6). */
  hasLevels?: boolean;
}

export interface ActiveCondition {
  id: string;
  name: string;
  startRound: number;
  durationRounds: number | null;
  /** Uniquement pour l'Épuisement : niveau actuel (1-6). */
  level?: number;
  /** Entité ou sort qui a appliqué la condition. */
  source?: string;
}

export interface TickResult {
  active: ActiveCondition[];
  expired: ActiveCondition[];
}

/** Drapeaux consolidés utiles pour appliquer les règles du jeu et l'affichage UI. */
export interface ConditionFlags {
  canAct: boolean;
  canMove: boolean;
  canReact: boolean;
  autoFailStr: boolean;
  autoFailDex: boolean;
  /** Multiplicateur de vitesse résultant (0 à 1). */
  speedMultiplier: number;
  resistances: string[];
  immunities: string[];
  /** Les attaques au contact deviennent des critiques. */
  critVulnerability: boolean;
  /** Tous les attaquants ont l'avantage. */
  attackersHaveAdvantage: boolean;
}

// =============================================================================
// BASE DE DONNÉES DES CONDITIONS (D&D 5e PHB Annexe A)
// =============================================================================

export const CONDITIONS_DB: Record<string, ConditionDefinition> = {

  // ---------- RESSOURCES DE CLASSES ----------

  "rage": {
    id: "rage",
    name: "Rage",
    icon: "🔥",
    duration: 10,
    description: "Avantage aux tests et sauvegardes de Force. Bonus de +2 aux dégâts de mêlée (Force). Résistance aux dégâts contondants, perforants et tranchants.",
    effects: {
      advantage: ["roll.str", "attack.melee.str", "save.str"],
      damageBonus: { type: "melee.str", value: 2 },
      resistance: ["bludgeoning", "piercing", "slashing"]
    }
  },

  "dodge": {
    id: "dodge",
    name: "Esquive",
    icon: "🛡️",
    duration: 1,
    description: "Jusqu'au début de votre prochain tour, tout jet d'attaque contre vous a un désavantage si vous pouvez voir l'attaquant, et vous avez un avantage aux jets de sauvegarde de Dextérité.",
    effects: {
      advantage: ["save.dex"]
      // Nota : le désavantage imposé aux attaquants ne se modélise pas ici
      // (ce flag concerne la créature qui subit les attaques, géré par attackersHaveAdvantage sur l'attaquant)
    }
  },

  "disengage": {
    id: "disengage",
    name: "Désengagement",
    icon: "🏃",
    duration: 1,
    description: "Jusqu'à la fin de votre tour, vos déplacements ne provoquent pas d'attaques d'opportunité.",
    effects: {}
  },

  "help": {
    id: "help",
    name: "Aide",
    icon: "🤜",
    duration: 1,
    description: "La prochaine attaque ou compétence d'un allié désigné contre une cible dans votre portée bénéficie de l'avantage.",
    effects: {}
  },

  // ---------- CONDITIONS OFFICIELLES (PHB Annexe A) ----------

  "blinded": {
    id: "blinded",
    name: "Aveuglé",
    icon: "👁️‍🗨️",
    duration: null,
    description: "La créature ne voit rien. Rate automatiquement tout jet nécessitant la vue. Les jets d'attaque contre elle ont l'avantage ; ses jets d'attaque ont le désavantage.",
    effects: {
      disadvantage: ["attack"],
      attackersHaveAdvantage: true
    }
  },

  "charmed": {
    id: "charmed",
    name: "Charmé",
    icon: "💖",
    duration: null,
    description: "Ne peut pas attaquer le charmeur ni le cibler avec des effets nuisibles. Le charmeur a l'avantage aux jets sociaux avec elle.",
    effects: {}
  },

  "deafened": {
    id: "deafened",
    name: "Assourdi",
    icon: "🔇",
    duration: null,
    description: "N'entend rien. Rate automatiquement tout jet nécessitant l'ouïe.",
    effects: {}
  },

  "frightened": {
    id: "frightened",
    name: "Effrayé",
    icon: "😨",
    duration: null,
    description: "Désavantage aux jets de caractéristique et d'attaque tant que la source de peur est visible. Ne peut pas se rapprocher volontairement d'elle.",
    effects: {
      disadvantage: ["roll", "attack"]
    }
  },

  "grappled": {
    id: "grappled",
    name: "Agrippé",
    icon: "🤝",
    duration: null,
    description: "Vitesse réduite à 0. Prend fin si l'agrippeur est incapable d'agir ou si la créature est éloignée de lui.",
    effects: {
      speedMultiplier: 0
    }
  },

  "incapacitated": {
    id: "incapacitated",
    name: "Incapable d'agir",
    icon: "💤",
    duration: null,
    description: "Ne peut faire ni action, ni réaction.",
    effects: {
      preventsAction: true,
      preventsReaction: true
    }
  },

  "invisible": {
    id: "invisible",
    name: "Invisible",
    icon: "👻",
    duration: null,
    description: "Impossible à voir sans magie ou sens spéciaux. Les jets d'attaque contre elle ont le désavantage ; ses jets d'attaque ont l'avantage.",
    effects: {
      advantage: ["attack"]
    }
  },

  "paralyzed": {
    id: "paralyzed",
    name: "Paralysé",
    icon: "🔒",
    duration: null,
    description: "Incapable d'agir, ne peut ni bouger ni parler. Échec automatique des JS de Force et Dextérité. Les attaquants ont l'avantage. Toute attaque au contact (≤1,50m) est un coup critique.",
    effects: {
      preventsAction: true,
      preventsMovement: true,
      preventsReaction: true,
      autoFailSave: ["str", "dex"],
      attackersHaveAdvantage: true,
      critVulnerability: true
    }
  },

  "petrified": {
    id: "petrified",
    name: "Pétrifié",
    icon: "🪨",
    duration: null,
    description: "Transformée en pierre. Incapable d'agir, bouger ou parler. Échec automatique For/Dex. Avantage des attaquants. Critique au contact. Résistance à tous les dégâts.",
    effects: {
      preventsAction: true,
      preventsMovement: true,
      preventsReaction: true,
      autoFailSave: ["str", "dex"],
      attackersHaveAdvantage: true,
      critVulnerability: true,
      resistance: ["all"]
    }
  },

  "poisoned": {
    id: "poisoned",
    name: "Empoisonné",
    icon: "☠️",
    duration: null,
    description: "Désavantage aux jets d'attaque et aux jets de caractéristique.",
    effects: {
      disadvantage: ["roll", "attack"]
    }
  },

  "prone": {
    id: "prone",
    name: "À terre",
    icon: "⬇️",
    duration: null,
    description: "Seul mouvement : ramper. Désavantage à ses jets d'attaque. Attaques à ≤1,50m : avantage pour l'attaquant. Attaques à distance : désavantage pour l'attaquant.",
    effects: {
      disadvantage: ["attack"]
    }
  },

  "restrained": {
    id: "restrained",
    name: "Entravé",
    icon: "⛓️",
    duration: null,
    description: "Vitesse 0. Les attaquants ont l'avantage contre elle. Désavantage à ses jets d'attaque et sauvegardes de Dextérité.",
    effects: {
      disadvantage: ["attack", "save.dex"],
      attackersHaveAdvantage: true,
      speedMultiplier: 0
    }
  },

  "stunned": {
    id: "stunned",
    name: "Étourdi",
    icon: "⭐",
    duration: null,
    description: "Incapable d'agir, ne peut plus bouger, parle de façon hésitante. Échec automatique JS Force et Dextérité. Les attaquants ont l'avantage.",
    effects: {
      preventsAction: true,
      preventsMovement: true,
      preventsReaction: true,
      autoFailSave: ["str", "dex"],
      attackersHaveAdvantage: true
    }
  },

  "unconscious": {
    id: "unconscious",
    name: "Inconscient",
    icon: "💀",
    duration: null,
    description: "Incapable d'agir, bouger ou parler. Lâche ses objets, tombe à terre. Échec automatique For/Dex. Avantage des attaquants. Critique au contact.",
    effects: {
      preventsAction: true,
      preventsMovement: true,
      preventsReaction: true,
      autoFailSave: ["str", "dex"],
      attackersHaveAdvantage: true,
      critVulnerability: true
    }
  },

  "exhaustion": {
    id: "exhaustion",
    name: "Épuisement",
    icon: "😓",
    duration: null,
    hasLevels: true,
    description: "Niv.1: Désavantage aux tests. Niv.2: Vitesse ÷2. Niv.3: Désavantage aux attaques et sauvegardes. Niv.4: PV max ÷2. Niv.5: Vitesse 0. Niv.6: Mort.",
    effects: {
      // Les effets sont calculés dynamiquement dans checkAdvantage/getConditionFlags selon le level
      disadvantage: ["roll"] // Niveau 1 par défaut
    }
  },

  "concentration": {
    id: "concentration",
    name: "Concentration",
    icon: "🧘",
    duration: null,
    description: "Maintient un sort de concentration actif. Prend fin si vous incantez un autre sort de concentration, êtes incapacité, ou ratez un JS Constitution (DD 10 ou ½ dégâts reçus).",
    effects: {}
  },

  "hasted": {
    id: "hasted",
    name: "Accéléré",
    icon: "⚡",
    duration: 10,
    description: "Vitesse doublée, +2 CA, avantage aux JS de Dextérité. Peut prendre une action supplémentaire (attaque, sprint, désengagement, esquive ou utilisation d'objet) par tour.",
    effects: {
      advantage: ["save.dex"]
    }
  },

  "blessed_condition": {
    id: "blessed_condition",
    name: "Béni",
    icon: "✨",
    duration: 10,
    description: "+1d4 aux jets d'attaque et jets de sauvegarde.",
    effects: {}
  },

  "hexed": {
    id: "hexed",
    name: "Malédiction",
    icon: "🎃",
    duration: null,
    description: "Désavantage aux jets de caractéristique liés à la caractéristique choisie.",
    effects: {}
  },

  "baned": {
    id: "baned",
    name: "Démoralisé",
    icon: "💔",
    duration: 10,
    description: "-1d4 aux jets d'attaque et jets de sauvegarde.",
    effects: {}
  }
};

// =============================================================================
// DICTIONNAIRE RESSOURCE → CONDITION
// =============================================================================

export const RESOURCE_TO_CONDITION: Record<string, string> = {
  "rage": "rage",
  "dodge": "dodge"
};

// =============================================================================
// FONCTIONS MOTEUR
// =============================================================================

/**
 * Avance les conditions dans le temps et sépare actives / expirées.
 * À appeler à chaque avancement de round.
 */
export function tickConditions(conditions: ActiveCondition[], currentRound: number): TickResult {
  const active: ActiveCondition[] = [];
  const expired: ActiveCondition[] = [];

  conditions.forEach(c => {
    if (c.durationRounds === null || (currentRound - c.startRound) < c.durationRounds) {
      active.push(c);
    } else {
      expired.push(c);
    }
  });

  return { active, expired };
}

/**
 * Compatibilité ascendante : retourne uniquement les conditions encore actives.
 */
export function filterActiveConditions(conditions: ActiveCondition[], currentRound: number): ActiveCondition[] {
  return tickConditions(conditions, currentRound).active;
}

/**
 * Vérifie si un type d'action bénéficie d'avantage ou de désavantage d'après
 * les conditions actives.
 *
 * Matching hiérarchique : le mot-clé "roll" de la DB englobe toute action
 * commençant par "roll" (ex: "roll.str", "roll.wis.perception").
 * Inversement, un actionType précis "save.dex" est englobé par "save".
 */
export function checkAdvantage(
  conditions: ActiveCondition[],
  actionType: string
): 'normal' | 'avantage' | 'desavantage' {
  let hasAdvantage = false;
  let hasDisadvantage = false;

  const matches = (keyword: string, action: string) =>
    action === keyword || action.startsWith(keyword + '.');

  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (!def) return;

    // Épuisement : niveaux progressifs
    if (cond.id === 'exhaustion') {
      const lvl = cond.level || 1;
      // Niv. 1 : désavantage aux tests de caractéristique
      if (lvl >= 1 && (matches('roll', actionType) && !actionType.startsWith('attack') && !actionType.startsWith('save'))) {
        hasDisadvantage = true;
      }
      // Niv. 3 : désavantage aux attaques et sauvegardes aussi
      if (lvl >= 3 && (matches('attack', actionType) || matches('save', actionType))) {
        hasDisadvantage = true;
      }
      return;
    }

    const adv = def.effects?.advantage ?? [];
    const disadv = def.effects?.disadvantage ?? [];

    if (adv.some(kw => matches(kw, actionType))) hasAdvantage = true;
    if (disadv.some(kw => matches(kw, actionType))) hasDisadvantage = true;
  });

  // Règle D&D 5e : avantage + désavantage = normal (peu importe le nombre de sources)
  if (hasAdvantage && hasDisadvantage) return 'normal';
  if (hasAdvantage) return 'avantage';
  if (hasDisadvantage) return 'desavantage';
  return 'normal';
}

/**
 * Combine un état de jet manuel (bouton avantage/désavantage de l'UI) et l'état
 * calculé par le moteur de conditions.
 * Suit la règle D&D 5e : toute source d'avantage + toute source de désavantage = normal.
 */
export function combineRollConditions(
  manual: 'normal' | 'avantage' | 'desavantage',
  engine: 'normal' | 'avantage' | 'desavantage'
): 'normal' | 'avantage' | 'desavantage' {
  const hasAdv = manual === 'avantage' || engine === 'avantage';
  const hasDisadv = manual === 'desavantage' || engine === 'desavantage';
  if (hasAdv && hasDisadv) return 'normal';
  if (hasAdv) return 'avantage';
  if (hasDisadv) return 'desavantage';
  return 'normal';
}

/**
 * Calcule le bonus de dégâts total fourni par les conditions actives pour un
 * type d'attaque donné.
 */
export function getDamageBonus(conditions: ActiveCondition[], attackType: string): number {
  return conditions.reduce((total, cond) => {
    const def = CONDITIONS_DB[cond.id];
    if (def?.effects?.damageBonus?.type === attackType) {
      return total + def.effects.damageBonus.value;
    }
    return total;
  }, 0);
}

/**
 * Retourne un objet de drapeaux booléens consolidé à partir de toutes les conditions
 * actives. Pratique pour l'enforcement des règles (bloquer actions, etc.) et l'UI.
 */
export function getConditionFlags(conditions: ActiveCondition[]): ConditionFlags {
  const flags: ConditionFlags = {
    canAct: true,
    canMove: true,
    canReact: true,
    autoFailStr: false,
    autoFailDex: false,
    speedMultiplier: 1,
    resistances: [],
    immunities: [],
    critVulnerability: false,
    attackersHaveAdvantage: false,
  };

  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (!def) return;

    const e = def.effects;

    if (e.preventsAction)           flags.canAct = false;
    if (e.preventsMovement)         flags.canMove = false;
    if (e.preventsReaction)         flags.canReact = false;
    if (e.autoFailSave?.includes('str')) flags.autoFailStr = true;
    if (e.autoFailSave?.includes('dex')) flags.autoFailDex = true;
    if (e.critVulnerability)        flags.critVulnerability = true;
    if (e.attackersHaveAdvantage)   flags.attackersHaveAdvantage = true;
    if (e.resistance)               flags.resistances.push(...e.resistance);
    if (e.immunity)                 flags.immunities.push(...e.immunity);
    if (e.speedMultiplier !== undefined) {
      flags.speedMultiplier = Math.min(flags.speedMultiplier, e.speedMultiplier);
    }

    // Épuisement : effets cumulatifs par niveau
    if (cond.id === 'exhaustion') {
      const lvl = cond.level || 1;
      if (lvl >= 2) flags.speedMultiplier = Math.min(flags.speedMultiplier, 0.5);
      if (lvl >= 5) flags.speedMultiplier = 0;
      // Niv. 6 = mort (géré côté HP, pas ici)
    }
  });

  return flags;
}

/**
 * Retourne le nombre de rounds restants pour une condition temporaire,
 * ou null si la condition est permanente.
 */
export function getRemainingRounds(cond: ActiveCondition, currentRound: number): number | null {
  if (cond.durationRounds === null) return null;
  return Math.max(0, cond.durationRounds - (currentRound - cond.startRound));
}
