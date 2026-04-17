/**
 * @file DMItemDetailModal.tsx
 * Fenêtre de détails omnipotente pour le MD : visualisation de monstre, distribution de butin.
 */
import React, { useState } from "react";
import { CONDITIONS_DB } from "../../../lib/conditionEngine";
import { getTokenImage } from "../../../lib/tokenUtils";
import { extractRangeInCases, calculateDistance } from "../../../lib/dndMath";
import { supabase } from "../../../lib/supabaseClient";

/**
 * Modale de contrôle des entités (Monstre, Objets) spécifique au MD.
 * Permet de manipuler la timeline, d'inspecter ou d'invoquer, et de distribuer des récompenses.
 *
 * @param props.campaign - La campagne de jeu actuelle.
 * @param props.dmTargetId - L'ID de l'entité sélectionnée.
 * @param props.handleMonsterDash - Action déclenchant la course du monstre sélectionné.
 * @param props.selectedDetail - Objet ou Monstre actuellement affiché en détail.
 * @param props.setSelectedDetail - Callback pour fermer la popup.
 * @param props.handleSpawnMonster - Action pour instancier le monstre depuis le compendium vers la grille de combat.
 * @param props.handleDistributeLoot - Action distribuant de l'or/xp aux joueurs.
 * @param props.transactionMode - Mode d'interface pour l'échange financier ("give", "take").
 * @param props.setTransactionMode - Bascule du mode de transaction monétaire.
 * @param props.customLootAmount - Champ textuel de création d'or à la volée.
 * @param props.setCustomLootAmount - Setter de transaction.
 * @param props.customLootName - Nom de l'objet ou monnaie échangé.
 * @param props.setCustomLootName - Setter du nom de récompense.
 * @param props.playersLootDistLog - Journal de texte pour tracer la distribution.
 * @param props.setPlayersLootDistLog - Setter du journal interne.
 * @param props.handleForceCondition - Action appliquant un état (poison, peur) de force sans jet de sauvegarde.
 * @returns Modale de MD.
 */
