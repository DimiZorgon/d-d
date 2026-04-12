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
  /** Dégâts continus subis à chaque tour (ex: "1d4", "2d6", ou fixe "5"). */
  ongoingDamage?: string;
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
// BASE DE DONNÉES DES CONDITIONS (CONDITIONS_DB)
// =============================================================================

export const CONDITIONS_DB: Record<string, any> = {
  // ─────────────────────────────────────────────────────────────────────────
  // ÉTATS PRÉJUDICIABLES STANDARDS (Règles officielles 5e)
  // ─────────────────────────────────────────────────────────────────────────
  "blinded": {
    id: "blinded", name: "Aveuglé", icon: "👁️‍🗨️", duration: null,
    description: "La créature ne voit rien et rate automatiquement tout jet de caractéristique basé sur la vue. Ses attaques ont un désavantage, et les attaques contre elle ont un avantage.",
    effects: { disadvantage: ["attack"], attackersHaveAdvantage: true }
  },
  "charmed": {
    id: "charmed", name: "Charmé", icon: "💖", duration: null,
    description: "La créature ne peut pas attaquer le charmeur ni le cibler avec des capacités nuisibles. Le charmeur a l'avantage à tous ses jets d'interaction sociale avec la créature.",
    effects: {} // Principalement Roleplay et ciblage
  },
  "deafened": {
    id: "deafened", name: "Assourdi", icon: "🙉", duration: null,
    description: "La créature n'entend rien et rate automatiquement tout jet de caractéristique basé sur l'ouïe.",
    effects: {}
  },
  "frightened": {
    id: "frightened", name: "Effrayé", icon: "👻", duration: null,
    description: "Désavantage aux jets de caractéristique et d'attaque tant que la source de la peur est dans son champ de vision. Impossible de se rapprocher volontairement de la source.",
    effects: { disadvantage: ["attack", "roll"] }
  },
  "grappled": {
    id: "grappled", name: "Agrippé", icon: "🤼", duration: null,
    description: "La vitesse de la créature passe à 0. L'état prend fin si l'agrippeur est neutralisé ou si un effet éloigne la créature agrippée.",
    effects: { speedMultiplier: 0 }
  },
  "incapacitated": {
    id: "incapacitated", name: "Incapable d'agir", icon: "😵", duration: null,
    description: "La créature ne peut faire ni action ni réaction.",
    effects: { preventsAction: true, preventsReaction: true }
  },
  "invisible": {
    id: "invisible", name: "Invisible", icon: "🌫️", duration: null,
    description: "Impossible à voir sans magie ou sens particulier. Les jets d'attaque de la créature ont l'avantage, et les attaques contre elle ont un désavantage.",
    effects: { advantage: ["attack"] }
  },
  "concentration": {
    id: "concentration", name: "Concentration", icon: "🧠", duration: null,
    description: "La créature se concentre sur un sort. Si elle subit des dégâts, elle doit réussir un jet de sauvegarde de Constitution (DD 10 ou la moitié des dégâts subis) ou perdre le sort.",
    effects: {}
  },
  "paralyzed": {
    id: "paralyzed", name: "Paralysé", icon: "⚡", duration: null,
    description: "La créature est incapable d'agir, ne peut ni bouger ni parler. Échec automatique aux sauvegardes de FOR et DEX. Les attaques contre elle ont l'avantage. Toute attaque qui touche est un critique si l'attaquant est à 1,50m ou moins.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, critVulnerability: true }
  },
  "petrified": {
    id: "petrified", name: "Pétrifié", icon: "🗿", duration: null,
    description: "Transformé en pierre. Incapable d'agir, ne peut ni bouger ni parler. Résistance à tous les dégâts. Échec automatique aux sauvegardes de FOR et DEX.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, resistance: ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"] }
  },
  "poisoned": {
    id: "poisoned", name: "Empoisonné", icon: "🤢", duration: null,
    description: "Désavantage aux jets d'attaque et de caractéristique.",
    effects: { disadvantage: ["attack", "roll"] }
  },
  "prone": {
    id: "prone", name: "À terre", icon: "🛌", duration: null,
    description: "La seule option de mouvement est de ramper. Désavantage aux jets d'attaque. Les attaques contre la créature ont un avantage si l'attaquant est à 1,50m ou moins, sinon un désavantage.",
    effects: { disadvantage: ["attack"], attackersHaveAdvantage: true } // Le MD gère le désavantage à distance
  },
  "restrained": {
    id: "restrained", name: "Entravé", icon: "⛓️", duration: null,
    description: "Vitesse à 0. Les attaques de la créature ont un désavantage, et les attaques contre elle ont un avantage. Désavantage aux sauvegardes de DEX.",
    effects: { speedMultiplier: 0, disadvantage: ["attack", "save.dex"], attackersHaveAdvantage: true }
  },
  "stunned": {
    id: "stunned", name: "Étourdi", icon: "💫", duration: null,
    description: "Incapable d'agir, ne peut pas bouger, parle de façon hésitante. Échec automatique aux sauvegardes de FOR et DEX. Les attaques contre la créature ont l'avantage.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true }
  },
  "unconscious": {
    id: "unconscious", name: "Inconscient", icon: "💤", duration: null,
    description: "Incapable d'agir, lâche ce qu'elle tient et tombe à terre. Échec auto aux sauvegardes de FOR et DEX. Les attaques contre elle ont l'avantage, et tout coup à 1,50m ou moins est un critique.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, critVulnerability: true }
  },
  "exhaustion": {
    id: "exhaustion", name: "Épuisement", icon: "😓", duration: null,
    description: "Niveau 1: Désavantage carac. Niv 2: Vitesse /2. Niv 3: Désavantage attaques/sauvegardes. Niv 4: PV max /2. Niv 5: Vitesse 0. Niv 6: Mort.",
    effects: {} // Les effets sont gérés dynamiquement dans getConditionFlags par le moteur selon le `level` de la condition
  },

  // ─────────────────────────────────────────────────────────────────────────
  // ÉTATS DE SORTS & BUFFS/DEBUFFS PERSONNALISÉS
  // ─────────────────────────────────────────────────────────────────────────
  "blessed": {
    id: "blessed", name: "Béni", icon: "✨", duration: 10,
    description: "La créature peut ajouter 1d4 à ses jets d'attaque et de sauvegarde.",
    effects: {} 
  },
  "baned": {
    id: "baned", name: "Maudit (Fléau)", icon: "🌘", duration: 10,
    description: "La créature doit soustraire 1d4 à ses jets d'attaque et de sauvegarde.",
    effects: {}
  },
  "hasted": {
    id: "hasted", name: "Hâte", icon: "⚡", duration: 10,
    description: "La vitesse est doublée. +2 à la CA. Avantage aux sauvegardes de DEX. Gagne une action supplémentaire (limitée).",
    effects: { speedMultiplier: 2, advantage: ["save.dex"] }
  },
  "slowed": {
    id: "slowed", name: "Lent", icon: "🐌", duration: 10,
    description: "Vitesse divisée par deux. -2 à la CA et aux sauvegardes de DEX. Pas de réaction, une seule attaque par tour.",
    effects: { speedMultiplier: 0.5, preventsReaction: true, disadvantage: ["save.dex"] }
  },
  "faerie_fire": {
    id: "faerie_fire", name: "Lueur Féérique", icon: "🌟", duration: 10,
    description: "Les attaques contre cette créature ont l'avantage. La créature ne peut pas bénéficier de l'invisibilité.",
    effects: { attackersHaveAdvantage: true }
  },
  "guiding_bolt": {
    id: "guiding_bolt", name: "Marque Lumineuse", icon: "☄️", duration: 1,
    description: "La prochaine attaque contre cette créature avant la fin du prochain tour de l'attaquant a l'avantage.",
    effects: { attackersHaveAdvantage: true }
  },
  "mocked": {
    id: "mocked", name: "Moqué", icon: "🤡", duration: 1,
    description: "Désavantage au prochain jet d'attaque avant la fin de son prochain tour.",
    effects: { disadvantage: ["attack"] }
  },
  "true_strike": {
    id: "true_strike", name: "Coup au But", icon: "🎯", duration: 1,
    description: "Avantage sur le prochain jet d'attaque contre une cible spécifique.",
    effects: { advantage: ["attack"] }
  },
  "speed_reduced": {
    id: "speed_reduced", name: "Vitesse Réduite", icon: "❄️", duration: 1,
    description: "La vitesse de la créature est réduite de 3 mètres (10 ft) jusqu'au début de votre prochain tour.",
    effects: {}
  },
  "enfeebled": {
    id: "enfeebled", name: "Affaibli", icon: "🥀", duration: 10,
    description: "Les attaques avec des armes utilisant la Force infligent la moitié des dégâts.",
    effects: {}
  },
  "confused": {
    id: "confused", name: "Confus", icon: "🌀", duration: 10,
    description: "Le comportement de la créature est aléatoire (jet de d10 au début de son tour).",
    effects: {}
  },
  "flying": {
    id: "flying", name: "Volant", icon: "🕊️", duration: 100,
    description: "La créature gagne une vitesse de vol.",
    effects: {}
  },
  "levitating": {
    id: "levitating", name: "En Lévitation", icon: "🎈", duration: 100,
    description: "La créature est suspendue dans les airs.",
    effects: {}
  },
  "protected_evil_good": {
    id: "protected_evil_good", name: "Protégé (Mal/Bien)", icon: "🛡️", duration: 100,
    description: "Désavantage aux attaques des aberrations, célestes, élémentaires, fées, fiélons et morts-vivants. Ne peut être charmé, effrayé ou possédé par eux.",
    effects: {}
  },

  // ─────────────────────────────────────────────────────────────────────────
  // ÉTATS DE RESSOURCES & CLASSES (Rage, Esquive, etc.)
  // ─────────────────────────────────────────────────────────────────────────
  "raging": {
    id: "raging", name: "En Rage", icon: "💢", duration: 10,
    description: "Avantage aux jets de Force et sauvegardes de Force. Résistance aux dégâts contondants, perçants et tranchants.",
    effects: {
      advantage: ["roll.str", "save.str"],
      resistance: ["bludgeoning", "piercing", "slashing"]
    }
  },
  "reckless": {
    id: "reckless", name: "Téméraire", icon: "🩸", duration: 1,
    description: "Avantage sur ses attaques de mêlée (Force), mais les ennemis ont l'avantage pour l'attaquer jusqu'au début de son prochain tour.",
    effects: { advantage: ["attack.melee.str"], attackersHaveAdvantage: true }
  },
  "dodging": {
    id: "dodging", name: "En Esquive", icon: "💨", duration: 1,
    description: "Les attaques contre la créature ont un désavantage, et elle a l'avantage à ses sauvegardes de Dextérité.",
    effects: { advantage: ["save.dex"] } // Le désavantage de l'attaquant est à calculer lors de l'attaque
  },
  "dashing": {
    id: "dashing", name: "Fonçant", icon: "🏃", duration: 1,
    description: "La créature a utilisé l'action Foncer pour doubler son mouvement.",
    effects: {}
  },
  "disengaged": {
    id: "disengaged", name: "Désengagé", icon: "🦘", duration: 1,
    description: "Le mouvement de la créature ne provoque pas d'attaques d'opportunité ce tour-ci.",
    effects: {}
  },
  "hidden": {
    id: "hidden", name: "Caché", icon: "🥷", duration: null,
    description: "La créature est non détectée. Elle a l'avantage sur ses attaques (ce qui révèle sa position).",
    effects: { advantage: ["attack"] }
  },
  "wild_shaped": {
    id: "wild_shaped", name: "Forme Sauvage", icon: "🐻", duration: null,
    description: "Le druide a pris la forme d'une bête.",
    effects: {}
  },
  "turned": {
    id: "turned", name: "Renvoyé", icon: "✝️", duration: 10,
    description: "Doit fuir le clerc au plus vite. Ne peut pas s'approcher à moins de 9m. Ne peut prendre que l'action Foncer ou Esquiver.",
    effects: { disadvantage: ["attack", "roll"] }
  },
  "bladesinging": {
    id: "bladesinging", name: "Chantelame", icon: "⚔️", duration: 10,
    description: "Bonus à la CA (Mod. INT). Vitesse +3m. Avantage aux jets d'Acrobatie. Bonus de concentration.",
    effects: { advantage: ["roll.dex.acrobatics"] }
  },
  "hexed": {
    id: "hexed", name: "Malédiction Hexblade", icon: "🗡️", duration: 10,
    description: "Bonus de dégâts égal au bonus de maîtrise contre cette cible. Critique sur 19-20.",
    effects: {}
  },
  "hunters_mark": {
    id: "hunters_mark", name: "Marque du Chasseur", icon: "👁️", duration: 600,
    description: "L'attaquant inflige 1d6 dégâts supplémentaires à cette cible. Avantage pour la pister (Survie/Perception).",
    effects: {}
  },

  // ─────────────────────────────────────────────────────────────────────────
  // CONDITIONS DE DÉGÂTS CONTINUS (TEST)
  // ─────────────────────────────────────────────────────────────────────────
  "burning": {
    id: "burning", name: "En Feu", icon: "🔥", duration: null,
    description: "La créature est en feu. Elle subit 1d4 dégâts de feu au début de chacun de ses tours.",
    effects: { ongoingDamage: "1d4" }
  },
  "bleeding": {
    id: "bleeding", name: "Saignement", icon: "🩸", duration: null,
    description: "La créature saigne abondamment et perd 1d6 PV par tour.",
    effects: { ongoingDamage: "1d6" }
  }
};

