/**
 * @file conditionEngine.ts
 * Moteur logique de gestion des conditions (états préjudiciables ou bénéfiques) et de leurs effets sur le combat.
 */

export interface ConditionEffect {
  advantage?: string[];
  disadvantage?: string[];
  autoFailSave?: ('str' | 'dex' | 'con' | 'int' | 'wis' | 'cha')[];
  damageBonus?: { type: string; value: number };
  preventsAction?: boolean;
  preventsMovement?: boolean;
  preventsReaction?: boolean;
  speedMultiplier?: number;
  resistance?: string[];
  immunity?: string[];
  critVulnerability?: boolean;
  attackersHaveAdvantage?: boolean;
  attackersHaveDisadvantage?: boolean;
  ongoingDamage?: string;
  acBonus?: number;
  rollBonusDice?: string; // e.g. "1d4"
}

export interface ConditionDefinition {
  id: string;
  name: string;
  icon: string;
  duration: number | null;
  description: string;
  effects: ConditionEffect;
  hasLevels?: boolean;
  autoSave?: { stat: string; dc: number };
}

export interface ActiveCondition {
  id: string;
  name: string;
  startRound: number;
  durationRounds: number | null;
  level?: number;
  source?: string;
  saveDc?: number;
}

export interface TickResult {
  active: ActiveCondition[];
  expired: ActiveCondition[];
}

export interface ConditionFlags {
  canAct: boolean;
  canMove: boolean;
  canReact: boolean;
  autoFailStr: boolean;
  autoFailDex: boolean;
  speedMultiplier: number;
  resistances: string[];
  immunities: string[];
  critVulnerability: boolean;
  attackersHaveAdvantage: boolean;
  attackersHaveDisadvantage: boolean;
  acBonus: number;
  rollBonusDice: string[];
}

