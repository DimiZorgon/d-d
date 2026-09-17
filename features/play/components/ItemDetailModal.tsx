/**
 * @file ItemDetailModal.tsx
 * Fenêtre de détails en pleine page pour explorer toutes les spécificités d'un sort ou objet équipable.
 */
import React from "react";
import { useCharacterStore } from "../../../lib/characterStore";
import { calculateModifier, calculateProficiencyBonus } from "../../../lib/dndMath";
import { getItemIcon, getSpellIcon } from "../../../lib/iconEngine";

/**
 * Récupère le code couleur en lien avec le mot clé de rareté d'une arme.
 *
 * @param rarity - Le mot clé brut JSON.
 * @returns Une classe CSS de texte Tailwind.
 */
const getRarityColor = (rarity: string) => {
  const r = rarity?.toLowerCase() || "";
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-green-500 font-bold";
  if (r.includes("very rare") || r.includes("très rare")) return "text-red-400 font-black";
  if (r.includes("rare")) return "text-amber-400 font-bold";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-amber-500 font-black drop-shadow-[0_0_10px_rgba(217,119,6,0.5)]";
  return "text-stone-300"; // Commun / Défaut
};

/**
 * Modale affichant les attributs (dégâts, durée de sort, description complète) d'un élément SRD ou inventaire.
 *
 * @param props.selectedDetail - L'objet SRD complet ou structure du sort.
 * @param props.setSelectedDetail - Remet à NULL cet objet afin de fermer le modal.
 * @param props.activeTab - Le tag d'où on observe ("grimoire", "stash", etc.).
 * @param props.campaign_id - Identifiant de la campagne (pour vérifier le mode autonome vs MJ).
 * @param props.handleAddSpellFromGrimoire - L'action pour valider la copie du sort.
 * @param props.handleAddItemFromCompendium - L'action pour cloner un item vers l'inventaire privé.
 * @returns La surimpression bloquante.
 */
