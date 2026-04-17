/**
 * @file iconEngine.tsx
 * Moteur d'icônes permettant d'attribuer des icônes visuelles aux équipements et aux sorts.
 */
import React from 'react';
import { 
  GiBroadsword, GiAxeSword, GiBatteredAxe, GiBowArrow, GiCrossbow, 
  GiMagicSwirl, GiHealing, GiFireball, GiPoisonBottle, GiShieldBounces, 
  GiLeatherArmor, GiBreastplate, GiMagicPotion, GiLightBackpack, 
  GiSkullCrossedBones, GiBookCover, GiPointyHat, GiHammerDrop
} from 'react-icons/gi';

/**
 * Récupère une icône correspondante pour une pièce d'équipement (Armurerie).
 *
 * @param item - Les données de l'objet ou de l'arme.
 * @param className - Les classes CSS supplémentaires pour styliser l'icône (par défaut "w-6 h-6").
 * @returns Un composant React représentant l'icône attribuée.
 */
export function getItemIcon(item: any, className = "w-6 h-6") {
  const data = item.data || item;
  const name = (item.name || "").toLowerCase();
  const category = (data.equipment_category?.name || "").toLowerCase();
  
  if (category === "weapon" || data.damage) {
    if (name.includes("bow") || name.includes("arc")) return <GiBowArrow className={`text-emerald-500 ${className}`} />;
    if (name.includes("crossbow") || name.includes("arbalète")) return <GiCrossbow className={`text-emerald-600 ${className}`} />;
    if (name.includes("axe") || name.includes("hache")) return <GiBatteredAxe className={`text-slate-300 ${className}`} />;
    if (name.includes("sword") || name.includes("épée") || name.includes("rapier")) return <GiBroadsword className={`text-slate-200 ${className}`} />;
    if (name.includes("hammer") || name.includes("marteau")) return <GiHammerDrop className={`text-slate-400 ${className}`} />;
    return <GiAxeSword className={`text-slate-400 ${className}`} />;
  }

  if (category === "armor" || data.armor_class) {
    if (name.includes("shield") || name.includes("bouclier")) return <GiShieldBounces className={`text-blue-400 ${className}`} />;
    if (name.includes("leather") || name.includes("cuir")) return <GiLeatherArmor className={`text-amber-600 ${className}`} />;
    return <GiBreastplate className={`text-slate-400 ${className}`} />;
  }

  if (name.includes("potion")) {
    if (name.includes("healing") || name.includes("soin")) return <GiHealing className={`text-red-500 ${className}`} />;
    if (name.includes("poison")) return <GiPoisonBottle className={`text-green-500 ${className}`} />;
    return <GiMagicPotion className={`text-purple-400 ${className}`} />;
  }

  return <GiLightBackpack className={`text-amber-700 ${className}`} />;
}

/**
 * Récupère une icône correspondante pour un sort magique (Grimoire).
 *
 * @param spell - Les données du sort magique.
 * @param className - Les classes CSS supplémentaires pour styliser l'icône (par défaut "w-6 h-6").
 * @returns Un composant React représentant l'icône attribuée au sort.
 */
export function getSpellIcon(spell: any, className = "w-6 h-6") {
  const data = spell.data || spell;
  const school = (data.school?.name || data.school || "").toLowerCase();
  const damageType = (data.damage?.damage_type?.name || "").toLowerCase();

  if (damageType === "fire") return <GiFireball className={`text-orange-500 ${className}`} />;
  if (damageType === "poison" || damageType === "acid") return <GiPoisonBottle className={`text-green-500 ${className}`} />;
  if (damageType === "necrotic") return <GiSkullCrossedBones className={`text-purple-700 ${className}`} />;

  if (school === "evocation") return <GiMagicSwirl className={`text-red-400 ${className}`} />;
  if (school === "abjuration") return <GiShieldBounces className={`text-blue-400 ${className}`} />;
  if (school === "necromancy") return <GiSkullCrossedBones className={`text-purple-500 ${className}`} />;
  if (school === "divination") return <GiBookCover className={`text-sky-300 ${className}`} />;
  
  const desc = JSON.stringify(data.desc || "").toLowerCase();
  if (desc.includes("regains") || desc.includes("heal") || desc.includes("soigne")) {
    return <GiHealing className={`text-green-400 ${className}`} />;
  }

  return <GiPointyHat className={`text-indigo-400 ${className}`} />;
}