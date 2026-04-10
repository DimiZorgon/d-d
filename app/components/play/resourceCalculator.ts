// app/components/play/resourceCalculator.ts
import { calculateModifier } from "../../../lib/dndMath";

export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  recharge: 'short' | 'long';
  description: string; 
}

export function calculateCharacterResources(
  charClass: string,
  level: number,
  stats: { str: number; dex: number; con: number; int: number; wis: number; cha: number }
): ClassResource[] {
  const resources: ClassResource[] = [];
  const className = (charClass || "").toLowerCase();

  if (className.includes("barbare") || className.includes("barbarian")) {
    let rages = 2;
    if (level >= 3) rages = 3; if (level >= 6) rages = 4; if (level >= 12) rages = 5; if (level >= 17) rages = 6; if (level >= 20) rages = 99;
    resources.push({ id: "rage", name: "Rages", current: rages, max: rages, recharge: 'long', description: "Avantage aux jets et sauvegardes de Force. Bonus aux dégâts au corps à corps. Résistance aux dégâts contondants, perforants et tranchants." });
  }

  if (className.includes("guerrier") || className.includes("fighter")) {
    resources.push({ id: "second_wind", name: "Second Souffle", current: 1, max: 1, recharge: 'short', description: "Action bonus : Vous récupérez 1d10 + votre niveau de guerrier PV." });
    if (level >= 2) {
      resources.push({ id: "action_surge", name: "Sursaut d'action", current: level >= 17 ? 2 : 1, max: level >= 17 ? 2 : 1, recharge: 'short', description: "Vous permet de réaliser une action supplémentaire lors de ce tour." });
    }
  }

  if ((className.includes("moine") || className.includes("monk")) && level >= 2) {
    resources.push({ id: "ki", name: "Points de Ki", current: level, max: level, recharge: 'short', description: "Énergie spirituelle à dépenser pour Déluge de coups, Défense patiente ou Déplacement aérien." });
  }

  if (className.includes("paladin")) {
    resources.push({ id: "lay_on_hands", name: "Imposition des mains (PV)", current: level * 5, max: level * 5, recharge: 'long', description: "Réserve de points de vie. Peut être utilisée pour soigner ou pour guérir une maladie/un poison (coûte 5 PV)." });
    if (level >= 3) {
      resources.push({ id: "channel_divinity", name: "Canalisation d'énergie", current: 1, max: 1, recharge: 'short', description: "Canalise l'énergie divine pour alimenter des effets magiques liés à votre serment." });
    }
  }

  if (className.includes("clerc") || className.includes("cleric")) {
    if (level >= 2) {
      let uses = 1; if (level >= 6) uses = 2; if (level >= 18) uses = 3;
      resources.push({ id: "channel_divinity", name: "Canalisation d'énergie divine", current: uses, max: uses, recharge: 'short', description: "Alimente des effets divins, comme le Renvoi des morts-vivants." });
    }
  }

  if (className.includes("barde") || className.includes("bard")) {
    const chaMod = Math.max(1, calculateModifier(stats.cha || 10));
    const rechargeType = level >= 5 ? 'short' : 'long';
    resources.push({ id: "bardic_inspiration", name: "Inspiration Bardique", current: chaMod, max: chaMod, recharge: rechargeType, description: "Donne un dé d'Inspiration à un allié, ajoutable à un test, un jet d'attaque ou de sauvegarde." });
  }

  if ((className.includes("druide") || className.includes("druid")) && level >= 2) {
    resources.push({ id: "wild_shape", name: "Forme Sauvage", current: 2, max: 2, recharge: 'short', description: "Vous assumez magiquement la forme d'une bête que vous avez déjà vue." });
  }

  if ((className.includes("ensorceleur") || className.includes("sorcerer")) && level >= 2) {
    resources.push({ id: "sorcery_points", name: "Points de Sorcellerie", current: level, max: level, recharge: 'long', description: "Peuvent être dépensés pour utiliser la Métamagie ou créer des emplacements de sorts supplémentaires." });
  }

  return resources;
}