import React from "react";

export default function DMItemDetailModal({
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
  handleMonsterAttack
}: any) {
  if (!selectedDetail) return null;

  const isMonster = selectedDetail.hit_points !== undefined || selectedDetail.is_monster || selectedDetail.challenge_rating !== undefined;
  const inTimeline = selectedDetail.initiative !== undefined; 

  // Sécurités anti-crash
  const formatList = (arr: any) => {
    if (!arr || !Array.isArray(arr) || arr.length === 0) return "Aucun";
    if (typeof arr[0] === "string") return arr.join(", ");
    if (arr[0].name) return arr.map((i: any) => i.name).join(", ");
    return "Aucun";
  };

  const safeArray = (arr: any) => Array.isArray(arr) ? arr : [];
  const hasItems = (arr: any) => Array.isArray(arr) && arr.length > 0;

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 animate-in fade-in" onClick={() => setSelectedDetail(null)}>
      <div className={`bg-slate-900 border-2 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh] ${isMonster ? 'border-red-600' : 'border-purple-600'}`} onClick={e => e.stopPropagation()}>
        <button onClick={() => setSelectedDetail(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white font-black text-xl z-10">×</button>
        
        {isMonster ? (
          <>
            <div className="overflow-y-auto custom-scrollbar pr-2 flex-1">
              <h2 className="text-4xl font-black text-red-500 mb-1">{selectedDetail.name}</h2>
              <p className="text-slate-400 italic mb-4">{selectedDetail.size || "Taille inconnue"} {selectedDetail.type || "Créature"}, {selectedDetail.alignment || "Non aligné"}</p>
              
              <div className="border-y-2 border-red-900/50 py-3 mb-4 space-y-1 text-slate-300">
                <p><strong className="text-red-400">Classe d'Armure (CA) :</strong> {Array.isArray(selectedDetail.armor_class) ? selectedDetail.armor_class[0]?.value : selectedDetail.ac || 10}</p>
                <p><strong className="text-red-400">Points de Vie :</strong> {selectedDetail.hit_points || selectedDetail.max_hp} {selectedDetail.hit_dice ? `(${selectedDetail.hit_dice})` : ''}</p>
                <p><strong className="text-red-400">Vitesse :</strong> {Object.entries(selectedDetail.speed || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</p>
              </div>

              <div className="grid grid-cols-6 gap-2 mb-4 bg-slate-950 p-3 rounded-lg border border-red-900/30 text-center">
                {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(stat => {
                  // Recherche la stat (ex: 'str' ou 'strength')
                  const val = selectedDetail.stats?.[stat.toLowerCase()] || selectedDetail[stat.toLowerCase()] || 10;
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
                {hasItems(selectedDetail.proficiencies) && (
                  <p><strong className="text-red-400">Compétences/Jets :</strong> {selectedDetail.proficiencies.map((p:any) => {
                    if (typeof p === 'string') return p;
                    return `${p.proficiency?.name?.replace('Skill: ', '').replace('Saving Throw: ', '') || "Bonus"} +${p.value}`;
                  }).join(', ')}</p>
                )}
                <p><strong className="text-red-400">Vulnérabilités :</strong> {formatList(selectedDetail.damage_vulnerabilities)}</p>
                <p><strong className="text-red-400">Résistances :</strong> {formatList(selectedDetail.damage_resistances)}</p>
                <p><strong className="text-red-400">Immunités (Dégâts) :</strong> {formatList(selectedDetail.damage_immunities)}</p>
                <p><strong className="text-red-400">Immunités (États) :</strong> {formatList(selectedDetail.condition_immunities)}</p>
                <p><strong className="text-red-400">Sens :</strong> {Object.entries(selectedDetail.senses || {}).map(([k, v]) => `${k} ${v}`).join(", ")}</p>
                <p><strong className="text-red-400">Langues :</strong> {selectedDetail.languages || "Aucune"}</p>
                <p><strong className="text-red-400">Puissance :</strong> CR {selectedDetail.challenge_rating || "?"} ({selectedDetail.xp || 0} XP)</p>
              </div>

              {hasItems(selectedDetail.special_abilities) && (
                <div className="mb-4">
                  <h3 className="text-xl font-bold border-b border-red-900/50 pb-1 mb-2 text-red-500">Capacités Spéciales</h3>
                  {selectedDetail.special_abilities.map((abil: any, idx: number) => (
                    <p key={idx} className="text-sm text-slate-300 mb-2"><strong className="text-slate-100">{abil.name || "Capacité"}.</strong> {abil.desc}</p>
                  ))}
                </div>
              )}

              {hasItems(selectedDetail.actions) && (
                <div className="mb-4">
                  <h3 className="text-xl font-bold border-b border-red-900/50 pb-1 mb-2 text-red-500">Actions</h3>
                  {selectedDetail.actions.map((act: any, idx: number) => (
                    <div key={idx} className="mb-3 bg-slate-800 p-3 rounded-lg border border-slate-700">
                      <div className="flex justify-between items-start mb-1">
                        <strong className="text-slate-100">{act.name || "Action"}</strong>
                        {inTimeline && handleMonsterAttack && (
                          <button onClick={() => handleMonsterAttack(act, selectedDetail)} className="bg-red-700 hover:bg-red-600 text-white text-[10px] px-2 py-1 rounded font-black shadow transition-colors">
                            ATTAQUER CIBLE
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-400">{act.desc}</p>
                    </div>
                  ))}
                </div>
              )}

              {hasItems(selectedDetail.legendary_actions) && (
                <div className="mb-4">
                  <h3 className="text-xl font-bold border-b border-red-900/50 pb-1 mb-2 text-amber-500">Actions Légendaires</h3>
                  {selectedDetail.legendary_actions.map((act: any, idx: number) => (
                    <p key={idx} className="text-sm text-slate-300 mb-2"><strong className="text-slate-100">{act.name}.</strong> {act.desc}</p>
                  ))}
                </div>
              )}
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
            
            {/* LECTURE SÉCURISÉE DE LA DESCRIPTION POUR LE MD */}
            {selectedDetail.description && (
              <div className="text-slate-300 text-sm max-h-[30vh] overflow-y-auto pr-2 custom-scrollbar space-y-2 my-4 bg-slate-950 p-4 rounded-lg border border-slate-800 flex-1">
                {Array.isArray(selectedDetail.description) 
                  ? selectedDetail.description.map((desc: string, i: number) => <p key={i}>{desc}</p>)
                  : typeof selectedDetail.description === 'string' 
                    ? <p>{selectedDetail.description}</p> 
                    : <p className="italic text-slate-500">Aucune description disponible.</p>}
              </div>
            )}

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
          </>
        )}
      </div>
    </div>
  );
}