export const CONDITIONS_DB: Record<string, ConditionDefinition> = {
  "blinded": {
    id: "blinded", name: "Aveuglé", icon: "👁️‍🗨️", duration: null,
    description: "La créature ne voit rien et rate automatiquement tout jet de caractéristique basé sur la vue. Ses attaques ont un désavantage, et les attaques contre elle ont un avantage.",
    effects: { disadvantage: ["attack"], attackersHaveAdvantage: true },
    autoSave: { stat: 'con', dc: 13 }
  },
  "charmed": {
    id: "charmed", name: "Charmé", icon: "💖", duration: null,
    description: "La créature ne peut pas attaquer le charmeur ni le cibler avec des capacités nuisibles. Le charmeur a l'avantage à tous ses jets d'interaction sociale avec la créature.",
    effects: {},
    autoSave: { stat: 'wis', dc: 13 }
  },
  "deafened": {
    id: "deafened", name: "Assourdi", icon: "🙉", duration: null,
    description: "La créature n'entend rien et rate automatiquement tout jet de caractéristique basé sur l'ouïe.",
    effects: {}
  },
  "frightened": {
    id: "frightened", name: "Effrayé", icon: "👻", duration: null,
    description: "Désavantage aux jets de caractéristique et d'attaque tant que la source de la peur est dans son champ de vision. Impossible de se rapprocher volontairement de la source.",
    effects: { disadvantage: ["attack", "roll"] },
    autoSave: { stat: 'wis', dc: 13 }
  },
  "grappled": {
    id: "grappled", name: "Agrippé", icon: "🤼", duration: null,
    description: "La vitesse de la créature passe à 0. L'état prend fin si l'agrippeur est neutralisé ou si un effet éloigne la créature agrippée.",
    effects: { speedMultiplier: 0 },
    autoSave: { stat: 'str', dc: 13 }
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
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, critVulnerability: true },
    autoSave: { stat: 'con', dc: 13 }
  },
  "petrified": {
    id: "petrified", name: "Pétrifié", icon: "🗿", duration: null,
    description: "Transformé en pierre. Incapable d'agir, ne peut ni bouger ni parler. Résistance à tous les dégâts. Échec automatique aux sauvegardes de FOR et DEX.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, resistance: ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"] }
  },
  "poisoned": {
    id: "poisoned", name: "Empoisonné", icon: "🤢", duration: null,
    description: "Désavantage aux jets d'attaque et de caractéristique.",
    effects: { disadvantage: ["attack", "roll"] },
    autoSave: { stat: 'con', dc: 13 }
  },
  "prone": {
    id: "prone", name: "À terre", icon: "🛌", duration: null,
    description: "La seule option de mouvement est de ramper. Désavantage aux jets d'attaque. Les attaques contre la créature ont un avantage si l'attaquant est à 1,50m ou moins, sinon un désavantage.",
    effects: { disadvantage: ["attack"], attackersHaveAdvantage: true }
  },
  "restrained": {
    id: "restrained", name: "Entravé", icon: "⛓️", duration: null,
    description: "Vitesse à 0. Les attaques de la créature ont un désavantage, et les attaques contre elle ont un avantage. Désavantage aux sauvegardes de DEX.",
    effects: { speedMultiplier: 0, disadvantage: ["attack", "save.dex"], attackersHaveAdvantage: true },
    autoSave: { stat: 'str', dc: 13 }
  },
  "stunned": {
    id: "stunned", name: "Étourdi", icon: "💫", duration: null,
    description: "Incapable d'agir, ne peut pas bouger, parle de façon hésitante. Échec automatique aux sauvegardes de FOR et DEX. Les attaques contre la créature ont l'avantage.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true },
    autoSave: { stat: 'con', dc: 13 }
  },
  "unconscious": {
    id: "unconscious", name: "Inconscient", icon: "💤", duration: null,
    description: "Incapable d'agir, lâche ce qu'elle tient et tombe à terre. Échec auto aux sauvegardes de FOR et DEX. Les attaques contre elle ont l'avantage, et tout coup à 1,50m ou moins est un critique.",
    effects: { preventsAction: true, preventsReaction: true, speedMultiplier: 0, autoFailSave: ["str", "dex"], attackersHaveAdvantage: true, critVulnerability: true }
  },
  "exhaustion": {
    id: "exhaustion", name: "Épuisement", icon: "😓", duration: null,
    description: "Niveau 1: Désavantage carac. Niv 2: Vitesse /2. Niv 3: Désavantage attaques/sauvegardes. Niv 4: PV max /2. Niv 5: Vitesse 0. Niv 6: Mort.",
    effects: {}
  },
  "diseased": {
    id: "diseased", name: "Malade", icon: "🦠", duration: null,
    description: "La créature est infectée par une maladie. Les effets précis dépendent du type de maladie.",
    effects: {}
  },
  "blessed": {
    id: "blessed", name: "Béni", icon: "✨", duration: 10,
    description: "La créature peut ajouter 1d4 à ses jets d'attaque et de sauvegarde.",
    effects: { rollBonusDice: "1d4" }
  },
  "baned": {
    id: "baned", name: "Maudit (Fléau)", icon: "🌘", duration: 10,
    description: "La créature doit soustraire 1d4 à ses jets d'attaque et de sauvegarde.",
    effects: { rollBonusDice: "-1d4" }
  },
  "hasted": {
    id: "hasted", name: "Hâte", icon: "⚡", duration: 10,
    description: "La vitesse est doublée. +2 à la CA. Avantage aux sauvegardes de DEX. Gagne une action supplémentaire (limitée).",
    effects: { speedMultiplier: 2, advantage: ["save.dex"], acBonus: 2 }
  },
  "slowed": {
    id: "slowed", name: "Lent", icon: "🐌", duration: 10,
    description: "Vitesse divisée par deux. -2 à la CA et aux sauvegardes de DEX. Pas de réaction, une seule attaque par tour.",
    effects: { speedMultiplier: 0.5, preventsReaction: true, disadvantage: ["save.dex"], acBonus: -2 }
  },
  "shielded": {
    id: "shielded", name: "Bouclier de la Foi / Shield", icon: "🛡️", duration: 1,
    description: "+5 à la CA jusqu'au début du prochain tour (ou +2 si Bouclier de la Foi).",
    effects: { acBonus: 5 }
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
  "raging": {
    id: "raging", name: "En Rage", icon: "💢", duration: 10,
    description: "Avantage aux jets de Force et sauvegardes de Force. Résistance aux dégâts contondants, perçants et tranchants.",
    effects: { advantage: ["roll.str", "save.str"], resistance: ["bludgeoning", "piercing", "slashing"] }
  },
  "reckless": {
    id: "reckless", name: "Téméraire", icon: "🩸", duration: 1,
    description: "Avantage sur ses attaques de mêlée (Force), mais les ennemis ont l'avantage pour l'attaquer jusqu'au début de son prochain tour.",
    effects: { advantage: ["attack.melee.str"], attackersHaveAdvantage: true }
  },
  "dodging": {
    id: "dodging", name: "En Esquive", icon: "💨", duration: 1,
    description: "Les attaques contre la créature ont un désavantage, et elle a l'avantage à ses sauvegardes de Dextérité.",
    effects: { advantage: ["save.dex"], attackersHaveDisadvantage: true }
  },
  "dashing": {
    id: "dashing", name: "Fonçant", icon: "🏃", duration: 1,
    description: "La créature a utilisé l'action Foncer pour doubler son mouvement.",
    effects: { speedMultiplier: 2 }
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
  "burning": {
    id: "burning", name: "En Feu", icon: "🔥", duration: null,
    description: "La créature est en feu. Elle subit 1d4 dégâts de feu au début de chacun de ses tours.",
    effects: { ongoingDamage: "1d4" }
  },
  "bleeding": {
    id: "bleeding", name: "Saignement", icon: "🩸", duration: null,
    description: "La créature saigne abondamment et perd 1d6 PV par tour.",
    effects: { ongoingDamage: "1d6" }
  },
  "second_wind": {
    id: "second_wind", name: "Second Souffle", icon: "💖", duration: 1,
    description: "Le guerrier a utilisé son second souffle pour récupérer des PV.",
    effects: {}
  },
  "action_surge": {
    id: "action_surge", name: "Sursaut d'Action", icon: "🔥", duration: 1,
    description: "Le guerrier a utilisé son sursaut d'action pour obtenir une action supplémentaire.",
    effects: {}
  },
  "divine_sense": {
    id: "divine_sense", name: "Sens Divin", icon: "👁️", duration: 1,
    description: "Le paladin détecte la présence de célestes, de fées, de fiélons ou de morts-vivants.",
    effects: {}
  }
};

export const RESOURCE_TO_CONDITION: Record<string, string> = {
  "second_wind": "second_wind",
  "action_surge": "action_surge",
  "ki_dodge": "dodging",
  "ki_dash": "dashing",
  "rage": "raging",
  "wild_shape": "wild_shaped",
  "divine_sense": "divine_sense",
  "reckless_attack": "reckless",
  "cunning_action_dash": "dashing",
  "cunning_action_disengage": "disengaged",
  "bless_resource": "blessed",
  "shield_resource": "shielded",
  "dodge": "dodging", "dash": "dashing", "disengage": "disengaged", "hide": "hidden", "reckless-attack": "reckless", "patient-defense": "dodging", "step-of-the-wind": "dashing", "turn-undead": "turned", "channel-divinity-turn-undead": "turned", "bladesong": "bladesinging", "hexblades-curse": "hexed", "hunters-mark": "hunters_mark"
};

export const SPELL_TO_CONDITION: Record<string, string> = {
  "bless": "blessed", "haste": "hasted", "invisibility": "invisible", "greater-invisibility": "invisible", "true-strike": "true_strike", "fly": "flying", "protection-from-evil-and-good": "protected_evil_good", "bane": "baned", "slow": "slowed", "vicious-mockery": "mocked", "ray-of-frost": "speed_reduced", "ray-of-enfeeblement": "enfeebled", "faerie-fire": "faerie_fire", "guiding-bolt": "guiding_bolt", "hold-person": "paralyzed", "hold-monster": "paralyzed", "blindness-deafness": "blinded", "color-spray": "blinded", "sunburst": "blinded", "fear": "frightened", "eyebite": "frightened", "hypnotic-pattern": "charmed", "charm-person": "charmed", "dominate-person": "charmed", "dominate-beast": "charmed", "dominate-monster": "charmed", "web": "restrained", "entangle": "restrained", "sleep": "unconscious", "grease": "prone", "hideous-laughter": "prone", "flesh-to-stone": "petrified", "levitate": "levitating", "contagion": "poisoned", "confusion": "confused"
};

/**
 * Permet d'effectuer un jet de sauvegarde automatique à la fin du tour pour les états qui le permettent.
 *
 * @param combatant - L'entité subissant les conditions.
 * @param conditions - La liste des conditions actives sur cette entité.
 * @returns Un objet contenant les conditions persistantes gardées et le journal des jets de sauvegarde.
 */
export function rollAutomaticSaves(combatant: any, conditions: ActiveCondition[]): { kept: ActiveCondition[], logs: string[] } {
  const kept: ActiveCondition[] = [];
  const logs: string[] = [];

  for (const cond of conditions) {
    const def = CONDITIONS_DB[cond.id];
    if (def && def.autoSave) {
      const statKey = def.autoSave.stat.toLowerCase().substring(0, 3);
      let score = 10;
      if (combatant.stats && combatant.stats[statKey] !== undefined) score = combatant.stats[statKey];
      else if (combatant[statKey] !== undefined) score = combatant[statKey];

      const mod = Math.floor((score - 10) / 2);
      const roll = Math.floor(Math.random() * 20) + 1;
      const total = roll + mod;
      const dc = cond.saveDc || def.autoSave.dc || 13;

      if (total >= dc) {
        logs.push(`🛡️ ${combatant.name} a réussi son JS ${statKey.toUpperCase()} contre [${def.name}] (Jet: ${roll}${mod >= 0 ? '+' : ''}${mod}=${total} vs DD ${dc}). L'état se dissipe !`);
      } else {
        kept.push(cond);
        logs.push(`💥 ${combatant.name} a raté son JS ${statKey.toUpperCase()} contre [${def.name}] (Jet: ${roll}${mod >= 0 ? '+' : ''}${mod}=${total} vs DD ${dc}). L'état persiste.`);
      }
    } else {
      kept.push(cond);
    }
  }
  return { kept, logs };
}

/**
 * Évalue la durée de chaque condition et sépare celles expirées des actives.
 *
 * @param conditions - Les conditions actives.
 * @param currentRound - Le numéro du round de combat actuel.
 * @returns Un objet séparant les conditions qui restent actives de celles qui ont expiré.
 */
export function tickConditions(conditions: ActiveCondition[], currentRound: number) {
  const active: ActiveCondition[] = [];
  const expired: ActiveCondition[] = [];

  for (const cond of conditions) {
    const remaining = getRemainingRounds(cond, currentRound);
    if (remaining !== null && remaining <= 0) expired.push(cond);
    else active.push(cond);
  }
  return { active, expired };
}

/**
 * Filtre un tableau de conditions pour ne retourner que celles qui n'ont pas encore expiré à ce round.
 *
 * @param conditions - Les conditions à filtrer.
 * @param currentRound - Le round de combat actuel.
 * @returns Le tableau des conditions toujours actives.
 */
export function filterActiveConditions(conditions: ActiveCondition[], currentRound: number): ActiveCondition[] {
  return tickConditions(conditions, currentRound).active;
}

/**
 * Vérifie si la cible dispose d'un avantage ou d'un désavantage pour un type d'action donné selon ses conditions.
 *
 * @param conditions - Les conditions actives.
 * @param actionType - Le mot clé de l'action ("attack", "roll.str", etc.).
 * @returns L'état du modificateur : 'normal', 'avantage' ou 'desavantage'.
 */
export function checkAdvantage(conditions: ActiveCondition[], actionType: string): 'normal' | 'avantage' | 'desavantage' {
  let hasAdvantage = false;
  let hasDisadvantage = false;
  const matches = (keyword: string, action: string) => action === keyword || action.startsWith(keyword + '.');

  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (!def) return;
    if (cond.id === 'exhaustion') {
      const lvl = cond.level || 1;
      if (lvl >= 1 && (matches('roll', actionType) && !actionType.startsWith('attack') && !actionType.startsWith('save'))) hasDisadvantage = true;
      if (lvl >= 3 && (matches('attack', actionType) || matches('save', actionType))) hasDisadvantage = true;
      return;
    }
    const adv = def.effects?.advantage ?? [];
    const disadv = def.effects?.disadvantage ?? [];
    if (adv.some((kw: string) => matches(kw, actionType))) hasAdvantage = true;
    if (disadv.some((kw: string) => matches(kw, actionType))) hasDisadvantage = true;
  });

  if (hasAdvantage && hasDisadvantage) return 'normal';
  if (hasAdvantage) return 'avantage';
  if (hasDisadvantage) return 'desavantage';
  return 'normal';
}

