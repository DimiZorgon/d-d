/**
 * @file DMItemDetailModal.tsx
 * Fenêtre de détails omnipotente pour le MD : visualisation de monstre, distribution de butin.
 */
import React, { useState } from "react";
import { CONDITIONS_DB } from "../../../lib/conditionEngine";
import { getTokenImage } from "../../../lib/tokenUtils";
import { extractRangeInCases, calculateDistance } from "../../../lib/dndMath";
import { supabase } from "../../../lib/supabaseClient";
import { migrateMapState, getActiveMap } from "../../../lib/mapStateUtils";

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
  handleRemoveConditionFromCombatant,
  handleMonsterStatCheck
}: any) {
  const multiMap = migrateMapState(campaign?.map_state);
  const [spawnTargetMapId, setSpawnTargetMapId] = useState<string>(multiMap.active_map_id || '');

  if (!selectedDetail) return null;

  const data = selectedDetail.data || selectedDetail;
  const isMonster = data.hit_points !== undefined || selectedDetail.is_monster || data.challenge_rating !== undefined || selectedDetail.type === 'Monsters';
  const inTimeline = selectedDetail.initiative !== undefined; 

  const tokenUrl = isMonster ? getTokenImage(selectedDetail.name, selectedDetail.id) : null;

  const activeMapModal = getActiveMap(campaign?.map_state);
  const myToken = (activeMapModal?.tokens || []).find((t:any) => t.id === selectedDetail.id);
  const targetToken = (activeMapModal?.tokens || []).find((t:any) => t.id === dmTargetId);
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
    <div data-testid="div-click-dmitemdetailmodal-19" className="fixed inset-0 bg-stone-950/80 z-50 flex items-center justify-center p-4 animate-in fade-in backdrop-blur-sm" onClick={() => setSelectedDetail(null)}>
      <div data-testid="div-click-dmitemdetailmodal-20" className={`bg-stone-900 border-2 rounded-2xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh] ${isMonster ? 'max-w-4xl border-red-900 shadow-[0_0_50px_rgba(153,27,27,0.2)]' : 'max-w-2xl border-amber-900 shadow-[0_0_50px_rgba(180,83,9,0.15)]'}`} onClick={e => e.stopPropagation()}>
        <button data-testid="btn-dmitemdetailmodal-1" onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-stone-500 hover:text-amber-50 font-black text-2xl z-10 transition-colors">×</button>
        
        {isMonster ? (
          <>
            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1 flex flex-col md:flex-row gap-8">
              
              <div className="flex-1">
                <h2 className="text-4xl font-black text-red-700 font-serif mb-1 uppercase tracking-tighter">{selectedDetail.name}</h2>
                <p className="text-stone-400 italic mb-4 font-serif">{data.size || "Taille inconnue"} {data.type || "Créature"}, {data.alignment || "Non aligné"}</p>
                
                {inTimeline && handleMonsterDash && (
                   <div className="mb-6">
                      <button data-testid="btn-dmitemdetailmodal-2" 
                        onClick={() => handleMonsterDash(selectedDetail)} 
                        className="w-full bg-red-900 hover:bg-red-800 text-amber-50 font-black py-3 rounded-xl shadow-lg border border-red-950 transition-all active:scale-95 uppercase tracking-widest text-xs"
                      >
                        💨 SE PRÉCIPITER (Dash) - Vitesse ×2
                      </button>
                   </div>
                )}

                <div className="border-y-2 border-red-900/30 py-4 mb-6 space-y-2 text-stone-300 font-serif">
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Classe d&apos;Armure (CA) :</strong> <span className="text-amber-100 font-sans font-bold">{Array.isArray(data.armor_class) ? data.armor_class[0]?.value : data.ac || 10}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Points de Vie :</strong> <span className="text-amber-100 font-sans font-bold">{selectedDetail.hp !== undefined ? (typeof selectedDetail.hp === 'object' ? selectedDetail.hp.current : selectedDetail.hp) : data.hit_points}</span> {data.hit_dice && <span className="text-stone-500 text-xs italic">({data.hit_dice})</span>}</p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Vitesse :</strong> <span className="text-stone-400 font-sans">{Object.entries(data.speed || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</span></p>
                </div>

                <div className="grid grid-cols-6 gap-2 mb-6 bg-stone-950 p-4 rounded-lg border border-red-900/40 text-center shadow-inner">
                  {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(stat => {
                    const statMap: any = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' };
                    const fullStat = statMap[stat.toLowerCase()];
                    const val = selectedDetail.stats?.[stat.toLowerCase()] || data[fullStat] || 10;
                    const mod = Math.floor((val - 10) / 2);
                    return (
                      <button data-testid="btn-dmitemdetailmodal-3" 
                        key={stat} 
                        onClick={() => handleMonsterStatCheck && handleMonsterStatCheck(selectedDetail, stat)}
                        className="flex flex-col hover:bg-stone-800 rounded p-1 transition-colors"
                        title={`Lancer un jet de ${stat}`}
                      >
                        <span className="text-[10px] font-black text-stone-500 font-serif">{stat}</span>
                        <span className="text-amber-100 font-black font-sans">{val}</span>
                        <span className="text-[10px] text-stone-500 font-bold">{mod >= 0 ? `+${mod}` : mod}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-1 text-sm text-stone-300 mb-6 font-serif">
                  {hasItems(data.proficiencies) && (
                    <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Compétences :</strong> <span className="font-sans text-stone-400">{data.proficiencies.map((p:any) => {
                      if (typeof p === 'string') return p;
                      return `${p.proficiency?.name?.replace('Skill: ', '').replace('Saving Throw: ', '') || "Bonus"} +${p.value}`;
                    }).join(', ')}</span></p>
                  )}
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Vunérabilités :</strong> <span className="font-sans text-stone-400">{formatList(data.damage_vulnerabilities)}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Résistances :</strong> <span className="font-sans text-stone-400">{formatList(data.damage_resistances)}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Immunités (Dgt) :</strong> <span className="font-sans text-stone-400">{formatList(data.damage_immunities)}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Immunités (États) :</strong> <span className="font-sans text-stone-400">{formatList(data.condition_immunities)}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Sens :</strong> <span className="font-sans text-stone-400">{Object.entries(data.senses || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Langues :</strong> <span className="font-sans text-stone-400">{data.languages || "Aucune"}</span></p>
                  <p><strong className="text-red-700 uppercase text-[10px] tracking-widest mr-2">Puissance :</strong> <span className="font-sans text-amber-500 font-bold">CR {data.challenge_rating || "?"} ({data.xp || 0} XP)</span></p>
                </div>

                {hasItems(data.special_abilities) && (
                  <div className="mb-6">
                    <h3 className="text-xl font-black font-serif border-b border-red-900/30 pb-1 mb-3 text-red-700 uppercase tracking-tight">Capacités Spéciales</h3>
                    {data.special_abilities.map((abil: any, idx: number) => (
                      <p key={idx} className="text-sm text-stone-300 mb-3 font-serif leading-relaxed"><strong className="text-amber-100 font-black">{abil.name || "Capacité"}.</strong> {abil.desc}</p>
                    ))}
                  </div>
                )}

                {hasItems(data.actions) && (
                  <div className="mb-6">
                    <h3 className="text-xl font-black font-serif border-b border-red-900/30 pb-1 mb-3 text-red-700 uppercase tracking-tight">Actions</h3>
                    {data.actions.map((act: any, idx: number) => {
                      const maxRange = extractRangeInCases(act.desc);
                      const outOfRange = distanceToTarget !== null && distanceToTarget > maxRange;

                      return (
                        <div key={idx} className={`mb-3 p-4 rounded-lg border transition-all ${outOfRange ? 'bg-stone-950 border-stone-800 opacity-40 grayscale' : 'bg-stone-800 border-stone-700 shadow-md'}`}>
                          <div className="flex justify-between items-start mb-2">
                            <strong className="text-amber-100 font-serif text-lg">{act.name || "Action"}</strong>
                            <div className="flex items-center gap-2">
                              <button data-testid="btn-dmitemdetailmodal-4" onClick={() => shareToChat(act.name, act.desc)} className="text-stone-400 hover:text-amber-50 bg-stone-900 hover:bg-stone-700 p-1.5 rounded transition-colors" title="Partager dans le chat">📢</button>
                              {inTimeline && handleMonsterAttack && (
                                <button data-testid="btn-dmitemdetailmodal-5" 
                                  onClick={() => handleMonsterAttack(selectedDetail, act)} 
                                  disabled={outOfRange}
                                  className={`text-[10px] px-3 py-1.5 rounded font-black shadow transition-all uppercase tracking-widest ${outOfRange ? 'bg-red-950 text-red-700 border border-red-900/50' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50'}`}
                                >
                                  {outOfRange ? `TROP LOIN (${maxRange}c)` : 'ATTAQUER'}
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-sm text-stone-400 font-serif italic leading-relaxed">{act.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {inTimeline && (
                  <div className="mt-8 border-t border-red-900/30 pt-6">
                    <h3 className="text-xs font-black text-red-700 font-serif uppercase tracking-[0.2em] mb-4">États & Altérations</h3>
                    
                    <div className="flex flex-wrap gap-2 mb-4">
                      {(!selectedDetail.active_conditions || selectedDetail.active_conditions.length === 0) ? (
                        <p className="text-xs text-stone-500 italic font-serif">Sain et sauf (aucune condition).</p>
                      ) : (
                        selectedDetail.active_conditions.map((cond: any, idx: number) => (
                          <div key={idx} className="flex items-center gap-2 bg-stone-950 border border-red-900/50 text-red-400 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-inner">
                            {cond.name}
                            <button data-testid="btn-dmitemdetailmodal-6" 
                              onClick={() => handleRemoveConditionFromCombatant(selectedDetail.id, idx)}
                              className="hover:text-amber-50 ml-1 transition-colors"
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex gap-2">
                      <select data-testid="select-dmitemdetailmodal-15" id="dmConditionSelect" className="flex-1 bg-stone-950 border border-stone-800 text-stone-300 text-xs rounded p-2 focus:outline-none focus:border-red-900/50 shadow-inner">
                        <option value="">-- Infliger un état --</option>
                        {Object.values(CONDITIONS_DB).map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                      <button data-testid="btn-dmitemdetailmodal-7" 
                        onClick={() => {
                          const select = document.getElementById('dmConditionSelect') as HTMLSelectElement;
                          if (select.value) {
                            handleAddConditionToCombatant(selectedDetail.id, select.value);
                            select.value = "";
                          }
                        }}
                        className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 text-[10px] font-black px-4 py-2 rounded transition-all shadow-md uppercase tracking-widest"
                      >
                        OK
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="w-full md:w-1/3 flex flex-col items-center shrink-0 mb-6 md:mb-0">
                <div className="w-48 h-48 md:w-full md:h-auto aspect-square rounded-2xl bg-stone-950 border-4 border-red-900/40 flex items-center justify-center overflow-hidden shadow-[0_0_50px_rgba(153,27,27,0.2)] sticky top-0">
                  {tokenUrl ? (
                    <img 
                       src={tokenUrl} 
                       className="w-full h-full object-cover grayscale-[0.3] hover:grayscale-0 hover:scale-105 transition-all duration-700" 
                       alt={selectedDetail.name} 
                    />
                  ) : (
                    <span className="text-8xl">👹</span>
                  )}
                </div>
              </div>

            </div>

            {!inTimeline && (
              <div className="border-t border-stone-800 pt-6 mt-6 shrink-0">
                 <label className="block text-[10px] font-black text-stone-500 font-serif uppercase tracking-[0.2em] mb-2">Carte cible :</label>
                 <select data-testid="select-dmitemdetailmodal-16"
                   value={spawnTargetMapId}
                   onChange={e => setSpawnTargetMapId(e.target.value)}
                   className="w-full bg-stone-800 border border-stone-700 rounded p-3 mb-4 text-sm text-amber-50 focus:outline-none focus:border-red-900/50 shadow-md"
                 >
                   {multiMap.maps.map(m => (
                     <option key={m.id} value={m.id}>🗺️ {m.name}{m.id === multiMap.active_map_id ? ' (Active)' : ''}</option>
                   ))}
                 </select>
                 <button data-testid="btn-dmitemdetailmodal-8" onClick={() => handleSpawnMonster(selectedDetail, spawnTargetMapId)} className="w-full bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl shadow-2xl transition-all active:scale-95 uppercase tracking-widest text-xs">
                   👹 AJOUTER SUR CETTE CARTE
                 </button>
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="text-3xl font-black font-serif mb-2 text-amber-600 pr-6 uppercase tracking-tight">{selectedDetail.name}</h2>
            
            {descArray && (
              <div className="text-stone-300 text-sm font-serif leading-relaxed max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar space-y-3 mt-4 bg-stone-950/40 p-4 rounded-lg border border-stone-800/50 shadow-inner">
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
            )}

            {inTimeline && (
                <div className="mt-6 border-t border-amber-900/30 pt-6 mb-6">
                  <h3 className="text-xs font-black text-amber-600 font-serif uppercase tracking-[0.2em] mb-4">États du Joueur</h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {(!selectedDetail.active_conditions || selectedDetail.active_conditions.length === 0) ? (
                      <p className="text-xs text-stone-500 italic font-serif">Aucune condition.</p>
                    ) : (
                      selectedDetail.active_conditions.map((cond: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-2 bg-stone-950 border border-amber-900/50 text-amber-500 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-inner">
                          {cond.name}
                          <button data-testid="btn-dmitemdetailmodal-9" onClick={() => handleRemoveConditionFromCombatant(selectedDetail.id, idx)} className="hover:text-amber-50 ml-1 transition-colors">×</button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <select data-testid="select-dmitemdetailmodal-17" id="dmPlayerConditionSelect" className="flex-1 bg-stone-950 border border-stone-800 text-stone-300 text-xs rounded p-2 focus:outline-none focus:border-amber-900/50 shadow-inner">
                      <option value="">-- Infliger un état --</option>
                      {Object.values(CONDITIONS_DB).map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button data-testid="btn-dmitemdetailmodal-10" 
                      onClick={() => {
                        const select = document.getElementById('dmPlayerConditionSelect') as HTMLSelectElement;
                        if (select.value) { handleAddConditionToCombatant(selectedDetail.id, select.value); select.value = ""; }
                      }}
                      className="bg-amber-700 border border-amber-900 hover:bg-amber-600 text-amber-50 text-[10px] font-black px-4 py-2 rounded transition-all shadow-md uppercase tracking-widest"
                    >
                      OK
                    </button>
                  </div>
                </div>
            )}

            {!inTimeline && (
              <div className="border-t border-stone-800 pt-6 shrink-0">
                  <div className="flex gap-2 mb-4 bg-stone-950 p-1.5 rounded-lg border border-stone-800 shadow-inner">
                    <button data-testid="btn-dmitemdetailmodal-11" onClick={() => setTransactionMode('give')} className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded transition-all ${transactionMode === 'give' ? 'bg-red-900 text-amber-50 shadow-md' : 'text-stone-500 hover:text-stone-400'}`}>DONNER</button>
                    <button data-testid="btn-dmitemdetailmodal-12" onClick={() => setTransactionMode('sell')} className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded transition-all ${transactionMode === 'sell' ? 'bg-amber-700 text-amber-50 shadow-md' : 'text-stone-500 hover:text-stone-400'}`}>VENDRE</button>
                  </div>

                  <label className="block text-[10px] font-black text-stone-500 font-serif uppercase tracking-[0.2em] mb-2">Destinataire :</label>
                  <select data-testid="select-dmitemdetailmodal-18" value={targetPlayerId} onChange={e => setTargetPlayerId(e.target.value)} className="w-full bg-stone-800 border border-stone-700 rounded p-3 mb-4 text-sm text-amber-50 focus:outline-none focus:border-amber-900/50 shadow-md">
                    <option value="stash">📦 Coffre de Groupe</option>
                    {characters.map((c: any) => <option key={c.id} value={c.id}>👤 {c.name}</option>)}
                  </select>

                  {transactionMode === 'sell' && targetPlayerId !== 'stash' && (
                    <div className="mb-6 animate-in slide-in-from-top-2">
                      <label className="block text-[10px] font-black text-amber-600 font-serif uppercase tracking-[0.2em] mb-2">Prix de vente (po) :</label>
                      <input data-testid="input-dmitemdetailmodal-14" type="number" value={customPrice} onChange={e => setCustomPrice(Number(e.target.value))} className="w-full bg-stone-950 border border-stone-800 rounded p-3 text-amber-100 font-mono focus:outline-none focus:border-amber-900/50 shadow-inner" />
                    </div>
                  )}

                  <button data-testid="btn-dmitemdetailmodal-13" onClick={() => handleDistributeLoot(selectedDetail)} className={`w-full font-black py-4 rounded-xl transition-all text-amber-50 shadow-xl uppercase tracking-widest text-xs active:scale-95 ${transactionMode === 'sell' ? 'bg-amber-700 border border-amber-900 hover:bg-amber-600' : 'bg-red-900 border border-red-950 hover:bg-red-800'}`}>
                    {transactionMode === 'sell' ? `🔨 VENDRE (${customPrice} po)` : '🎁 OFFRIR CET OBJET'}
                  </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}