export default function DMItemDetailModal({
  campaign,
  dmTargetId,
  handleMonsterDash,
  selectedDetail,
  setSelectedDetail,
  handleSpawnMonster,
  handleDistributeLoot,
  transactionMode,
  setTransactionMode,
  customPrice,
  setCustomPrice,
  targetPlayerId,
  setTargetPlayerId,
  characters,
  handleMonsterAttack,
  handleAddConditionToCombatant,
  handleRemoveConditionFromCombatant
}: any) {
  if (!selectedDetail) return null;

  const data = selectedDetail.data || selectedDetail;
  const isMonster = data.hit_points !== undefined || selectedDetail.is_monster || data.challenge_rating !== undefined || selectedDetail.type === 'Monsters';
  const inTimeline = selectedDetail.initiative !== undefined; 

  const tokenUrl = isMonster ? getTokenImage(selectedDetail.name, selectedDetail.id) : null;

  const myToken = campaign?.map_state?.tokens?.find((t:any) => t.id === selectedDetail.id);
  const targetToken = campaign?.map_state?.tokens?.find((t:any) => t.id === dmTargetId);
  const distanceToTarget = calculateDistance(myToken, targetToken);

  const formatList = (arr: any) => {
    if (!arr || !Array.isArray(arr) || arr.length === 0) return "Aucun";
    if (typeof arr[0] === "string") return arr.join(", ");
    if (arr[0].name) return arr.map((i: any) => i.name).join(", ");
    return "Aucun";
  };

  const hasItems = (arr: any) => Array.isArray(arr) && arr.length > 0;

  const descArray = data.desc || data.description || [];

  const shareToChat = async (actionName: string, descText: string) => {
    if (!campaign?.id) return;
    const cleanDesc = descText.length > 200 ? descText.substring(0, 200) + '...' : descText;
    const msg = `📢 **${selectedDetail.name}** partage les informations de : **💥 ${actionName}**\n*« ${cleanDesc} »*`;
    await supabase.from('campaign_logs').insert({ campaign_id: campaign.id, message: msg });
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className={`bg-slate-900 border-2 rounded-2xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh] ${isMonster ? 'max-w-4xl border-red-600' : 'max-w-2xl border-purple-600'}`} onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl z-10">×</button>
        
        {isMonster ? (
          <>
            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 flex flex-col md:flex-row gap-8">
              
              <div className="flex-1">
                <h2 className="text-4xl font-black text-red-500 mb-1">{selectedDetail.name}</h2>
                <p className="text-slate-400 italic mb-4">{data.size || "Taille inconnue"} {data.type || "Créature"}, {data.alignment || "Non aligné"}</p>
                
                {inTimeline && handleMonsterDash && (
                   <div className="mb-6">
                     <button 
                       onClick={() => handleMonsterDash(selectedDetail)} 
                       className="w-full bg-sky-700 hover:bg-sky-600 text-white font-black py-3 rounded-lg shadow-lg border border-sky-500 transition-all active:scale-95"
                     >
                       💨 SE PRÉCIPITER (Dash) - Doubler Vitesse
                     </button>
                   </div>
                )}

                <div className="border-y-2 border-red-900/50 py-3 mb-4 space-y-1 text-slate-300">
                  <p><strong className="text-red-400">Classe d'Armure (CA) :</strong> {Array.isArray(data.armor_class) ? data.armor_class[0]?.value : data.ac || 10}</p>
                  <p><strong className="text-red-400">Points de Vie :</strong> {selectedDetail.hp !== undefined ? (typeof selectedDetail.hp === 'object' ? selectedDetail.hp.current : selectedDetail.hp) : data.hit_points} {data.hit_dice ? `(${data.hit_dice})` : ''}</p>
                  <p><strong className="text-red-400">Vitesse :</strong> {Object.entries(data.speed || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</p>
                </div>

                <div className="grid grid-cols-6 gap-2 mb-4 bg-slate-950 p-3 rounded-lg border border-red-900/30 text-center">
                  {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(stat => {
                    const statMap: any = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
                    const fullStat = statMap[stat.toLowerCase()];
                    const val = selectedDetail.stats?.[stat.toLowerCase()] || data[fullStat] || 10;
                    const mod = Math.floor((val - 10) / 2);
                    return (
                      <div key={stat} className="flex flex-col">
                        <span className="text-[10px] font-bold text-slate-500">{stat}</span>
                        <span className="text-white font-black">{val}</span>
                        <span className="text-[10px] text-slate-400">{mod >= 0 ? `+${mod}` : mod}</span>
                      </div>
                    )
                  })}
                </div>

                <div className="space-y-1 text-sm text-slate-300 mb-6">
                  {hasItems(data.proficiencies) && (
                    <p><strong className="text-red-400">Compétences/Jets :</strong> {data.proficiencies.map((p:any) => {
                      if (typeof p === 'string') return p;
                      return `${p.proficiency?.name?.replace('Skill: ', '').replace('Saving Throw: ', '') || "Bonus"} +${p.value}`;
                    }).join(', ')}</p>
                  )}
                  <p><strong className="text-red-400">Vulnérabilités :</strong> {formatList(data.damage_vulnerabilities)}</p>
                  <p><strong className="text-red-400">Résistances :</strong> {formatList(data.damage_resistances)}</p>
                  <p><strong className="text-red-400">Immunités (Dégâts) :</strong> {formatList(data.damage_immunities)}</p>
                  <p><strong className="text-red-400">Immunités (États) :</strong> {formatList(data.condition_immunities)}</p>
                  <p><strong className="text-red-400">Sens :</strong> {Object.entries(data.senses || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</p>
                  <p><strong className="text-red-400">Langues :</strong> {data.languages || "Aucune"}</p>
                  <p><strong className="text-red-400">Puissance :</strong> CR {data.challenge_rating || "?"} ({data.xp || 0} XP)</p>
                </div>

                {hasItems(data.special_abilities) && (
                  <div className="mb-4">
                    <h3 className="text-xl font-bold border-b border-red-900/50 pb-1 mb-2 text-red-500">Capacités Spéciales</h3>
                    {data.special_abilities.map((abil: any, idx: number) => (
                      <p key={idx} className="text-sm text-slate-300 mb-2"><strong className="text-slate-100">{abil.name || "Capacité"}.</strong> {abil.desc}</p>
                    ))}
                  </div>
                )}

                {hasItems(data.actions) && (
                  <div className="mb-4">
                    <h3 className="text-xl font-bold border-b border-red-900/50 pb-1 mb-2 text-red-500">Actions</h3>
                    {data.actions.map((act: any, idx: number) => {
                      const maxRange = extractRangeInCases(act.desc);
                      const outOfRange = distanceToTarget !== null && distanceToTarget > maxRange;

                      return (
                        <div key={idx} className={`mb-3 p-3 rounded-lg border ${outOfRange ? 'bg-slate-900 border-slate-800 opacity-60' : 'bg-slate-800 border-slate-700'}`}>
                          <div className="flex justify-between items-start mb-1">
                            <strong className="text-slate-100">{act.name || "Action"}</strong>
                            <div className="flex items-center gap-2">
                              <button onClick={() => shareToChat(act.name, act.desc)} className="text-slate-400 hover:text-white bg-slate-700 hover:bg-slate-600 p-1 rounded" title="Partager les infos dans le chat">📢</button>
                              {inTimeline && handleMonsterAttack && (
                                <button 
                                  onClick={() => handleMonsterAttack(act, selectedDetail)} 
                                  disabled={outOfRange}
                                  className={`text-[10px] px-2 py-1 rounded font-black shadow transition-colors ${outOfRange ? 'bg-red-950 text-red-500 cursor-not-allowed border border-red-900' : 'bg-red-700 hover:bg-red-600 text-white'}`}
                                >
                                  {outOfRange ? `TROP LOIN (${maxRange}c)` : 'ATTAQUER CIBLE'}
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-sm text-slate-400">{act.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {inTimeline && (
                  <div className="mt-6 border-t border-red-900/30 pt-4">
                    <h3 className="text-sm font-black text-red-400 uppercase mb-3">États & Altérations</h3>
                    
                    <div className="flex flex-wrap gap-2 mb-4">
                      {(!selectedDetail.active_conditions || selectedDetail.active_conditions.length === 0) ? (
                        <p className="text-xs text-slate-500 italic">Sain et sauf (aucune condition).</p>
                      ) : (
                        selectedDetail.active_conditions.map((cond: any, idx: number) => (
                          <div key={idx} className="flex items-center gap-1 bg-red-950 border border-red-500 text-red-200 px-2 py-1 rounded text-[10px] font-bold">
                            {cond.name}
                            <button 
                              onClick={() => handleRemoveConditionFromCombatant(selectedDetail.id, idx)}
                              className="hover:text-white ml-1"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex gap-2">
                      <select id="dmConditionSelect" className="flex-1 bg-slate-950 border border-slate-700 text-slate-300 text-xs rounded p-2 focus:outline-none focus:border-red-500">
                        <option value="">-- Infliger un état --</option>
                        {Object.values(CONDITIONS_DB).map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <button 
                        onClick={() => {
                          const select = document.getElementById('dmConditionSelect') as HTMLSelectElement;
                          if (select.value) {
                            handleAddConditionToCombatant(selectedDetail.id, select.value);
                            select.value = "";
                          }
                        }}
                        className="bg-red-700 hover:bg-red-600 text-white text-[10px] font-black px-3 py-1 rounded transition-colors"
                      >
                        OK
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="w-full md:w-1/3 flex flex-col items-center shrink-0 mb-6 md:mb-0">
                <div className="w-48 h-48 md:w-full md:h-auto aspect-square rounded-2xl bg-slate-950 border-4 border-red-900/50 flex items-center justify-center overflow-hidden shadow-[0_0_30px_rgba(220,38,38,0.15)] sticky top-0">
                  {tokenUrl ? (
                    <img 
                      src={tokenUrl} 
                      className="w-full h-full object-cover hover:scale-110 transition-transform duration-700" 
                      alt={selectedDetail.name} 
                    />
                  ) : (
                    <span className="text-8xl">👹</span>
                  )}
                </div>
              </div>

            </div>

            {!inTimeline && (
              <div className="border-t border-slate-700 pt-4 mt-4 shrink-0">
                 <button onClick={() => handleSpawnMonster(selectedDetail)} className="w-full bg-red-700 hover:bg-red-600 text-white font-black py-3 rounded-lg shadow-lg transition-colors">
                   👹 AJOUTER À LA TIMELINE
                 </button>
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="text-3xl font-black mb-2 text-purple-500 pr-6">{selectedDetail.name}</h2>
            
            {descArray && (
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
            )}

            {inTimeline && (
                <div className="mt-4 border-t border-purple-900/30 pt-4 mb-4">
                  <h3 className="text-sm font-black text-purple-400 uppercase mb-3">États du Joueur</h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {(!selectedDetail.active_conditions || selectedDetail.active_conditions.length === 0) ? (
                      <p className="text-xs text-slate-500 italic">Aucune condition.</p>
                    ) : (
                      selectedDetail.active_conditions.map((cond: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-1 bg-purple-950 border border-purple-500 text-purple-200 px-2 py-1 rounded text-[10px] font-bold">
                          {cond.name}
                          <button onClick={() => handleRemoveConditionFromCombatant(selectedDetail.id, idx)} className="hover:text-white ml-1">×</button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <select id="dmPlayerConditionSelect" className="flex-1 bg-slate-950 border border-slate-700 text-slate-300 text-xs rounded p-2 focus:outline-none focus:border-purple-500">
                      <option value="">-- Infliger un état --</option>
                      {Object.values(CONDITIONS_DB).map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button 
                      onClick={() => {
                        const select = document.getElementById('dmPlayerConditionSelect') as HTMLSelectElement;
                        if (select.value) { handleAddConditionToCombatant(selectedDetail.id, select.value); select.value = ""; }
                      }}
                      className="bg-purple-700 hover:bg-purple-600 text-white text-[10px] font-black px-3 py-1 rounded transition-colors"
                    >
                      OK
                    </button>
                  </div>
                </div>
            )}

            {!inTimeline && (
              <div className="border-t border-slate-700 pt-4 shrink-0">
                  <div className="flex gap-2 mb-4 bg-slate-950 p-1 rounded-lg">
                    <button onClick={() => setTransactionMode('give')} className={`flex-1 py-2 text-xs font-bold rounded ${transactionMode === 'give' ? 'bg-purple-600 text-white' : 'text-slate-500'}`}>DONNER</button>
                    <button onClick={() => setTransactionMode('sell')} className={`flex-1 py-2 text-xs font-bold rounded ${transactionMode === 'sell' ? 'bg-yellow-600 text-white' : 'text-slate-500'}`}>VENDRE</button>
                  </div>

                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Destinataire :</label>
                  <select value={targetPlayerId} onChange={e => setTargetPlayerId(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded p-2 mb-3 text-sm text-white">
                    <option value="stash">📦 Coffre de Groupe</option>
                    {characters.map((c: any) => <option key={c.id} value={c.id}>👤 {c.name}</option>)}
                  </select>

                  {transactionMode === 'sell' && targetPlayerId !== 'stash' && (
                    <div className="mb-4 animate-in slide-in-from-top-2">
                      <label className="block text-[10px] font-bold text-yellow-600 uppercase mb-1">Prix de vente (po) :</label>
                      <input type="number" value={customPrice} onChange={e => setCustomPrice(Number(e.target.value))} className="w-full bg-yellow-900/20 border border-yellow-700/50 rounded p-2 text-white font-mono focus:outline-none focus:border-yellow-500" />
                    </div>
                  )}

                  <button onClick={() => handleDistributeLoot(selectedDetail)} className={`w-full font-black py-3 rounded-lg transition-colors text-white shadow-lg ${transactionMode === 'sell' ? 'bg-yellow-600 hover:bg-yellow-500' : 'bg-purple-600 hover:bg-purple-500'}`}>
                    {transactionMode === 'sell' ? `VENDRE (${customPrice} po)` : 'DONNER'}
                  </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}