export default function ItemDetailModal({
  selectedDetail,
  setSelectedDetail,
  activeTab,
  campaign_id,
  handleAddSpellFromGrimoire,
  handleAddItemFromCompendium,
}: any) {
  const { getSpellStats, stats, level } = useCharacterStore();
  
  if (!selectedDetail) return null;

  const data = selectedDetail.data || selectedDetail;
  const isSpell = data.level !== undefined;
  const spellStats = getSpellStats();

  let weaponHitBonus = null;
  let isWeapon = false;

  if (!isSpell && data.damage) {
    isWeapon = true;
    const propsString = JSON.stringify(data.properties || []).toLowerCase();
    const isFinesse = propsString.includes("finesse");
    const isRanged = propsString.includes("range") || data.weapon_range === "Ranged";
    
    let statToUse = stats.str;
    let statName = "FOR";
    
    if (isRanged && !isFinesse) { statToUse = stats.dex; statName = "DEX"; }
    else if (isFinesse) {
      if (stats.dex > stats.str) { statToUse = stats.dex; statName = "DEX"; }
    }
    
    weaponHitBonus = calculateModifier(statToUse) + calculateProficiencyBonus(level);
  }

  const descSource = data.desc || data.description || [];

  return (
    <div data-testid="div-click-itemdetailmodal-3" className="fixed inset-0 bg-stone-950/80 z-50 flex items-center justify-center p-4 animate-in fade-in backdrop-blur-sm" onClick={() => setSelectedDetail(null)}>
      <div data-testid="div-click-itemdetailmodal-4" className={`bg-stone-900 border-2 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh] ${isSpell ? 'border-red-900 shadow-[0_0_30px_rgba(153,27,27,0.2)]' : 'border-amber-900 shadow-[0_0_30px_rgba(180,83,9,0.2)]'}`} onClick={e => e.stopPropagation()}>
        <button data-testid="btn-itemdetailmodal-1" onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-stone-800 text-stone-400 hover:text-amber-50 rounded-full hover:bg-red-900 transition-all shadow-md">×</button>
        
        <div className="mb-4 pr-8 flex items-center gap-4">
          {/* GRANDE ICÔNE DÉCORATIVE */}
          <div className={`p-3 rounded-xl bg-stone-950 border ${isSpell ? 'border-red-900/30 shadow-[0_0_15px_rgba(153,27,27,0.2)]' : 'border-amber-900/30 shadow-[0_0_15px_rgba(217,119,6,0.2)]'}`}>
            {isSpell ? getSpellIcon(selectedDetail, "w-10 h-10") : getItemIcon(selectedDetail, "w-10 h-10")}
          </div>

          <div>
            <h2 className={`text-2xl font-black font-serif ${!isSpell ? getRarityColor(data.rarity?.name || selectedDetail.rarity) : 'text-amber-100'}`}>
              {selectedDetail.name}
            </h2>
            <p className="text-stone-400 font-mono text-xs mt-1 flex gap-2 items-center">
              <span>
                {isSpell 
                  ? `Niveau ${data.level} — ${data.school?.name || data.school}` 
                  : data.equipment_category?.name || "Équipement"
                }
              </span>
              {!isSpell && (data.rarity?.name || selectedDetail.rarity) && (
                <>
                  <span className="text-stone-700">•</span>
                  <span className={`${getRarityColor(data.rarity?.name || selectedDetail.rarity)} uppercase tracking-widest text-[9px]`}>
                    {data.rarity?.name || selectedDetail.rarity}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {isSpell ? (
          <div className="flex gap-4 mb-4 bg-stone-950 p-3 rounded-lg border border-stone-800 shadow-inner">
            <div className="flex-1"><span className="block text-[10px] text-red-600 uppercase font-black tracking-widest">Incantation</span><span className="text-sm font-bold text-amber-100">{data.casting_time}</span></div>
            <div className="flex-1"><span className="block text-[10px] text-red-600 uppercase font-black tracking-widest">Portée</span><span className="text-sm font-bold text-amber-100">{data.range}</span></div>
            <div className="flex-1"><span className="block text-[10px] text-red-600 uppercase font-black tracking-widest">Durée</span><span className="text-sm font-bold text-amber-100">{data.duration}</span></div>
          </div>
        ) : (
          <div className="flex gap-2 mb-4">
            {isWeapon && (
              <>
                <div className="flex-1 bg-amber-900/10 p-2 rounded border border-amber-900/40 text-center shadow-inner">
                  <p className="text-[10px] text-amber-600 uppercase font-black tracking-widest">Toucher</p>
                  <p className="text-xl font-bold font-serif text-amber-100">+{weaponHitBonus}</p>
                </div>
                <div className="flex-1 bg-amber-900/10 p-2 rounded border border-amber-900/40 text-center shadow-inner">
                  <p className="text-[10px] text-amber-600 uppercase font-black tracking-widest">Dégâts</p>
                  <p className="text-xl font-bold font-serif text-amber-100">{data.damage?.damage_dice || "?"}</p>
                </div>
              </>
            )}
          </div>
        )}

        <div className="text-stone-300 text-sm max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar space-y-3 mt-4 bg-stone-950/40 p-4 rounded-lg border border-stone-800/50 shadow-inner font-serif leading-relaxed">
          {(() => {
            let finalDesc = data.desc || data.description || [];
            if (finalDesc.length === 0) {
              if (data.equipment_category?.name === "Weapon") {
                finalDesc = [`Arme ${data.weapon_category || ''} (${data.weapon_range || ''})`, `Propriétés: ${data.properties?.map((p:any)=>p.name).join(', ') || 'Aucune'}`];
              } else if (data.equipment_category?.name === "Armor") {
                finalDesc = [`Armure ${data.armor_category || ''}`, `CA: ${data.armor_class?.base} ${data.armor_class?.dex_bonus ? '(+ Dex)' : ''}`];
              } else {
                finalDesc = ["Équipement standard (aucune description spécifique)."];
              }
            }
            
            if (Array.isArray(finalDesc)) {
              return finalDesc.map((desc: string, i: number) => <p key={i}>{desc}</p>);
            } else if (typeof finalDesc === 'string') {
              return <p>{finalDesc}</p>;
            } else {
              return <p className="italic text-stone-500">Aucune description disponible.</p>;
            }
          })()}
        </div>
        
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          campaign_id ? (
            <p className="mt-6 text-center text-stone-400 text-sm font-black bg-stone-800/40 p-3 rounded-xl border border-stone-800 uppercase tracking-widest text-[10px]">🔒 Le Maître du Donjon doit vous donner cet objet.</p>
          ) : (
            <button data-testid="btn-itemdetailmodal-2" onClick={() => isSpell ? handleAddSpellFromGrimoire(selectedDetail) : handleAddItemFromCompendium(selectedDetail)} className="mt-6 w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl transition-all active:scale-95 shadow-[0_0_20px_rgba(153,27,27,0.4)] uppercase tracking-widest text-xs">
              {isSpell ? "📖 COPIER DANS LE GRIMOIRE" : "📥 AJOUTER À L'INVENTAIRE"}
            </button>
          )
        )}
      </div>
    </div>
  );
}