// =============================================================================
// DICTIONNAIRE RESSOURCE → CONDITION
// =============================================================================

export const RESOURCE_TO_CONDITION: Record<string, string> = {
  // --- Actions basiques ---
  "dodge": "dodging",               // Esquive (Désavantage pour les attaquants, Avantage jets de Dex)
  "dash": "dashing",                // Foncer (Double mouvement)
  "disengage": "disengaged",        // Se désengager (Ignore les attaques d'opportunité)
  "hide": "hidden",                 // Se cacher (Avantage attaques furtives, ciblage difficile)

  // --- Barbare ---
  "rage": "raging",                 // Rage (Avantage Force, Résistance Dégâts contondants/perçants/tranchants)
  "reckless-attack": "reckless",    // Attaque téméraire (Avantage sur ses attaques, mais ennemis ont l'avantage sur lui)

  // --- Moine ---
  "patient-defense": "dodging",     // Défense patiente (Applique l'état Esquive)
  "step-of-the-wind": "dashing",    // Pas du vent (Applique l'état Se désengager ou Foncer)

  // --- Druide ---
  "wild-shape": "wild_shaped",      // Forme sauvage

  // --- Clerc / Paladin ---
  "turn-undead": "turned",          // Renvoi des morts-vivants (Similaire à Frightened/Terreur)
  "channel-divinity-turn-undead": "turned",

  // --- Autres Classes (Exemples utiles) ---
  "bladesong": "bladesinging",      // Chantelame (Magicien : +CA, +Vitesse, Avantage Acrobatique)
  "hexblades-curse": "hexed",       // Malédiction de l'Hexblade (Sorcier)
  "hunters-mark": "hunters_mark"    // Marque du chasseur (Rôdeur - Souvent traqué comme une ressource par les joueurs)
};

