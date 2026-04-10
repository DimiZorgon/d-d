// lib/conditionEngine.ts
import { ActiveCondition } from './characterStore';

// 1. La base de données des conditions (Inspiré de l'Annexe A du PHB D&D 5e)
export const CONDITIONS_DB: Record<string, any> = {
  // --- RESSOURCES DE CLASSES ---
  "rage": {
    id: "rage",
    name: "Rage",
    duration: 10,
    description: "Avantage aux tests et sauvegardes de Force. Bonus de +2 aux dégâts de mêlée (Force). Résistance aux dégâts contondants, perforants et tranchants.",
    effects: {
      advantage: ["roll.str", "attack.melee.str", "save.str"],
      damageBonus: { type: "melee.str", value: 2 }
    }
  },
  "dodge": {
    id: "dodge",
    name: "Esquive",
    duration: 1,
    description: "Jusqu'au début de votre prochain tour, tout jet d'attaque contre vous a un désavantage si vous pouvez voir l'attaquant, et vous avez un avantage aux jets de sauvegarde de Dextérité.",
    effects: {
      advantage: ["save.dex"]
    }
  },

  // --- CONDITIONS OFFICIELLES (PHB) ---
  "blinded": {
    id: "blinded",
    name: "Aveuglé",
    duration: null,
    description: "La créature ne voit rien et rate automatiquement tout jet de caractéristique nécessitant la vue. Les jets d'attaque contre elle ont l'avantage, et ses jets d'attaque ont le désavantage.",
    effects: {
      disadvantage: ["attack", "roll.wis.perception"]
    }
  },
  "charmed": {
    id: "charmed",
    name: "Charmé",
    duration: null,
    description: "Une créature charmée ne peut pas attaquer le charmeur ni le cibler avec des capacités ou des effets magiques nuisibles. Le charmeur a l'avantage à tout jet de caractéristique pour interagir socialement avec la créature.",
    effects: {} 
  },
  "deafened": {
    id: "deafened",
    name: "Assourdi",
    duration: null,
    description: "Une créature assourdie n'entend rien et rate automatiquement tout jet de caractéristique nécessitant l'ouïe.",
    effects: {} 
  },
  "frightened": {
    id: "frightened",
    name: "Effrayé",
    duration: null,
    description: "Une créature effrayée a le désavantage aux jets de caractéristique et d'attaque tant que la source de sa peur est dans son champ de vision. Elle ne peut pas se rapprocher volontairement de la source de sa peur.",
    effects: {
      disadvantage: ["roll", "attack"]
    }
  },
  "grappled": {
    id: "grappled",
    name: "Agrippé",
    duration: null,
    description: "La vitesse d'une créature agrippée passe à 0, et elle ne peut bénéficier d'aucun bonus à sa vitesse. L'état prend fin si l'agrippeur est incapable d'agir ou si un effet éloigne la créature agrippée de l'agrippeur.",
    effects: {} 
  },
  "incapacitated": {
    id: "incapacitated",
    name: "Incapable d'agir",
    duration: null,
    description: "Une créature incapable d'agir ne peut faire ni action, ni réaction.",
    effects: {} 
  },
  "invisible": {
    id: "invisible",
    name: "Invisible",
    duration: null,
    description: "La créature est impossible à voir sans l'aide de la magie ou d'un sens particulier. Pour se cacher, elle est considérée comme se trouvant dans une zone à visibilité nulle. Les jets d'attaque contre elle ont le désavantage, et ses jets d'attaque ont l'avantage.",
    effects: {
      advantage: ["attack"]
    }
  },
  "paralyzed": {
    id: "paralyzed",
    name: "Paralysé",
    duration: null,
    description: "Une créature paralysée est incapable d'agir et ne peut ni bouger, ni parler. Elle rate automatiquement ses jets de sauvegarde de Force et de Dextérité. Les jets d'attaque contre elle ont l'avantage. Toute attaque qui la touche est un coup critique si l'attaquant est à 1,50 mètre ou moins d'elle.",
    effects: {
      disadvantage: ["save.str", "save.dex"] 
    }
  },
  "petrified": {
    id: "petrified",
    name: "Pétrifié",
    duration: null,
    description: "La créature est transformée en pierre. Son poids est multiplié par dix et elle cesse de vieillir. Incapable d'agir, de bouger, parler ou percevoir son environnement. Échec automatique des sauvegardes de Force et de Dextérité. Résistance à tous les dégâts et immunité contre poison et maladie.",
    effects: {
      disadvantage: ["save.str", "save.dex"]
    }
  },
  "poisoned": {
    id: "poisoned",
    name: "Empoisonné",
    duration: null,
    description: "Une créature empoisonnée a le désavantage aux jets d'attaque et aux jets de caractéristique.",
    effects: {
      disadvantage: ["roll", "attack"]
    }
  },
  "prone": {
    id: "prone",
    name: "À terre",
    duration: null,
    description: "La seule option de mouvement de la créature est de ramper. Elle a le désavantage à ses jets d'attaque. Les jets d'attaque contre elle ont l'avantage si l'attaquant est à 1,50 m ou moins, et le désavantage s'il est plus loin.",
    effects: {
      disadvantage: ["attack"]
    }
  },
  "restrained": {
    id: "restrained",
    name: "Entravé",
    duration: null,
    description: "La vitesse de la créature passe à 0 et elle ne peut bénéficier d'aucun bonus à sa vitesse. Les jets d'attaque contre elle ont l'avantage, et ses propres jets d'attaque ont le désavantage. Elle a le désavantage à ses jets de sauvegarde de Dextérité.",
    effects: {
      disadvantage: ["attack", "save.dex"]
    }
  },
  "stunned": {
    id: "stunned",
    name: "Étourdi",
    duration: null,
    description: "Une créature étourdie est incapable d'agir, ne peut plus bouger et parle de façon hésitante. Elle rate automatiquement ses jets de sauvegarde de Force et de Dextérité. Les jets d'attaque contre elle ont l'avantage.",
    effects: {
      disadvantage: ["save.str", "save.dex"]
    }
  },
  "unconscious": {
    id: "unconscious",
    name: "Inconscient",
    duration: null,
    description: "Une créature inconsciente est incapable d'agir, ne peut ni bouger, ni parler. Elle lâche ce qu'elle tenait et tombe à terre. Échec automatique des sauvegardes de Force et de Dextérité. Les jets d'attaque contre elle ont l'avantage. Toute attaque qui la touche est un coup critique (si attaquant à 1,50 m ou moins).",
    effects: {
      disadvantage: ["save.str", "save.dex"]
    }
  },
  "exhaustion": {
    id: "exhaustion",
    name: "Épuisement",
    duration: null,
    description: "Niveau 1 : Désavantage aux jets de caractéristique. Niveau 2 : Vitesse divisée par deux. Niveau 3 : Désavantage aux jets d'attaque et sauvegarde. Niveau 4 : Maximum de PV divisé par deux. Niveau 5 : Vitesse réduite à 0. Niveau 6 : Mort.",
    effects: {
      disadvantage: ["roll"] 
    }
  }
};

