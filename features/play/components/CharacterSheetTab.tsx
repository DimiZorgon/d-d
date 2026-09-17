/**
 * @file CharacterSheetTab.tsx
 * Composant racine de la fiche de personnage, orchestrant les sous-composants 
 * de santé, d'inventaire, de statistiques et de grimoire.
 */
import React from "react";
import { useCharacterStore } from "../../../lib/characterStore";
import { calculateArmorClass, calculateModifier, calculateDistance, getScaledDamage, extractRangeInCases, calculateEffectiveSpeed, ftToMeters } from "../../../lib/dndMath";
import { useDiceRoller } from "../../../app/components/DiceProvider";
import { supabase } from "../../../lib/supabaseClient";
import { filterActiveConditions, getConditionFlags } from "../../../lib/conditionEngine";
import { getActiveMap } from "../../../lib/mapStateUtils";

// Sous-composants
import SheetHeader from "./sheet/SheetHeader";
import SheetResources from "./sheet/SheetResources";
import SheetConditions from "./sheet/SheetConditions";
import SheetInventory from "./sheet/SheetInventory";
import SheetSpellbook from "./sheet/SheetSpellbook";
import SheetStats from "./sheet/SheetStats";
import SheetDeath from "./sheet/SheetDeath";
import MapTab from "./MapTab";

interface CharacterSheetProps {
  campaign_id: string;
  campaign: any;
  id: string;
  setSelectedDetail: (val: any) => void;
  targetId: string;
  isMyTurn: boolean;
  hasAttacked: boolean;
  setHasAttacked: (val: boolean) => void;
  rollCondition: 'normal' | 'avantage' | 'desavantage';
  setRollCondition: (cond: any) => void;
  handleWeaponAttack: (weapon: any) => void;
  triggerLevelUpModal: () => void;
  requestAoETargets: (type: string, size: number, source: any, range: number, color: string) => Promise<any[]>;
  aoeRequest: any;
  setAoeRequest: (val: any) => void;
  handleEndTurn: () => void;
  forcedCond: string;
  movementUsed: number;
  setMovementUsed: (val: number | ((prev: number) => number)) => void;
}

/**
 * Composant racine de la fiche de personnage, orchestrant les sous-composants 
 * de santé, d'inventaire, de statistiques et de grimoire.
 */
export default function CharacterSheetTab(props: CharacterSheetProps) {
  const { campaign_id, campaign, id, setSelectedDetail, targetId, isMyTurn,
  hasAttacked, setHasAttacked, rollCondition, setRollCondition,
  handleWeaponAttack, triggerLevelUpModal, requestAoETargets,
  aoeRequest, setAoeRequest, handleEndTurn, forcedCond,
  movementUsed = 0, setMovementUsed,
} = props;

  const characterStore = useCharacterStore();
  const { hp, stats, inventory, conditions, name } = characterStore;
  const { roll3DDice, roll3DDiceDetailed } = useDiceRoller();

  const currentRound = campaign?.combat_state?.round || 1;
  const activeConditions = filterActiveConditions(conditions || [], currentRound);
  const condFlags = getConditionFlags(activeConditions);
  const baseSpeedFt: number = characterStore.details?.speed || 30;
  const effectiveSpeedFt = calculateEffectiveSpeed(baseSpeedFt, condFlags.speedMultiplier);
  const remainingMovementFt = Math.max(0, effectiveSpeedFt - movementUsed);
  const isProne = activeConditions.some((c: any) => c.id === 'prone');

  // Calcul de la distance avec la cible
  const activeMapForDistance = getActiveMap(campaign?.map_state);
  const myToken = (activeMapForDistance?.tokens || []).find((t:any) => t.id === id);
  const targetToken = (activeMapForDistance?.tokens || []).find((t:any) => t.id === targetId);
  const distanceToTarget = calculateDistance(myToken, targetToken);

  const handleDash = async () => {
    setHasAttacked(true);
    const newCond = { id: "dashing", name: "Fonçant", startRound: currentRound, durationRounds: 1 }; // ✅ id corrigé
    const updatedConds = [...activeConditions, newCond];
    characterStore.setState({ conditions: updatedConds });
    await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updatedConds } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `💨 ${name} se précipite (Dash) ! Mouvement doublé ce tour.` });
  };
  const handleStandUp = async () => {
    const standCost = Math.floor(baseSpeedFt / 2);
    if (movementUsed + standCost > effectiveSpeedFt) {
      alert(`Se relever coûte ${standCost} ft. Mouvement insuffisant !`);
      return;
    }
    const updatedConds = (characterStore.conditions || []).filter((c: any) => c.id !== 'prone');
    characterStore.setState({ conditions: updatedConds });
    setMovementUsed((prev: number) => prev + standCost);
    await supabase.from('characters').update({ details: { ...characterStore.details, conditions: updatedConds } }).eq('id', id);
    await supabase.from('campaign_logs').insert({ campaign_id, message: `🧍 ${name} se relève (coût : ${standCost} ft).` });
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
        <button data-testid="btn-charactersheettab-1" onClick={handleDash} className="w-full bg-red-900 border-2 border-red-950 hover:bg-red-800 text-amber-50 font-black py-3 rounded-lg shadow-lg mb-6 transition-all active:scale-95 flex items-center justify-center gap-2">
          <span className="text-xl">💨</span> SE PRÉCIPITER (DASH)
        </button>
      )}
      {campaign?.in_combat && isMyTurn && isProne && handleStandUp && (
        <button data-testid="btn-charactersheettab-2"
          onClick={handleStandUp}
          className="w-full bg-stone-800 border-2 border-stone-700 hover:bg-stone-700 text-amber-50 font-black py-3 rounded-lg shadow-lg mb-6 transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <span className="text-xl">🧍</span>
          SE RELEVER <span className="text-stone-400 text-xs font-normal ml-1">(coûte {ftToMeters(Math.floor(baseSpeedFt / 2))} de mouvement)</span>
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
          <p className={`text-3xl font-black mt-1 ${condFlags.speedMultiplier === 0 ? 'text-red-500' : condFlags.speedMultiplier > 1 ? 'text-green-400' : 'text-amber-100'}`}>
            {ftToMeters(effectiveSpeedFt)}
          </p>
          {campaign?.in_combat && isMyTurn && (
            <p className="text-[9px] font-mono mt-1 text-stone-500">
              Restant : <span className={remainingMovementFt === 0 ? 'text-red-500 font-black' : 'text-stone-300'}>{ftToMeters(remainingMovementFt)}</span>
            </p>
          )}
          {condFlags.speedMultiplier !== 1 && (
            <p className="text-[8px] mt-0.5 text-stone-600 italic">
              {condFlags.speedMultiplier === 0 ? '🚫 Bloqué' : condFlags.speedMultiplier > 1 ? `✕${condFlags.speedMultiplier}` : `÷${1 / condFlags.speedMultiplier}`}
            </p>
          )}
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
          filterEquipped={true}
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
          <MapTab 
            campaign={campaign} 
            playerId={id || ""} 
            aoeRequest={aoeRequest} 
            setAoeRequest={setAoeRequest} 
            movementUsed={movementUsed} 
            setMovementUsed={setMovementUsed}
            isMyTurn={isMyTurn}
          />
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