export const SPELL_TO_CONDITION: Record<string, string> = {
  // --- Buffs / Améliorations ---
  "bless": "blessed",               // Bénédiction (+1d4 jets d'attaque/sauvegarde)
  "haste": "hasted",                // Rapidité (Vitesse x2, +2 CA, action supp.)
  "invisibility": "invisible",      // Invisibilité
  "greater-invisibility": "invisible", // Invisibilité suprême
  "true-strike": "true_strike",     // Coup au but (Avantage sur la prochaine attaque)
  "fly": "flying",                  // Vol (Vitesse de vol)
  "protection-from-evil-and-good": "protected_evil_good", // Protection contre le mal et le bien

  // --- Debuffs / Malus ---
  "bane": "baned",                  // Fléau (-1d4 jets d'attaque/sauvegarde)
  "slow": "slowed",                 // Lenteur (Vitesse /2, -2 CA, etc.)
  "vicious-mockery": "mocked",      // Moquerie cruelle (Désavantage sur la prochaine attaque)
  "ray-of-frost": "speed_reduced",  // Rayon de givre (-10 ft de vitesse)
  "ray-of-enfeeblement": "enfeebled", // Rayon d'affaiblissement (Dégâts de force /2)
  "faerie-fire": "faerie_fire",     // Lueur féérique (Avantage pour les attaquants)
  "guiding-bolt": "guiding_bolt",   // Trait traçant (Avantage pour la prochaine attaque)

  // --- Conditions Standards (Paralysé, Aveuglé, etc.) ---
  "hold-person": "paralyzed",       // Immobiliser un humanoïde
  "hold-monster": "paralyzed",      // Immobiliser un monstre
  "blindness-deafness": "blinded",  // Cécité/Surdité (Souvent Cécité par défaut)
  "color-spray": "blinded",         // Couleurs dansantes
  "sunburst": "blinded",            // Explosion solaire
  "fear": "frightened",             // Terreur
  "eyebite": "frightened",          // Morsure occulte (Peut aussi être endormi ou empoisonné)
  "hypnotic-pattern": "charmed",    // Motif hypnotique (Charmé + Incapacité)
  "charm-person": "charmed",        // Charmer un humanoïde
  "dominate-person": "charmed",     // Dominer un humanoïde
  "dominate-beast": "charmed",      // Dominer une bête
  "dominate-monster": "charmed",    // Dominer un monstre
  "web": "restrained",              // Toile d'araignée
  "entangle": "restrained",         // Enchevêtrement
  "sleep": "unconscious",           // Sommeil
  "grease": "prone",                // Graisse (À terre)
  "hideous-laughter": "prone",      // Fou rire de Tasha (À terre + Incapacité)
  "flesh-to-stone": "petrified",    // Chair en pierre
  "levitate": "levitating",         // Lévitation
  "contagion": "poisoned",          // Contagion (Souvent modélisé comme empoisonné dans les VTT)
  "confusion": "confused"           // Confusion
};

