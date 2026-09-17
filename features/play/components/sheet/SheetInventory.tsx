/**
 * @file SheetInventory.tsx
 * Gestion de l'équipement, des armes et des objets magiques.
 */
import React from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { getItemIcon } from "../../../../lib/iconEngine";
import { extractRangeInCases } from "../../../../lib/dndMath";

export default function SheetInventory({
  characterStore,
  campaign,
  isMyTurn,
  hasAttacked,
  condFlags,
  distanceToTarget,
  handleWeaponAttack,
  setSelectedDetail,
  addDiceLog,
  filterEquipped
}: any) {
  const { inventory, toggleEquip, removeItem, name, campaign_id, id } = characterStore;

  const getRarityColor = (r: string) => {
    if (!r) return "text-stone-400";
    r = r.toLowerCase();
    if (r.includes("legendary")) return "text-red-500 font-black animate-pulse";
    if (r.includes("rare")) return "text-amber-400";
    return "text-stone-400";
  };

  const shareToChat = async (itemName: string, icon: string, descText: string) => {
    if (!campaign_id) return;
    const cleanDesc = descText.length > 200 ? descText.substring(0, 200) + '...' : descText;
    const msg = `📢 ${name} partage : ${icon} ${itemName}\n« ${cleanDesc} »`;
    await supabase.from('campaign_logs').insert({ campaign_id, message: msg });
  };

  const safeInventory = Array.isArray(inventory) ? inventory : [];
  let itemsToShow = safeInventory;
  if (filterEquipped === true) itemsToShow = safeInventory.filter((i: any) => i.isEquipped);
  else if (filterEquipped === false) itemsToShow = safeInventory.filter((i: any) => !i.isEquipped);

  return (
    <section className="bg-stone-950/80 p-4 rounded-lg border border-stone-800 backdrop-blur-md shadow-inner">
      <h2 className="text-xl font-bold font-serif text-amber-500 border-b border-stone-800 pb-2 mb-4">
        {filterEquipped === true ? "Équipement Actif" : filterEquipped === false ? "Sac à Dos" : "Inventaire Complet"}
      </h2>
      <div className="flex flex-col gap-1">
        {itemsToShow.map((item: any) => {
          const itemData = item.data || item;
          const rawDesc = itemData.desc || [];
          const descStr = Array.isArray(rawDesc) ? rawDesc.join(" ") : String(rawDesc);
          const descText = descStr + " " + (item.desc || item.description || "");
          const maxRange = extractRangeInCases(descText);
          const outOfRange = distanceToTarget !== null && distanceToTarget > maxRange;
          const icon = getItemIcon(item, "w-4 h-4 text-xs");

          return (
            <div key={item.id} className={`flex flex-col gap-1 p-1.5 rounded bg-stone-900 border ${item.isEquipped ? 'border-amber-900/50 shadow-md' : 'border-stone-800'}`}>
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <button onClick={() => toggleEquip(item.id)} className={`w-5 h-5 flex items-center justify-center rounded border text-xs ${item.isEquipped ? 'bg-red-900 border-red-950 text-amber-100' : 'bg-stone-950 border-stone-800'}`} data-testid={`btn-action-${item.id || item.name || Math.random().toString(36).substring(7)}`}>⚔️</button>
                  <div className="shrink-0 opacity-80">{icon}</div>
                  <span onClick={() => setSelectedDetail(item)} className={`cursor-pointer hover:underline text-sm font-bold truncate max-w-[150px] ${getRarityColor(item.data?.rarity?.name || item.rarity)}`} data-testid={`span-set-selected-detail-${item.id || item.name || Math.random().toString(36).substring(7)}`}>
                    {item.name}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button onClick={() => shareToChat(item.name, "🎒", descText)} className="text-stone-400 hover:text-amber-100 bg-stone-800 p-1 rounded" data-testid={`btn-action-${item.id || item.name || Math.random().toString(36).substring(7)}`}>📢</button>
                  {/* Bouton d'Attaque (Armes) */}
                  {campaign?.in_combat && item.isEquipped && itemData.damage && !characterStore.details?.beast_name && (() => {
                    const canAttack = !campaign?.in_combat || (isMyTurn && !hasAttacked && condFlags.canAct);
                    return (
                    <button
                      onClick={() => handleWeaponAttack(item)}
                      disabled={!canAttack || outOfRange}
                      className={`text-[10px] font-black px-2 py-1 rounded ${(!canAttack) ? 'bg-stone-950 text-stone-600 cursor-not-allowed' : outOfRange ? 'bg-red-950/50 text-red-500' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 animate-pulse'}`} data-testid={`btn-weapon-attack-${item.id || item.name || Math.random().toString(36).substring(7)}`}
                    >
                      {outOfRange ? `TROP LOIN (${maxRange}c)` : 'ATTAQUER'}
                    </button>
                  );})()}
                  
                  {/* Bouton Utiliser (Potions, Parchemins, Objets magiques, etc.) */}
                  {(itemData.healing || item.type === "Potion" || itemData.isConsumable || item.type === "Wondrous Item" || item.equipment_category?.index === "potion") && (
                    <button
                      onClick={() => {
                        if (itemData.healing) {
                           const healVal = parseInt(itemData.healing.replace(/\D/g, '')) || 5;
                           characterStore.heal(healVal);
                           shareToChat(item.name, "🧪", `Récupère environ ${healVal} PV !`);
                        } else {
                           shareToChat(item.name, "✨", "Utilise cet objet magique !");
                        }
                        
                        // Ne supprimer que si c'est un consommable
                        const isConsumable = itemData.healing || item.type === "Potion" || itemData.isConsumable || item.equipment_category?.index === "potion";
                        if (isConsumable) {
                           removeItem(item.id);
                        }
                      }}
                      className="text-[10px] font-black px-2 py-1 rounded bg-emerald-900 border border-emerald-950 hover:bg-emerald-800 text-emerald-50" data-testid={`btn-utiliser-${item.id || item.name || Math.random().toString(36).substring(7)}`}
                    >
                      UTILISER
                    </button>
                  )}
                  <button onClick={() => { removeItem(item.id); }} className="text-stone-600 hover:text-red-700 font-black px-1 ml-1" data-testid={`btn-action-${item.id || item.name || Math.random().toString(36).substring(7)}`}>×</button>
                </div>
              </div>
              <div className="pl-10 text-[10px] text-stone-500 italic line-clamp-1">
                {item.data?.desc ? item.data.desc[0] : (item.data?.damage?.damage_dice ? `Arme : ${item.data.damage.damage_dice} dégâts` : "Équipement")}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
