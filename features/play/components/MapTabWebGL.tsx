"use client";
import React, { useRef, useState } from "react";
import { Stage, Sprite, Container, Graphics } from "@pixi/react";
import * as PIXI from "pixi.js";

// Squelette MapTabWebGL
export default function MapTabWebGL({ mapUrl, tokens }: any) {
  const [tokenPos, setTokenPos] = useState({ x: 100, y: 100 });
  const isDragging = useRef(false);
  const offset = useRef({ x: 0, y: 0 });

  const onPointerDown = (e: any) => {
    isDragging.current = true;
    offset.current = {
      x: e.data.global.x - tokenPos.x,
      y: e.data.global.y - tokenPos.y,
    };
  };

  const onPointerUp = () => { isDragging.current = false; };
  
  const onPointerMove = (e: any) => {
    if (!isDragging.current) return;
    setTokenPos({
      x: e.data.global.x - offset.current.x,
      y: e.data.global.y - offset.current.y,
    });
  };

  const drawGrid = (g: PIXI.Graphics) => {
    g.clear();
    g.lineStyle(1, 0xffffff, 0.2);
    for (let i = 0; i < 2000; i += 50) {
      g.moveTo(i, 0).lineTo(i, 2000);
      g.moveTo(0, i).lineTo(2000, i);
    }
  };

  return (
    <Stage width={800} height={600} options={{ backgroundColor: 0x1099bb }}>
      <Container>
        <Sprite image={mapUrl} x={0} y={0} />
        <Graphics draw={drawGrid} />
        
        {/* Token draggable */}
        <Sprite
          image="/token-placeholder.png"
          x={tokenPos.x}
          y={tokenPos.y}
          interactive={true}
          pointerdown={onPointerDown}
          pointerup={onPointerUp}
          pointerupoutside={onPointerUp}
          pointermove={onPointerMove}
          anchor={0.5}
        />
      </Container>
    </Stage>
  );
}