// =============================================================================
// FONCTIONS MOTEUR
// =============================================================================

/**
 * Avance les conditions dans le temps et sépare actives / expirées.
 * À appeler à chaque avancement de round.
 */
export function tickConditions(conditions: ActiveCondition[], currentRound: number) {
  const active: ActiveCondition[] = [];
  const expired: ActiveCondition[] = [];
  
  for (const cond of conditions) {
    const remaining = getRemainingRounds(cond, currentRound);
    if (remaining !== null && remaining <= 0) {
      expired.push(cond);
    } else {
      active.push(cond);
    }
  }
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

    if (adv.some((kw: string) => matches(kw, actionType))) hasAdvantage = true;
    if (disadv.some((kw: string) => matches(kw, actionType))) hasDisadvantage = true;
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

/**
 * Calcule et lance les dégâts continus pour une condition donnée.
 * Retourne null si la condition ne fait pas de dégâts continus.
 */
export function rollConditionOngoingDamage(cond: ActiveCondition): { damage: number, log: string } | null {
  const def = CONDITIONS_DB[cond.id];
  if (!def || !def.effects?.ongoingDamage) return null;

  const dmgString = def.effects.ongoingDamage;
  const diceMatch = dmgString.match(/(\d+)d(\d+)/i);
  let damage = 0;

  if (diceMatch) {
    // Si c'est un format dé (ex: 1d4)
    const count = parseInt(diceMatch[1], 10);
    const face = parseInt(diceMatch[2], 10);
    for (let i = 0; i < count; i++) {
      damage += Math.floor(Math.random() * face) + 1;
    }
  } else {
    // Si c'est un format de dégâts fixes (ex: "5")
    damage = parseInt(dmgString, 10) || 0;
  }

  if (damage <= 0) return null;

  return {
    damage,
    log: `[${def.name}] ${dmgString} ➔ ${damage} dégâts`
  };
}

/**
 * Calcule les dégâts finaux en prenant en compte les immunités, résistances et vulnérabilités.
 */
export function applyResistances(damage: number, damageType: string | undefined, target: any): number {
  if (!damageType || !target || damage <= 0) return damage;
  const type = damageType.toLowerCase();

  // Helper pour lire les champs de la BDD (qui peuvent être des strings JSON, CSV, ou des tableaux)
  const parseTraits = (field: any): string[] => {
    if (!field) return [];
    if (Array.isArray(field)) return field.map((s: any) => (s?.index || s?.name || s).toLowerCase());
    if (typeof field === 'string') {
      try {
        const parsed = JSON.parse(field);
        if (Array.isArray(parsed)) return parsed.map((s: any) => (s?.index || s?.name || s).toLowerCase());
      } catch (e) {
        return field.toLowerCase().split(',').map((s: string) => s.trim());
      }
    }
    return [];
  };

  const immunities = parseTraits(target.damage_immunities || target.details?.immunities);
  const resistances = parseTraits(target.damage_resistances || target.details?.resistances);
  const vulnerabilities = parseTraits(target.damage_vulnerabilities || target.details?.vulnerabilities);

  // 1. Immunité = 0 dégâts
  if (immunities.some(i => i.includes(type))) return 0;
  
  let finalDamage = damage;
  
  // 2. Résistance = Dégâts divisés par 2 (arrondi à l'inférieur)
  if (resistances.some(r => r.includes(type))) finalDamage = Math.floor(finalDamage / 2);
  
  // 3. Vulnérabilité = Dégâts multipliés par 2
  if (vulnerabilities.some(v => v.includes(type))) finalDamage = finalDamage * 2;

  return finalDamage;
}