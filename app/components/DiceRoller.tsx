"use client";

import React, { useEffect, useRef, useImperativeHandle, useState } from "react";

function releaseCanvas() {
  const container = document.getElementById("dice-3d-target-isolated");
  if (container) container.style.pointerEvents = "none";
}

export default function DiceRoller({ rollerRef }: { rollerRef: any }) {
  const diceBoxRef = useRef<any>(null);
  const isRollingRef = useRef(false);
  // ✅ On track le timer du clear() pour pouvoir l'annuler
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;
    let container: HTMLDivElement | null = null;

    const injectCanvasStyles = () => {
      const styleId = "dice-box-canvas-styles";
      if (document.getElementById(styleId)) return;
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        #dice-3d-target-isolated {
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          width: 100vw !important;
          height: 100vh !important;
          pointer-events: none;
          z-index: 9999;
          background: transparent;
          overflow: hidden;
        }
        #dice-3d-target-isolated canvas {
          position: absolute !important;
          top: 0 !important;
          left: 0 !important;
          width: 100% !important;
          height: 100% !important;
          display: block;
        }
      `;
      document.head.appendChild(style);
    };

    const initDiceEngine = async () => {
      try {
        injectCanvasStyles();

        const diceBoxModule = await import("@3d-dice/dice-box");
        const DiceBox = diceBoxModule.default ? diceBoxModule.default : diceBoxModule;

        container = document.createElement("div");
        container.id = "dice-3d-target-isolated";
        document.body.appendChild(container);

        const diceBox = new DiceBox({
          container: "#dice-3d-target-isolated",
          assetPath: "/assets/",
          theme: "default",
          themeColor: "#991b1b",
          scale: 8,
          throwForce: 4,
          spinForce: 6,
          startingHeight: 15,
          width: window.innerWidth,
          height: window.innerHeight,
        });

        await diceBox.init();

        const canvas = container.querySelector("canvas");
        if (canvas) {
          canvas.style.cssText = `
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            height: 100% !important;
          `;
        }

        const handleResize = () => {
          if (diceBoxRef.current?.updateConfig) {
            diceBoxRef.current.updateConfig({
              width: window.innerWidth,
              height: window.innerHeight,
            });
          }
          const c = container?.querySelector("canvas");
          if (c) {
            c.style.width = "100%";
            c.style.height = "100%";
          }
        };
        window.addEventListener("resize", handleResize);

        if (isMounted) {
          diceBoxRef.current = diceBox;
          (diceBox as any)._resizeHandler = handleResize;
          console.log("✅ DiceBox PRÊT — canvas plein écran");
        }
      } catch (err) {
        console.error("❌ Échec DiceBox :", err);
        releaseCanvas();
        isRollingRef.current = false;
      }
    };

    initDiceEngine();

    return () => {
      isMounted = false;
      // Annuler tout clear() en attente au démontage
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
      releaseCanvas();
      isRollingRef.current = false;
      if (diceBoxRef.current?._resizeHandler) {
        window.removeEventListener("resize", diceBoxRef.current._resizeHandler);
      }
      if (container && document.body.contains(container)) {
        document.body.removeChild(container);
      }
      const style = document.getElementById("dice-box-canvas-styles");
      if (style) style.remove();
    };
  }, []);

  const handleRollResolution = async (notation: string): Promise<{ total: number; rawResults: any[] }> => {
    if (!diceBoxRef.current) return { total: 0, rawResults: [] };

    // ✅ Annuler le clear() différé du lancer PRÉCÉDENT avant tout
    // C'était la cause du bug : le timer expirait pendant le lancer suivant
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }

    // Nettoyer les dés résiduels immédiatement
    try { if (diceBoxRef.current.clear) diceBoxRef.current.clear(); } catch (_) {}

    // Si un lancer est en cours (ex: double-clic), on attend qu'il finisse
    if (isRollingRef.current) {
      await new Promise<void>((res) => {
        const wait = setInterval(() => {
          if (!isRollingRef.current) { clearInterval(wait); res(); }
        }, 100);
        // Sécurité : on ne attend pas plus de 12s
        setTimeout(() => { clearInterval(wait); res(); }, 12000);
      });
    }

    isRollingRef.current = true;

    const containerEl = document.getElementById("dice-3d-target-isolated");
    if (containerEl) containerEl.style.pointerEvents = "auto";

    const cleanup = (delayedClear: boolean) => {
      isRollingRef.current = false;
      releaseCanvas();
      if (delayedClear) {
        // ✅ On stocke le timer pour pouvoir l'annuler si un nouveau lancer arrive
        clearTimerRef.current = setTimeout(() => {
          clearTimerRef.current = null;
          try { if (diceBoxRef.current?.clear) diceBoxRef.current.clear(); } catch (_) {}
        }, 3000);
      } else {
        try { if (diceBoxRef.current?.clear) diceBoxRef.current.clear(); } catch (_) {}
      }
    };

    return new Promise<{ total: number; rawResults: any[] }>((resolve) => {
      const safetyTimeout = setTimeout(() => {
        console.warn("⚠️ Safety timeout — libération forcée du canvas");
        cleanup(false);
        resolve({ total: 0, rawResults: [] });
      }, 10000);

      if (diceBoxRef.current.show) diceBoxRef.current.show();

      diceBoxRef.current
        .roll(notation)
        .then((results: any) => {
          clearTimeout(safetyTimeout);

          let total = 0;
          const rawResults: any[] = [];

          if (Array.isArray(results)) {
            total = results.reduce((acc: number, group: any) => {
              if (group.rolls) group.rolls.forEach((r: any) => rawResults.push(r));
              else rawResults.push(group);
              return acc + (group.value || 0);
            }, 0);
          } else if (results && typeof results === "object") {
            total = results.value || 0;
            if (results.rolls) results.rolls.forEach((r: any) => rawResults.push(r));
            else rawResults.push(results);
          }

          resolve({ total, rawResults });
          cleanup(true); // les dés restent visibles 3s, mais le timer est annulable
        })
        .catch((err: any) => {
          clearTimeout(safetyTimeout);
          console.error("❌ Erreur roll():", err);
          cleanup(false);
          resolve({ total: 0, rawResults: [] });
        });
    });
  };

  useImperativeHandle(rollerRef, () => ({
    roll3DDice: async (notation: string) => {
      const res = await handleRollResolution(notation);
      return res.total;
    },
    roll3DDiceDetailed: async (notation: string) => {
      return await handleRollResolution(notation);
    },
  }));

  return null;
}