/**
 * Combine un modificateur manuel (avantage/désavantage imposé) avec celui calculé par le moteur.
 * S'il y a à la fois un avantage et un désavantage, ils s'annulent ("normal").
 *
 * @param manual - La condition manuelle forcée par le MD.
 * @param engine - La condition calculée par les états du moteur de jeu.
 * @returns Le résultat final de l'avantage à appliquer.
 */
export function combineRollConditions(manual: 'normal' | 'avantage' | 'desavantage', engine: 'normal' | 'avantage' | 'desavantage'): 'normal' | 'avantage' | 'desavantage' {
  const hasAdv = manual === 'avantage' || engine === 'avantage';
  const hasDisadv = manual === 'desavantage' || engine === 'desavantage';
  if (hasAdv && hasDisadv) return 'normal';
  if (hasAdv) return 'avantage';
  if (hasDisadv) return 'desavantage';
  return 'normal';
}

/**
 * Calcule tous les bonus passifs de dégâts associés aux conditions du combattant.
 *
 * @param conditions - Les conditions actives.
 * @param attackType - Le type d'attaque (souvent "melee" ou "ranged").
 * @returns Le nombre entier de dégâts bonus calculés.
 */
export function getDamageBonus(conditions: ActiveCondition[], attackType: string): number {
  return conditions.reduce((total, cond) => {
    const def = CONDITIONS_DB[cond.id];
    if (def?.effects?.damageBonus?.type === attackType) return total + def.effects.damageBonus.value;
    return total;
  }, 0);
}

