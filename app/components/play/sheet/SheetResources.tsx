/**
 * @file SheetResources.tsx
 * Gestion de la Santé, des Dés de vie et des Ressources de Classe.
 */
import React, { useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import ResourceModal from "./ResourceModal";
import { calculateModifier } from "../../../../lib/dndMath";
import { RESOURCE_TO_CONDITION, CONDITIONS_DB, filterActiveConditions } from "../../../../lib/conditionEngine";

export default function SheetResources({
  characterStore,
  campaign,
  campaign_id,
  isMyTurn,
  currentRound,
  roll3DDice,
  addDiceLog,
  setHasAttacked
}: any) {
  const {
    name, level, hp, hitDice, stats, resources, useResource, shortRest, longRest, id
  } = characterStore;

  const safeStats = stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const [activeModalResource, setActiveModalResource] = useState<any>(null);

  const handleComplexResourceConfirm = async (actionData: any) => {
    if (!activeModalResource) return;
    const res = activeModalResource;
    const { points, actionChoice, targetId } = actionData;
    
    // 1. Consommer la ressource dans le store
    await useResource(res.id, points);
    
    let logAddon = "";
    
    // 2. Appliquer les effets mécaniques spécifiques
    if (res.id === "ki") {
       if (actionChoice === "flurry") {
         logAddon = `\n👊 **Déluge de coups** : 2 attaques à mains nues en action bonus !`;
         if (setHasAttacked) setHasAttacked(false);
       } else if (actionChoice === "patient_defense") {
         logAddon = `\n🛡️ **Défense patiente** : Esquive en action bonus !`;
         const def = CONDITIONS_DB["dodging"];
         const newCondition = { id: def.id, name: def.name, startRound: campaign.combat_state.round || 1, durationRounds: def.duration };
         const updated = [...(characterStore.conditions || []), newCondition];
         characterStore.setState({ conditions: updated });
         if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
       } else if (actionChoice === "step_of_the_wind") {
         logAddon = `\n💨 **Déplacement aérien** : Désengagement/Fonce en action bonus, saut x2 !`;
         const def = CONDITIONS_DB["dashing"];
         const newCondition = { id: def.id, name: def.name, startRound: campaign.combat_state.round || 1, durationRounds: def.duration };
         const updated = [...(characterStore.conditions || []), newCondition];
         characterStore.setState({ conditions: updated });
         if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
       }
    } else if (res.id === "lay_on_hands") {
       if (targetId) {
         if (targetId === id) {
            characterStore.heal(points);
            const newHp = Math.min(hp.max, (hp.current || 0) + points);
            await supabase.from('characters').update({ hp: { ...hp, current: newHp } }).eq('id', id);
            logAddon = `\n💖 **Imposition des mains** : Soigne ${points} PV sur lui-même !`;
         } else {
            const { data } = await supabase.from('characters').select('hp').eq('id', targetId).single();
            if (data) {
               const newHp = Math.min(data.hp.max, data.hp.current + points);
               await supabase.from('characters').update({ hp: { ...data.hp, current: newHp } }).eq('id', targetId);
            }
            logAddon = `\n💖 **Imposition des mains** : Dépense ${points} points pour soigner une cible !`;
         }
       }
    } else if (res.id === "bardic_inspiration") {
       logAddon = `\n🎵 **Inspiration bardique** donnée à un allié !`;
    } else if (res.id === "sorcery_points") {
       if (actionChoice === "create_slot") {
          const slotLvl = points; // points correspond ici au niveau de slot créé
          const costMap: Record<number, number> = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };
          const cost = costMap[slotLvl] || 0;
          
          const slots = characterStore.spellSlots;
          if (res.current >= cost) {
             const newSlots = { ...slots, [slotLvl]: { ...slots[slotLvl], current: Math.min(slots[slotLvl].max, (slots[slotLvl]?.current || 0) + 1) } };
             characterStore.setState({ spellSlots: newSlots });
             if (id) await supabase.from('characters').update({ spell_slots: newSlots }).eq('id', id);
             logAddon = `\n✨ **Conversion** : Création d'un emplacement de sort de Niveau ${slotLvl} (Coût : ${cost} pts) !`;
          }
       } else if (actionChoice === "metamagic") {
          logAddon = `\n🌀 **Métamagie** : Applique un effet de métamagie au sort !`;
       }
    }

    // 3. Envoyer le log détaillé
    addDiceLog(`⚡ utilise : **${res.name}** (${points} pts). ${res.description || ''}${logAddon}`);
    
    // 4. Fermer la modale
    setActiveModalResource(null);
  };

  return (
    <div>
      {/* RESSOURCES DE CLASSE */}
      {resources && resources.length > 0 && (
        <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {resources.map((res: any) => (
            <div key={res.id} className="bg-stone-950 p-3 rounded-lg border border-amber-900/30 shadow-inner flex justify-between items-center">
              <div>
                <p className="text-[10px] text-amber-500 font-bold uppercase mb-1">Recharge : Repos {res.recharge === 'short' ? 'Court/Long' : 'Long'}</p>
                <span className="text-sm font-bold text-stone-300">{res.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-amber-100 font-mono text-xl">{res.current} <span className="text-stone-500 text-sm">/ {res.max}</span></span>
                <button
                  onClick={async () => {
                    const complexResources = ["ki", "lay_on_hands", "sorcery_points", "bardic_inspiration", "wild_shape"];
                    if (complexResources.includes(res.id)) {
                      setActiveModalResource(res);
                      return;
                    }
                    
                    // 1. Appel useResource
                    await useResource(res.id);
                    
                    let logAddon = "";
                    let customActionLog = "";
                    
                    // 2. Effets mécaniques spécifiques des ressources
                    if (res.id === "second_wind") {
                      const rollVal = await roll3DDice("1d10");
                      const healAmount = rollVal + level;
                      characterStore.heal(healAmount);
                      if (id) {
                        const newHp = Math.min(hp.max, (hp.current || 0) + healAmount);
                        await supabase.from('characters').update({ hp: { ...hp, current: newHp } }).eq('id', id);
                      }
                      customActionLog = `\n💖 **Second Souffle** : 1d10 (${rollVal}) + ${level} = **${healAmount} PV** récupérés !`;
                    } else if (res.id === "action_surge") {
                      if (setHasAttacked) setHasAttacked(false);
                      customActionLog = `\n🔥 **Sursaut d'action** : Vous regagnez votre action ce tour !`;
                    } else if (res.id === "rage") {
                      customActionLog = `\n💢 **Rage** : Avantage FOR, Résistance aux dégâts physiques.`;
                    } else if (res.id.includes("cunning_action")) {
                      customActionLog = `\n👣 **Action rusée** : Utilisée en action bonus.`;
                    }

                    // 3. Application des conditions automatiques
                    const conditionId = RESOURCE_TO_CONDITION[res.id];
                    if (conditionId && campaign?.in_combat) {
                      const def = CONDITIONS_DB[conditionId];
                      const newCondition = { id: def.id, name: def.name, startRound: campaign.combat_state.round || 1, durationRounds: def.duration };
                      const currentConditions = characterStore.conditions || [];
                      const activeConds = filterActiveConditions(currentConditions, campaign.combat_state.round || 1);
                      if (!activeConds.some(c => c.id === conditionId)) {
                        const updated = [...activeConds, newCondition];
                        characterStore.setState({ conditions: updated });
                        if (id) await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updated } }).eq('id', id);
                        logAddon = ` (Effet actif: ${def.name}${def.duration ? ` — ${def.duration} rounds` : ''})`;
                      }
                    }

                    // 4. Envoi du log dans campaign_logs via addDiceLog
                    addDiceLog(`⚡ utilise : **${res.name}**. ${res.description || ''}${logAddon}${customActionLog}`);
                  }}
                  disabled={res.current <= 0 || (campaign?.in_combat && !isMyTurn)}
                  className={`text-[10px] font-black px-3 py-1.5 rounded shadow transition-all ${res.current <= 0 || (campaign?.in_combat && !isMyTurn) ? 'bg-stone-800 text-stone-600 cursor-not-allowed' : 'bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50'}`}
                >
                  UTILISER
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PV + REPOS */}
      <section className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-stone-950 p-4 rounded-lg flex justify-between items-center border border-stone-800 shadow-inner">
          <div className="text-right flex-1">
            <p className={`text-4xl font-mono font-black ${(hp?.current || 0) <= (hp?.max || 1) / 4 ? 'text-red-500 animate-pulse' : 'text-green-400'}`}>
              {hp?.current || 0} <span className="text-xl text-stone-500">/ {hp?.max || 0}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-2 w-full">
          <button
            disabled={campaign?.in_combat || (hitDice?.current || 0) <= 0}
            onClick={async () => {
              if ((hitDice?.current || 0) > 0) {
                const rollVal = await roll3DDice(`1d${hitDice?.type || 8}`);
                const h = Math.max(1, rollVal + calculateModifier(safeStats.con));
                shortRest(h);
                await supabase.from('campaign_logs').insert({ campaign_id, message: `🏕️ [${name}] prend un Repos Court et récupère ${h} PV.` });
              }
            }}
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat || (hitDice?.current || 0) <= 0 ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
          >
            <span className="font-black text-sm">REPOS COURT</span>
            <span className="text-[10px] opacity-80">Dés : {hitDice?.current || 0}/{hitDice?.max || 1}</span>
          </button>
          <button
            disabled={campaign?.in_combat}
            onClick={async () => {
              longRest();
              await supabase.from('campaign_logs').insert({ campaign_id, message: `🌙 [${name}] prend un Repos Long, Santé et Sorts restaurés !` });
            }}
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-lg shadow-lg border transition-all ${campaign?.in_combat ? 'bg-stone-800 border-stone-800 text-stone-600 cursor-not-allowed' : 'bg-stone-800 border-stone-700 hover:border-amber-700 text-stone-300'}`}
          >
            <span className="font-black text-sm">REPOS LONG</span>
            <span className="text-[10px] opacity-80">Restauration totale</span>
          </button>
        </div>
      </section>
      
      {activeModalResource && (
        <ResourceModal 
          resource={activeModalResource}
          campaign_id={campaign_id}
          myId={id}
          onClose={() => setActiveModalResource(null)}
          onConfirm={handleComplexResourceConfirm}
        />
      )}
    </div>
  );
}
