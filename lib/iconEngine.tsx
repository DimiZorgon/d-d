import React from 'react';
// Importation des icônes spécifiques depuis le pack "Game Icons"
import { 
  GiBroadsword, GiAxeSword, GiBatteredAxe, GiBowArrow, GiCrossbow, 
  GiMagicSwirl, GiHealing, GiFireball, GiPoisonBottle, GiShieldBounces, 
  GiLeatherArmor, GiBreastplate, GiMagicPotion, GiLightBackpack, 
  GiSkullCrossedBones, GiBookCover, GiPointyHat, GiHammerDrop
} from 'react-icons/gi';

/**
 * Moteur d'icônes pour l'équipement (Armurerie)
 */
export function getItemIcon(item: any, className = "w-6 h-6") {
  // On récupère les données soit dans item.data (SRD) soit directement (Store)
  const data = item.data || item;
  const name = (item.name || "").toLowerCase();
  const category = (data.equipment_category?.name || "").toLowerCase();
  
  // 1. Armes
  if (category === "weapon" || data.damage) {
    if (name.includes("bow") || name.includes("arc")) return <GiBowArrow className={`text-emerald-500 ${className}`} />;
    if (name.includes("crossbow") || name.includes("arbalète")) return <GiCrossbow className={`text-emerald-600 ${className}`} />;
    if (name.includes("axe") || name.includes("hache")) return <GiBatteredAxe className={`text-slate-300 ${className}`} />;
    if (name.includes("sword") || name.includes("épée") || name.includes("rapier")) return <GiBroadsword className={`text-slate-200 ${className}`} />;
    if (name.includes("hammer") || name.includes("marteau")) return <GiHammerDrop className={`text-slate-400 ${className}`} />;
    return <GiAxeSword className={`text-slate-400 ${className}`} />;
  }

  // 2. Armures & Boucliers
  if (category === "armor" || data.armor_class) {
    if (name.includes("shield") || name.includes("bouclier")) return <GiShieldBounces className={`text-blue-400 ${className}`} />;
    if (name.includes("leather") || name.includes("cuir")) return <GiLeatherArmor className={`text-amber-600 ${className}`} />;
    return <GiBreastplate className={`text-slate-400 ${className}`} />;
  }

  // 3. Objets Magiques & Consommables
  if (name.includes("potion")) {
    if (name.includes("healing") || name.includes("soin")) return <GiHealing className={`text-red-500 ${className}`} />;
    if (name.includes("poison")) return <GiPoisonBottle className={`text-green-500 ${className}`} />;
    return <GiMagicPotion className={`text-purple-400 ${className}`} />;
  }

  // Par défaut : Sac à dos
  return <GiLightBackpack className={`text-amber-700 ${className}`} />;
}

/**
 * Moteur d'icônes pour les Sorts (Grimoire)
 */
export function getSpellIcon(spell: any, className = "w-6 h-6") {
  const data = spell.data || spell;
  const school = (data.school?.name || data.school || "").toLowerCase();
  const damageType = (data.damage?.damage_type?.name || "").toLowerCase();

  // 1. Détection par type de dégâts (plus précis visuellement)
  if (damageType === "fire") return <GiFireball className={`text-orange-500 ${className}`} />;
  if (damageType === "poison" || damageType === "acid") return <GiPoisonBottle className={`text-green-500 ${className}`} />;
  if (damageType === "necrotic") return <GiSkullCrossedBones className={`text-purple-700 ${className}`} />;

  // 2. Détection par école de magie
  if (school === "evocation") return <GiMagicSwirl className={`text-red-400 ${className}`} />;
  if (school === "abjuration") return <GiShieldBounces className={`text-blue-400 ${className}`} />;
  if (school === "necromancy") return <GiSkullCrossedBones className={`text-purple-500 ${className}`} />;
  if (school === "divination") return <GiBookCover className={`text-sky-300 ${className}`} />;
  
  // 3. Détection des sorts de soin
  const desc = JSON.stringify(data.desc || "").toLowerCase();
  if (desc.includes("regains") || desc.includes("heal") || desc.includes("soigne")) {
    return <GiHealing className={`text-green-400 ${className}`} />;
  }

  // Par défaut : Chapeau de magicien ou tourbillon magique
  return <GiPointyHat className={`text-indigo-400 ${className}`} />;
}