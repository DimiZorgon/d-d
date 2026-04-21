"use client";

import React, { useEffect, useRef, useImperativeHandle, useState } from "react";

export default function DiceRoller({ rollerRef }: { rollerRef: any }) {
  const diceBoxRef = useRef<any>(null);
  const [isRolling, setIsRolling] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let container: HTMLDivElement | null = null;

    // Force le canvas interne à remplir son container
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

        const module = await import("@3d-dice/dice-box");
        const DiceBox = module.default ? module.default : module;

        container = document.createElement("div");
        container.id = "dice-3d-target-isolated";
        document.body.appendChild(container);

        const diceBox = new DiceBox({
          container: "#dice-3d-target-isolated",
          assetPath: "/assets/",
          theme: "default",
          themeColor: "#ff0000",
          scale: 10,
          throwForce: 8,
          spinForce: 8,
          startingHeight: 15,
          width: window.innerWidth,
          height: window.innerHeight,
        });

        await diceBox.init();

        // Double sécurité : on force le canvas généré après le init()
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

        // Resize handler : on met à jour DiceBox si la fenêtre change de taille
        const handleResize = () => {
          if (diceBoxRef.current?.updateConfig) {
            diceBoxRef.current.updateConfig({
              width: window.innerWidth,
              height: window.innerHeight,
            });
          }
          // Re-forcer le canvas après resize
          const c = container?.querySelector("canvas");
          if (c) {
            c.style.width = "100%";
            c.style.height = "100%";
          }
        };
        window.addEventListener("resize", handleResize);

        if (isMounted) {
          diceBoxRef.current = diceBox;
          // Stocker le handler pour le cleanup
          (diceBox as any)._resizeHandler = handleResize;
          console.log("✅ DiceBox PRÊT — canvas plein écran");
        }
      } catch (err) {
        console.error("❌ Échec DiceBox :", err);
      }
    };

    initDiceEngine();

    return () => {
      isMounted = false;
      if (diceBoxRef.current?._resizeHandler) {
        window.removeEventListener("resize", diceBoxRef.current._resizeHandler);
      }
      if (container && document.body.contains(container)) {
        document.body.removeChild(container);
      }
      // Nettoyer le style injecté
      const style = document.getElementById("dice-box-canvas-styles");
      if (style) style.remove();
    };
  }, []);

  const handleRollResolution = async (notation: string) => {
    return new Promise<{ total: number; rawResults: any[] }>((resolve) => {
      if (!diceBoxRef.current) return resolve({ total: 0, rawResults: [] });

      setIsRolling(true);

      const container = document.getElementById("dice-3d-target-isolated");
      if (container) container.style.pointerEvents = "auto";

      const safetyTimeout = setTimeout(() => {
        setIsRolling(false);
        if (container) container.style.pointerEvents = "none";
        if (diceBoxRef.current?.clear) diceBoxRef.current.clear();
        resolve({ total: 10, rawResults: [{ value: 10 }] });
      }, 70000);

      if (diceBoxRef.current.show) diceBoxRef.current.show();

      diceBoxRef.current
        .roll(notation)
        .then((results: any) => {
          clearTimeout(safetyTimeout);
          setIsRolling(false);
          if (container) container.style.pointerEvents = "none";

          let total = 0;
          let rawResults: any[] = [];

          if (Array.isArray(results)) {
            total = results.reduce((acc, group) => {
              if (group.rolls) group.rolls.forEach((r: any) => rawResults.push(r));
              else rawResults.push(group);
              return acc + (group.value || 0);
            }, 0);
          } else if (results && typeof results === "object") {
            total = results.value || 0;
            if (results.rolls) results.rolls.forEach((r: any) => rawResults.push(r));
            else rawResults.push(results);
          }

          setTimeout(() => {
            if (diceBoxRef.current?.clear) diceBoxRef.current.clear();
          }, 3000);

          resolve({ total, rawResults });
        })
        .catch(() => {
          clearTimeout(safetyTimeout);
          setIsRolling(false);
          if (container) container.style.pointerEvents = "none";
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