/**
 * Compile un objet récapitulatif (ConditionFlags) des limites physiques et sensorielles du joueur.
 * Permet de savoir instantanément si le joueur peut bouger, interagir, ses immunités, etc.
 *
 * @param conditions - Les conditions actives.
 * @returns Les drapeaux (flags) combinés résumant ce qu'il peut faire.
 */
export function getConditionFlags(conditions: ActiveCondition[]): ConditionFlags {
  const flags: ConditionFlags = {
    canAct: true, canMove: true, canReact: true, autoFailStr: false, autoFailDex: false,
    speedMultiplier: 1, resistances: [], immunities: [], critVulnerability: false, attackersHaveAdvantage: false,
    attackersHaveDisadvantage: false, acBonus: 0, rollBonusDice: []
  };

  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (!def) return;
    const e = def.effects || {};
    if (e.preventsAction) flags.canAct = false;
    if (e.preventsMovement) flags.canMove = false;
    if (e.preventsReaction) flags.canReact = false;
    if (e.autoFailSave?.includes('str')) flags.autoFailStr = true;
    if (e.autoFailSave?.includes('dex')) flags.autoFailDex = true;
    if (e.critVulnerability) flags.critVulnerability = true;
    if (e.attackersHaveAdvantage) flags.attackersHaveAdvantage = true;
    if (e.attackersHaveDisadvantage) flags.attackersHaveDisadvantage = true;
    if (e.resistance) flags.resistances.push(...e.resistance);
    if (e.immunity) flags.immunities.push(...e.immunity);
    if (e.acBonus !== undefined) flags.acBonus += e.acBonus;
    if (e.rollBonusDice) flags.rollBonusDice.push(e.rollBonusDice);
    if (e.speedMultiplier !== undefined) flags.speedMultiplier *= e.speedMultiplier;

    if (cond.id === 'exhaustion') {
      const lvl = cond.level || 1;
      if (lvl >= 2) flags.speedMultiplier *= 0.5;
      if (lvl >= 5) flags.speedMultiplier = 0;
      // Note: Le niveau 3 (désavantage JS/Attaques) est géré dans checkAdvantage
      // Note: Le niveau 4 (PV Max / 2) devrait être géré au moment de l'application des dégâts ou du calcul des PV Max
    }
  });

  return flags;
}

