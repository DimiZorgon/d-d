import React from "react";
import { useCharacterStore } from "../../../lib/characterStore";
import { calculateModifier, calculateProficiencyBonus } from "../../../lib/dndMath";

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

  const isSpell = selectedDetail.level !== undefined;
  
  // -- CALCUL DES STATS MAGIQUES --
  const spellStats = getSpellStats();

  // -- CALCUL DES STATS D'ARMES --
  let weaponHitBonus = null;
  let isWeapon = false;

  if (!isSpell && selectedDetail.damage) {
    isWeapon = true;
    // On vérifie si c'est une arme de Finesse ou à Distance via les propriétés du JSON de l'API
    const propsString = JSON.stringify(selectedDetail.properties || []).toLowerCase();
    const isFinesse = propsString.includes("finesse");
    const isRanged = propsString.includes("range") || selectedDetail.weapon_range === "Ranged";
    
    let statToUse = stats.str;
    let statName = "FOR";
    
    if (isRanged && !isFinesse) { statToUse = stats.dex; statName = "DEX"; }
    else if (isFinesse) {
      if (stats.dex > stats.str) { statToUse = stats.dex; statName = "DEX"; }
    }
    
    const mod = calculateModifier(statToUse);
    const profBonus = calculateProficiencyBonus(level || 1);
    const totalHit = mod + profBonus; // On suppose que le héros maîtrise son arme
    weaponHitBonus = { total: totalHit >= 0 ? `+${totalHit}` : totalHit, statName };
  }

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className="bg-slate-900 border-2 border-slate-600 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl">×</button>
        
        <h2 className={`text-3xl font-black mb-2 pr-6 ${isSpell ? 'text-purple-500' : 'text-amber-500'}`}>
          {selectedDetail.name}
        </h2>
        
        {/* EN-TÊTE SORT */}
        {isSpell && (
          <div className="flex flex-wrap gap-2 text-xs font-mono text-purple-300 mb-4 bg-purple-900/30 p-2 rounded border border-purple-800/50">
            <span>Niv {selectedDetail.level}</span> • <span>{selectedDetail.casting_time}</span> • <span>{selectedDetail.range}</span>
          </div>
        )}

        {/* EN-TÊTE OBJET/ARME */}
        {!isSpell && selectedDetail.weight !== undefined && (
          <div className="flex flex-wrap gap-2 text-xs font-mono text-amber-300 mb-4 bg-amber-900/30 p-2 rounded border border-amber-800/50">
            <span>Poids: {selectedDetail.weight} lb</span>
          </div>
        )}

        {/* 🔴 NOUVEAU BLOC : LES STATISTIQUES DE COMBAT */}
        {(isSpell || isWeapon) && (
          <div className="flex gap-4 mb-4">
            {isSpell ? (
              <>
                <div className="flex-1 bg-purple-950/50 p-2 rounded border border-purple-800 text-center">
                  <p className="text-[10px] text-purple-400 uppercase font-black">DD Sauvegarde</p>
                  <p className="text-xl font-bold text-white">{spellStats.dc}</p>
                  {selectedDetail.dc?.dc_type?.name && <p className="text-[10px] text-slate-400">Jet de {selectedDetail.dc.dc_type.name}</p>}
                </div>
                <div className="flex-1 bg-purple-950/50 p-2 rounded border border-purple-800 text-center">
                  <p className="text-[10px] text-purple-400 uppercase font-black">Atq Magique</p>
                  <p className="text-xl font-bold text-white">+{spellStats.attack}</p>
                  <p className="text-[10px] text-slate-400">Basé sur {spellStats.attr}</p>
                </div>
              </>
            ) : (
              <>
                <div className="flex-1 bg-amber-950/50 p-2 rounded border border-amber-800 text-center">
                  <p className="text-[10px] text-amber-500 uppercase font-black">Toucher (Attaque)</p>
                  <p className="text-xl font-bold text-white">{weaponHitBonus?.total}</p>
                  <p className="text-[10px] text-slate-400">({weaponHitBonus?.statName} + Maîtrise)</p>
                </div>
                <div className="flex-1 bg-amber-950/50 p-2 rounded border border-amber-800 text-center">
                  <p className="text-[10px] text-amber-500 uppercase font-black">Dégâts</p>
                  <p className="text-xl font-bold text-white">{selectedDetail.damage?.damage_dice || "?"}</p>
                  <p className="text-[10px] text-slate-400">{selectedDetail.damage?.damage_type?.name || "Physique"}</p>
                </div>
              </>
            )}
          </div>
        )}

        <div className="text-slate-300 text-sm max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar space-y-2 mt-4">
          {selectedDetail.description?.map((desc: string, i: number) => <p key={i}>{desc}</p>)}
        </div>
        
        {(activeTab === 'compendium' || activeTab === 'grimoire') && (
          campaign_id ? (
            <p className="mt-6 text-center text-slate-400 text-sm font-bold bg-slate-800 p-3 rounded-xl border border-slate-700">🔒 Seul le Maître du Donjon peut vous distribuer cet élément.</p>
          ) : (
            <button onClick={() => isSpell ? handleAddSpellFromGrimoire(selectedDetail) : handleAddItemFromCompendium(selectedDetail)} className="mt-6 w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg shadow-lg transition-colors">
              {isSpell ? "📝 Préparer ce sort" : "🎒 Ajouter au sac"}
            </button>
          )
        )}
      </div>
    </div>
  );
}