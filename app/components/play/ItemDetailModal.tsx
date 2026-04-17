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
  if (r.includes("uncommon") || r.includes("peu commun")) return "text-emerald-400";
  if (r.includes("very rare") || r.includes("très rare")) return "text-purple-400";
  if (r.includes("rare")) return "text-blue-400";
  if (r.includes("legendary") || r.includes("légendaire")) return "text-orange-500 font-black drop-shadow-[0_0_5px_rgba(249,115,22,0.5)]";
  return "text-slate-300"; // Commun / Défaut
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
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className={`bg-slate-900 border-2 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh] ${isSpell ? 'border-purple-600' : 'border-amber-600'}`} onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-slate-800 text-slate-400 hover:text-white rounded-full hover:bg-red-600 transition-colors">×</button>
        
        <div className="mb-4 pr-8 flex items-center gap-4">
          {/* GRANDE ICÔNE DÉCORATIVE */}
          <div className={`p-3 rounded-xl bg-slate-800 border ${isSpell ? 'border-purple-500/30 shadow-[0_0_15px_rgba(168,85,247,0.2)]' : 'border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]'}`}>
            {isSpell ? getSpellIcon(selectedDetail, "w-10 h-10") : getItemIcon(selectedDetail, "w-10 h-10")}
          </div>

          <div>
            <h2 className={`text-2xl font-black ${!isSpell ? getRarityColor(data.rarity?.name || selectedDetail.rarity) : 'text-white'}`}>
              {selectedDetail.name}
            </h2>
            <p className="text-slate-400 font-mono text-xs mt-1 flex gap-2 items-center">
              <span>
                {isSpell 
                  ? `Niveau ${data.level} — ${data.school?.name || data.school}` 
                  : data.equipment_category?.name || "Équipement"
                }
              </span>
              {!isSpell && (data.rarity?.name || selectedDetail.rarity) && (
                <>
                  <span className="text-slate-600">•</span>
                  <span className={`${getRarityColor(data.rarity?.name || selectedDetail.rarity)} uppercase tracking-wider text-[10px]`}>
                    {data.rarity?.name || selectedDetail.rarity}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {isSpell ? (
          <div className="flex gap-4 mb-4 bg-slate-950 p-3 rounded-lg border border-slate-800">
            <div className="flex-1"><span className="block text-[10px] text-purple-400 uppercase font-black">Incantation</span><span className="text-sm font-bold text-white">{data.casting_time}</span></div>
            <div className="flex-1"><span className="block text-[10px] text-purple-400 uppercase font-black">Portée</span><span className="text-sm font-bold text-white">{data.range}</span></div>
            <div className="flex-1"><span className="block text-[10px] text-purple-400 uppercase font-black">Durée</span><span className="text-sm font-bold text-white">{data.duration}</span></div>
          </div>
        ) : (
          <div className="flex gap-2 mb-4">
            {isWeapon && (
              <>
                <div className="flex-1 bg-amber-950/50 p-2 rounded border border-amber-800 text-center">
                  <p className="text-[10px] text-amber-500 uppercase font-black">Toucher</p>
                  <p className="text-xl font-bold text-white">+{weaponHitBonus}</p>
                </div>
                <div className="flex-1 bg-amber-950/50 p-2 rounded border border-amber-800 text-center">
                  <p className="text-[10px] text-amber-500 uppercase font-black">Dégâts</p>
                  <p className="text-xl font-bold text-white">{data.damage?.damage_dice || "?"}</p>
                </div>
              </>
            )}
          </div>
        )}

        <div className="text-slate-300 text-sm max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar space-y-2 mt-4 bg-slate-800/30 p-3 rounded-lg border border-slate-700/50">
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
              return <p className="italic text-slate-500">Aucune description disponible.</p>;
            }
          })()}
        </div>
        
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          campaign_id ? (
            <p className="mt-6 text-center text-slate-400 text-sm font-bold bg-slate-800 p-3 rounded-xl border border-slate-700">🔒 Le Maître du Donjon doit vous donner cet objet.</p>
          ) : (
            <button onClick={() => isSpell ? handleAddSpellFromGrimoire(selectedDetail) : handleAddItemFromCompendium(selectedDetail)} className="mt-6 w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-xl transition-transform active:scale-95 shadow-[0_0_20px_rgba(37,99,235,0.4)]">
              {isSpell ? "📖 COPIER DANS LE GRIMOIRE" : "📥 AJOUTER À L'INVENTAIRE"}
            </button>
          )
        )}
      </div>
    </div>
  );
}