/**
 * Renvoie le nombre de rounds de combat restants pour qu'une condition ne se dissipe.
 *
 * @param cond - La condition courante.
 * @param currentRound - Le numéro de round actuel.
 * @returns Le nombre de rounds restants, ou null si la condition est infinie.
 */
export function getRemainingRounds(cond: ActiveCondition, currentRound: number): number | null {
  if (cond.durationRounds === null) return null;
  return Math.max(0, cond.durationRounds - (currentRound - cond.startRound));
}

/**
 * Calcule les dégâts continus infligés par un état au début d'un tour (ex: empoisonné, en feu).
 *
 * @param cond - L'état à évaluer.
 * @returns Un objet incluant le montant final de dégâts et le texte du journal, ou null.
 */
export function rollConditionOngoingDamage(cond: ActiveCondition): { damage: number, log: string } | null {
  const def = CONDITIONS_DB[cond.id];
  if (!def || !def.effects?.ongoingDamage) return null;
  const dmgString = def.effects.ongoingDamage;
  const diceMatch = dmgString.match(/(\d+)d(\d+)/i);
  let damage = 0;

  if (diceMatch) {
    const count = parseInt(diceMatch[1], 10);
    const face = parseInt(diceMatch[2], 10);
    for (let i = 0; i < count; i++) damage += Math.floor(Math.random() * face) + 1;
  } else {
    damage = parseInt(dmgString, 10) || 0;
  }
  if (damage <= 0) return null;
  return { damage, log: `[${def.name}] ${dmgString} ➔ ${damage} dégâts` };
}

