/**
 * @file CharacterSheetTab.tsx
 * Composant racine de la fiche de personnage, orchestrant les sous-composants 
 * de santé, d'inventaire, de statistiques et de grimoire.
 */
import React from "react";
import { useCharacterStore } from "../../../lib/characterStore";
import { calculateArmorClass, calculateModifier, calculateDistance, getScaledDamage, extractRangeInCases } from "../../../lib/dndMath";
import { useDiceRoller } from "../DiceProvider";
import { supabase } from "../../../lib/supabaseClient";
import { filterActiveConditions, getConditionFlags } from "../../../lib/conditionEngine";

// Sous-composants
import SheetHeader from "./sheet/SheetHeader";
import SheetResources from "./sheet/SheetResources";
import SheetConditions from "./sheet/SheetConditions";
import SheetInventory from "./sheet/SheetInventory";
import SheetSpellbook from "./sheet/SheetSpellbook";
import SheetStats from "./sheet/SheetStats";
import SheetDeath from "./sheet/SheetDeath";
import MapTab from "./MapTab";

export default function CharacterSheetTab(props: any) {
  const {
    campaign_id, campaign, id, setSelectedDetail, targetId, isMyTurn,
    hasAttacked, setHasAttacked, rollCondition, setRollCondition,
    handleWeaponAttack, triggerLevelUpModal, requestAoETargets,
    aoeRequest, setAoeRequest, handleEndTurn, forcedCond
  } = props;

  const characterStore = useCharacterStore();
  const { hp, stats, inventory, conditions, name } = characterStore;
  const { roll3DDice, roll3DDiceDetailed } = useDiceRoller();

  const currentRound = campaign?.combat_state?.round || 1;
  const activeConditions = filterActiveConditions(conditions || [], currentRound);
  const condFlags = getConditionFlags(activeConditions);

  // Calcul de la distance avec la cible
  const myToken = campaign?.map_state?.tokens?.find((t:any) => t.id === id);
  const targetToken = campaign?.map_state?.tokens?.find((t:any) => t.id === targetId);
  const distanceToTarget = calculateDistance(myToken, targetToken);

  const handleDash = async () => {
    setHasAttacked(true);
    const newCond = { id: "dash", name: "Dash (Vitesse x2)", startRound: currentRound, durationRounds: 1 };
    const updatedConds = [...activeConditions, newCond];
    characterStore.setState({ conditions: updatedConds });
    await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updatedConds } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `💨 ${name} utilise l'action Se Précipiter (Dash) !` });
  };

  if (hp?.current <= 0) {
    return (
      <SheetDeath 
        characterStore={characterStore} 
        campaign={campaign} 
        isMyTurn={isMyTurn} 
        hasAttacked={hasAttacked} 
        roll3DDice={roll3DDice}
        handleEndTurn={handleEndTurn}
      />
    );
  }

  return (
    <div className="bg-stone-900/90 p-6 rounded-xl shadow-xl border border-stone-800 h-fit animate-in fade-in backdrop-blur-md">
      <SheetHeader 
        characterStore={characterStore} 
        triggerLevelUpModal={triggerLevelUpModal} 
      />

      {/* ACTION DASH */}
      {campaign?.in_combat && isMyTurn && !hasAttacked && condFlags.canAct && (
        <button onClick={handleDash} className="w-full bg-red-900 border-2 border-red-950 hover:bg-red-800 text-amber-50 font-black py-3 rounded-lg shadow-lg mb-6 transition-all active:scale-95 flex items-center justify-center gap-2">
          <span className="text-xl">💨</span> SE PRÉCIPITER (DASH)
        </button>
      )}

      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">CA</span>
          <p className="text-3xl font-black text-amber-100 mt-1">
            {characterStore.details?.beast_data
              ? (characterStore.details.beast_data.armor_class?.[0]?.value ?? characterStore.details.beast_data.armor_class ?? '?')
              : calculateArmorClass(stats?.dex || 10, inventory.filter((i: any) => i.isEquipped))
            }
          </p>
        </div>
        <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Initiative</span>
          <p className="text-3xl font-black text-amber-100 mt-1">
            {calculateModifier(stats?.dex || 10) >= 0 ? `+${calculateModifier(stats?.dex || 10)}` : calculateModifier(stats?.dex || 10)}
          </p>
        </div>
        <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 text-center shadow-inner">
          <span className="text-[10px] text-stone-400 font-bold uppercase tracking-widest">Vitesse</span>
          <p className="text-3xl font-black text-amber-100 mt-1">
            {characterStore.details?.speed || 30} <span className="text-sm text-stone-500">ft</span>
          </p>
        </div>
      </div>

      <SheetResources 
        characterStore={characterStore}
        campaign={campaign}
        campaign_id={campaign_id}
        isMyTurn={isMyTurn}
        currentRound={currentRound}
        roll3DDice={roll3DDice}
        setHasAttacked={setHasAttacked}
        addDiceLog={characterStore.addDiceLog}
      />

      <SheetConditions 
        characterStore={characterStore}
        currentRound={currentRound}
        addDiceLog={characterStore.addDiceLog}
        id={id}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <SheetInventory 
          characterStore={characterStore}
          campaign={campaign}
          isMyTurn={isMyTurn}
          hasAttacked={hasAttacked}
          condFlags={condFlags}
          distanceToTarget={distanceToTarget}
          handleWeaponAttack={handleWeaponAttack}
          setSelectedDetail={setSelectedDetail}
          addDiceLog={characterStore.addDiceLog}
        />

        <SheetSpellbook 
          characterStore={characterStore}
          campaign={campaign}
          isMyTurn={isMyTurn}
          hasAttacked={hasAttacked}
          condFlags={condFlags}
          distanceToTarget={distanceToTarget}
          rollCondition={rollCondition}
          setRollCondition={setRollCondition}
          setHasAttacked={setHasAttacked}
          requestAoETargets={requestAoETargets}
          aoeRequest={aoeRequest}
          setAoeRequest={setAoeRequest}
          getScaledDamage={getScaledDamage}
          extractRangeInCases={extractRangeInCases}
          addDiceLog={characterStore.addDiceLog}
          roll3DDice={roll3DDice}
          roll3DDiceDetailed={roll3DDiceDetailed}
          setSelectedDetail={setSelectedDetail}
          targetId={targetId}
        />
      </div>

      {campaign?.id && (
        <div className="h-[500px] md:h-[600px] mb-8 relative rounded-xl overflow-hidden border border-stone-800 shadow-xl">
          <MapTab campaign={campaign} playerId={id || ""} aoeRequest={aoeRequest} setAoeRequest={setAoeRequest} />
        </div>
      )}

      <SheetStats 
        characterStore={characterStore}
        activeConditions={activeConditions}
        rollCondition={rollCondition}
        setRollCondition={setRollCondition}
        roll3DDiceDetailed={roll3DDiceDetailed}
        addDiceLog={characterStore.addDiceLog}
        forcedCond={forcedCond}
      />
    </div>
  );
}