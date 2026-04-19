import MapExplorer from "./MapExplorer";
/**
 * @file TabCampaign.tsx
 * L'écran par défaut du Maître de jeu (Contrôle d'initiative, Changement de Carte).
 */
import React, { useState } from "react";
import DMTimeline from "./DMTimeline";
import MapTab from "./MapTab";
import { supabase } from "../../../lib/supabaseClient";

/**
 * Vue tableau de bord du MD pour gérer l'action du monde (Carte et Combat).
 *
 * @param props.campaign - Le socket / document central du jeu.
 * @param props.characters - Les joueurs sur la grille de jeu.
 * @param props.toggleCombat - Déclenche ou arrête l'interface d'affrontement (initiative).
 * @param props.isActionPending - Statut de mutation DB en cours (ex: chargement).
 * @param props.dmTargetId - Identifiant que le MD verrouille.
 * @param props.setDmTargetId - Setter cible MD.
 * @param props.nextTurn - Avance le tour du timeline actif.
 * @param props.updateMonsterHp - Application de dégâts directs côté MD sur un monstre.
 * @param props.removeMonster - Supprime le token monstre sélectionné.
 * @param props.toggleMonsterVisibility - Change l'état `is_hidden` pour les joueurs.
 * @param props.handleMonsterAttack - Commande MD lançant un jet de dé ennemi vers cible joueur.
 * @param props.openMonsterDetail - Action inspectant le bloc statistique.
 * @param props.aoeRequest - Structure d'action de zone de sorts lancée.
 * @param props.setAoeRequest - Bascule la demande de sort de zone.
 * @returns Onglet principal Campagne MD.
 */
export default function TabCampaign({
  campaign, characters, toggleCombat, isActionPending, dmTargetId,
  setDmTargetId, nextTurn, updateMonsterHp, removeMonster,
  toggleMonsterVisibility, handleMonsterAttack, openMonsterDetail,
  aoeRequest, setAoeRequest, setCombatantHp
}: any) {
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);

  const handleChangeMap = async (selectedMap: any) => {
    await supabase
      .from("campaigns")
      .update({ map_state: { imageUrl: selectedMap.url, gridX: selectedMap.gridX, gridY: selectedMap.gridY, tokens: [] } })
      .eq("id", campaign.id);

    setIsExplorerOpen(false);
  };

  return (
    <div className="animate-in fade-in relative">
      <header className="mb-8">
        <h1 className="text-5xl font-black text-white mb-2">{campaign?.name}</h1>
        <div className="flex items-center gap-6">
          <span className="text-purple-400 font-mono text-xl tracking-tighter">CODE: {campaign?.join_code}</span>
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full border ${campaign?.in_combat ? 'bg-red-900/20 border-red-500 text-red-500' : 'bg-green-900/20 border-green-500 text-green-500'}`}>
            <span className="text-xs font-bold uppercase">{campaign?.in_combat ? 'En Combat' : 'Exploration'}</span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-8">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="flex justify-between items-center mb-6 border-b border-slate-800 pb-4">
            <h3 className="text-xl font-bold text-purple-400">Contrôles du Maître du Donjon</h3>

            <div className="flex gap-4">
              {/* --- LE BOUTON CHANGER DE CARTE EST LÀ --- */}
              <button
                onClick={() => setIsExplorerOpen(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-lg font-black shadow-lg transition-all active:scale-95"
              >
                🗺️ CHANGER LA CARTE
              </button>

              <button
                onClick={toggleCombat}
                disabled={isActionPending}
                className={`px-6 py-2 rounded-lg font-black tracking-widest shadow-lg transition-colors ${campaign?.in_combat ? 'bg-slate-800 hover:bg-slate-700 text-red-500' : 'bg-red-700 hover:bg-red-600 text-white'}`}
              >
                {campaign?.in_combat ? '⏹️ TERMINER COMBAT' : '⚔️ LANCER COMBAT'}
              </button>
            </div>
          </div>

          {campaign?.in_combat && (
            <div className="mb-8">
              <DMTimeline
                campaign={campaign} dmTargetId={dmTargetId} setDmTargetId={setDmTargetId}
                nextTurn={nextTurn} updateMonsterHp={updateMonsterHp} setCombatantHp={setCombatantHp} removeMonster={removeMonster}
                toggleMonsterVisibility={toggleMonsterVisibility} handleMonsterAttack={handleMonsterAttack}
                openMonsterDetail={openMonsterDetail}
              />
            </div>
          )}

          <div className="h-[600px] mb-8 relative rounded-xl overflow-hidden border border-slate-700 shadow-2xl">
            <MapTab campaign={campaign} id={campaign?.id} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />
          </div>

          <div>
            <h3 className="text-lg font-bold text-red-400 mb-2 flex items-center gap-2">
              <span>👹</span> <span>Monstres préparés</span>
            </h3>
            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
              {(!campaign?.combat_state?.combatants || campaign.combat_state.combatants.filter((c: any) => c.is_monster).length === 0) && (
                <p className="italic text-slate-600 text-sm">Aucun monstre en attente...</p>
              )}
              {campaign?.combat_state?.combatants?.filter((c: any) => c.is_monster).map((m: any) => {
                const displayHp = typeof m.hp === 'object' ? (m.hp?.current || 0) : (m.hp ?? "?");
                return (
                  <div key={m.id} className="flex justify-between items-center bg-slate-800 p-2 rounded border border-slate-700">
                    <div className="flex items-center gap-2 cursor-pointer hover:underline" onClick={() => openMonsterDetail(m)}>
                      <p className="font-bold text-orange-400 text-sm">{m.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">PV: {displayHp}/{m.max_hp} • CA: {m.ac}</p>
                    </div>
                    {!campaign?.in_combat && (
                      <div className="flex gap-3 items-center">
                        <button onClick={() => toggleMonsterVisibility(m.id)} className="text-slate-400 hover:text-white text-lg">
                          {m.is_hidden ? '🙈' : '👁️'}
                        </button>
                        <button onClick={() => removeMonster(m.id)} className="text-red-500 hover:text-white font-black text-xl px-2">×</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* --- LE MODAL DE L'EXPLORATEUR --- */}
      {isExplorerOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-6xl max-h-[90vh]">
            <MapExplorer onSelectMap={handleChangeMap} onCancel={() => setIsExplorerOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}