// 2. Le dictionnaire pour lier un clic sur une ressource à une condition
export const RESOURCE_TO_CONDITION: Record<string, string> = {
  "rage": "rage",
  "dodge": "dodge"
};

// 3. Fonction : Est-ce que le joueur a l'avantage ?
export function checkAdvantage(conditions: ActiveCondition[], actionType: string): 'normal' | 'avantage' | 'desavantage' {
  let hasAdvantage = false;
  let hasDisadvantage = false;

  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (!def) return;
    
    // Si l'action ciblée (ex: "attack.melee.str") commence par ou est égale au mot-clé de la condition
    if (def.effects?.advantage?.some((type: string) => actionType.startsWith(type) || actionType === type)) hasAdvantage = true;
    if (def.effects?.disadvantage?.some((type: string) => actionType.startsWith(type) || actionType === type)) hasDisadvantage = true;
  });

  if (hasAdvantage && hasDisadvantage) return 'normal'; // Dans D&D, avantage + désavantage s'annulent
  if (hasAdvantage) return 'avantage';
  if (hasDisadvantage) return 'desavantage';
  return 'normal';
}

// 4. Fonction : Combien de dégâts bonus ?
export function getDamageBonus(conditions: ActiveCondition[], attackType: string): number {
  let totalBonus = 0;
  conditions.forEach(cond => {
    const def = CONDITIONS_DB[cond.id];
    if (def && def.effects?.damageBonus?.type === attackType) {
      totalBonus += def.effects.damageBonus.value;
    }
  });
  return totalBonus;
}

// 5. Fonction : Nettoyer les conditions expirées
export function filterActiveConditions(conditions: ActiveCondition[], currentRound: number): ActiveCondition[] {
  return conditions.filter(c => c.durationRounds === null || (currentRound - c.startRound) < c.durationRounds);
}