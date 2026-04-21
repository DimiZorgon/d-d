"use client";

import React, { createContext, useContext, useRef, ReactNode } from "react";
import dynamic from "next/dynamic";

// On importe dynamiquement le composant 3D
const DiceRollerSSR = dynamic(() => import("./DiceRoller"), { ssr: false });

interface DiceContextType {
  roll3DDice: (notation: string) => Promise<number>;
  roll3DDiceDetailed: (notation: string) => Promise<{ total: number, rawResults: any[] }>;
}

const DiceContext = createContext<DiceContextType | null>(null);

export const useDiceRoller = () => {
  const context = useContext(DiceContext);
  if (!context) {
    throw new Error("useDiceRoller must be used within a DiceProvider");
  }
  return context;
};

export const DiceProvider = ({ children }: { children: ReactNode }) => {
  const diceRef = useRef<any>(null);

  const roll3DDice = async (notation: string): Promise<number> => {
    if (diceRef.current) return diceRef.current.roll3DDice(notation);
    console.warn("DiceRoller not ready");
    return 0;
  };

  const roll3DDiceDetailed = async (notation: string): Promise<{ total: number, rawResults: any[] }> => {
    if (diceRef.current) return diceRef.current.roll3DDiceDetailed(notation);
    console.warn("DiceRoller not ready");
    return { total: 0, rawResults: [] };
  };

  return (
    <DiceContext.Provider value={{ roll3DDice, roll3DDiceDetailed }}>
      {children}
      {/* ⚠️ CORRECTION : On utilise rollerRef au lieu de ref */}
      <DiceRollerSSR rollerRef={diceRef} />
    </DiceContext.Provider>
  );
};