/**
 * Applique les résistances, immunités et vulnérabilités aux dégâts d'une attaque.
 *
 * @param damage - Le montant brut de dégâts posés.
 * @param damageType - Le type de dégâts (ex: "fire", "slashing").
 * @param target - La cible affectée contenant ses propriétés de base.
 * @returns Les dégâts totaux à appliquer après modification.
 */
export function applyResistances(damage: number, damageType: string | undefined, target: any): number {
  if (!damageType || !target || damage <= 0) return damage;
  const type = damageType.toLowerCase();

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

  const immunities = parseTraits(target.data?.damage_immunities || target.damage_immunities || target.details?.immunities);
  const resistances = parseTraits(target.data?.damage_resistances || target.damage_resistances || target.details?.resistances);
  const vulnerabilities = parseTraits(target.data?.damage_vulnerabilities || target.damage_vulnerabilities || target.details?.vulnerabilities);

  const activeConds = target.active_conditions || target.details?.conditions || [];
  if (activeConds.length > 0) {
    const flags = getConditionFlags(activeConds);
    immunities.push(...flags.immunities);
    resistances.push(...flags.resistances);
  }

  if (immunities.some(i => i.includes(type))) return 0;
  let finalDamage = damage;
  if (resistances.some(r => r.includes(type))) finalDamage = Math.floor(finalDamage / 2);
  if (vulnerabilities.some(v => v.includes(type))) finalDamage = finalDamage * 2;

  return finalDamage;
}