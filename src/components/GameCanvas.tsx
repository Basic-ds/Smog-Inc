import React, { useEffect, useRef } from 'react';
import {
  DIR_VEC,
  getMachineWorldPorts,
  getRotatedSize,
  GRID_COLS,
  GRID_ROWS,
  isPipeMachine,
  MACHINE_CATALOG,
  MAX_WIRE_RANGE,
  oppositeDir,
  RENDER_TILE_PX,
  RESOURCE_META,
  TRUCK_SELL_BATCH,
} from '../game/constants';
import {
  canConnectWire,
  canPlaceMachine,
  countWiresForNode,
  getMachineAt,
  getMachineCenter,
  getTotalInventoryCount,
} from '../game/simulation';
import {
  getMachineSprite,
  getPipeSprite,
  getTerrainSprite,
  getTruckSprite,
} from '../game/sprites';
import {
  Direction,
  GameState,
  MachineEntity,
  MachineType,
  ToolMode,
} from '../game/types';

function isPowerNodeType(type: MachineType): boolean {
  return type === 'solar_panel' || type === 'wind_turbine' || type === 'power_pole';
}

interface GameCanvasProps {
  gameStateRef: React.MutableRefObject<GameState>;
  toolMode: ToolMode;
  placementRotation: Direction;
  selectedMachineId: string | null;
  cameraRef: React.MutableRefObject<{ x: number; y: number; zoom: number }>;
  onSelectMachine: (id: string | null) => void;
  onPlaceMachine: (x: number, y: number) => void;
  onRedirectPipe: (x: number, y: number, dir?: Direction | null) => void;
  onDemolishAt: (x: number, y: number) => void;
  onConnectWire: (fromId: string, toId: string) => void;
  onHoverInfo: (info: { tx: number; ty: number; reason?: string } | null) => void;
  onZoomChange?: (zoom: number) => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  gameStateRef,
  toolMode,
  placementRotation,
  selectedMachineId,
  cameraRef,
  onSelectMachine,
  onPlaceMachine,
  onRedirectPipe,
  onDemolishAt,
  onConnectWire,
  onHoverInfo,
  onZoomChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{
    screenX: number;
    screenY: number;
    tileX: number;
    tileY: number;
    inside: boolean;
    panning: boolean;
    panStartX: number;
    panStartY: number;
    camStartX: number;
    camStartY: number;
    paintingPipe: boolean;
    erasing: boolean;
    wireStartId: string | null;
    redirectPipeStart: { x: number; y: number } | null;
    redirectDragged: boolean;
    spaceHeld: boolean;
  }>({
    screenX: 0,
    screenY: 0,
    tileX: -1,
    tileY: -1,
    inside: false,
    panning: false,
    panStartX: 0,
    panStartY: 0,
    camStartX: 0,
    camStartY: 0,
    paintingPipe: false,
    erasing: false,
    wireStartId: null,
    redirectPipeStart: null,
    redirectDragged: false,
    spaceHeld: false,
  });

  // Track keyboard pan & spacebar
  const keysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.key.toLowerCase());
      if (e.code === 'Space') {
        pointerRef.current.spaceHeld = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
      if (e.code === 'Space') {
        pointerRef.current.spaceHeld = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Screen-to-tile helper
  const screenToWorld = (sx: number, sy: number) => {
    const cam = cameraRef.current;
    const tilePx = RENDER_TILE_PX * cam.zoom;
    const wx = (sx - cam.x) / tilePx;
    const wy = (sy - cam.y) / tilePx;
    return {
      wx,
      wy,
      tx: Math.floor(wx),
      ty: Math.floor(wy),
    };
  };

  // Main render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const drawPortArrow = (
      ctx: CanvasRenderingContext2D,
      px: number,
      py: number,
      tilePx: number,
      dir: Direction,
      kind: 'input' | 'output',
      extended = false
    ) => {
      const vec = DIR_VEC[dir];
      const cx = px + tilePx * 0.5 + vec.dx * tilePx * (extended ? 0.54 : 0.44);
      const cy = py + tilePx * 0.5 + vec.dy * tilePx * (extended ? 0.54 : 0.44);
      const r = Math.max(4.5, tilePx * 0.16);

      // Point inward for input, outward for output
      const angleBase =
        dir === 0 ? -Math.PI / 2 : dir === 1 ? 0 : dir === 2 ? Math.PI / 2 : Math.PI;
      const angle = kind === 'input' ? angleBase + Math.PI : angleBase;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(r * 1.1, 0);
      ctx.lineTo(-r * 0.85, -r * 0.82);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.85, r * 0.82);
      ctx.closePath();
      ctx.fillStyle = kind === 'input' ? '#38bdf8' : '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      ctx.restore();
    };

    const drawFlowChevron = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      tilePx: number,
      dir: Direction,
      forced: boolean
    ) => {
      const angle =
        dir === 0 ? -Math.PI / 2 : dir === 1 ? 0 : dir === 2 ? Math.PI / 2 : Math.PI;
      const r = Math.max(4.5, tilePx * (forced ? 0.2 : 0.15));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(-r * 0.6, -r * 0.72);
      ctx.lineTo(-r * 0.2, 0);
      ctx.lineTo(-r * 0.6, r * 0.72);
      ctx.closePath();
      ctx.fillStyle = forced ? '#22d3ee' : 'rgba(253, 224, 71, 0.85)';
      ctx.fill();
      ctx.lineWidth = forced ? 1.8 : 1.2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      if (forced) {
        // Extra forward tip near exit rim for forced redirect clarity
        ctx.beginPath();
        ctx.moveTo(tilePx * 0.44, 0);
        ctx.lineTo(tilePx * 0.27, -r * 0.48);
        ctx.lineTo(tilePx * 0.27, r * 0.48);
        ctx.closePath();
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawMachineRotated = (
      ctx: CanvasRenderingContext2D,
      m: MachineEntity,
      tilePx: number,
      nowSec: number
    ) => {
      const sprite = getMachineSprite(m.type, {
        oreKind: m.oreKind,
        active: m.status === 'Active',
      });
      const drawW = m.width * tilePx;
      const drawH = m.height * tilePx;
      const x = m.x * tilePx;
      const y = m.y * tilePx;

      if (isPipeMachine(m.type)) {
        const state = gameStateRef.current;
        let mask = 0;
        let inferredFlowDir: Direction | null = null;
        const dirs: Array<{ dir: Direction; bit: number }> = [
          { dir: 0, bit: 1 },
          { dir: 1, bit: 2 },
          { dir: 2, bit: 4 },
          { dir: 3, bit: 8 },
        ];
        for (const { dir, bit } of dirs) {
          const vec = DIR_VEC[dir];
          const nb = getMachineAt(state.machines, m.x + vec.dx, m.y + vec.dy);
          if (!nb) continue;
          if (isPipeMachine(nb.type)) {
            const diffItemNormalPipes =
              m.type === 'pipe' &&
              nb.type === 'pipe' &&
              m.pipeItem !== null &&
              m.pipeCount > 0 &&
              nb.pipeItem !== null &&
              nb.pipeCount > 0 &&
              m.pipeItem !== nb.pipeItem;
            if (!diffItemNormalPipes) {
              mask |= bit;
            }
          } else if (nb.type === 'truck_depot') {
            if (m.pipeRedirectDir === null || m.pipeRedirectDir === dir) {
              mask |= bit;
              if (inferredFlowDir === null) inferredFlowDir = dir;
            }
          } else {
            const ports = getMachineWorldPorts(nb);
            const matchedPort = ports.find((p) => p.nx === m.x && p.ny === m.y);
            if (matchedPort) {
              mask |= bit;
              if (matchedPort.kind === 'input') {
                inferredFlowDir = dir;
              } else if (matchedPort.kind === 'output' && inferredFlowDir === null) {
                inferredFlowDir = oppositeDir(dir);
              }
            }
          }
        }
        const pipeSprite = getPipeSprite(mask, m.type === 'pipe_intersection');
        ctx.drawImage(pipeSprite, x, y, tilePx, tilePx);

        // Draw carried item(s) inside pipe (max 5 of 1 type)
        if (m.pipeItem && m.pipeCount > 0) {
          const meta = RESOURCE_META[m.pipeItem];
          let offX = 0;
          let offY = 0;
          if (m.pipeFromDir !== null) {
            const fv = DIR_VEC[m.pipeFromDir];
            const t = 1 - m.pipeProgress;
            offX = fv.dx * 0.4 * t;
            offY = fv.dy * 0.4 * t;
          }
          const ix = (m.x + 0.5 + offX) * tilePx;
          const iy = (m.y + 0.5 + offY) * tilePx;
          const sz = Math.max(4, tilePx * 0.24);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ix - sz / 2 - 1, iy - sz / 2 - 1, sz + 2, sz + 2);
          ctx.fillStyle = meta.color;
          ctx.fillRect(ix - sz / 2, iy - sz / 2, sz, sz);

          if (m.pipeCount > 1) {
            ctx.font = `700 ${Math.max(8, Math.round(tilePx * 0.24))}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle = '#0f172a';
            ctx.fillText(`${m.pipeCount}`, (m.x + 0.94) * tilePx + 1, (m.y + 0.96) * tilePx + 1);
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(`${m.pipeCount}`, (m.x + 0.94) * tilePx, (m.y + 0.96) * tilePx);
          }
        }

        // Draw clear directional flow chevron on top so pipe direction is always noticeable
        const activeFlowDir: Direction | null =
          m.pipeRedirectDir !== null
            ? m.pipeRedirectDir
            : m.pipeFromDir !== null
            ? oppositeDir(m.pipeFromDir)
            : m.pipeLastOutDir !== null
            ? m.pipeLastOutDir
            : inferredFlowDir;

        if (activeFlowDir !== null) {
          drawFlowChevron(
            ctx,
            x + tilePx * 0.5,
            y + tilePx * 0.5,
            tilePx,
            activeFlowDir,
            m.pipeRedirectDir !== null
          );
        }
        return;
      }

      // Draw rotated sprite if 2x1 or rotatable
      ctx.save();
      ctx.translate(x + drawW / 2, y + drawH / 2);
      if (m.rotation !== 0 && MACHINE_CATALOG[m.type].rotatable) {
        ctx.rotate((m.rotation * Math.PI) / 2);
        const baseW = MACHINE_CATALOG[m.type].baseWidth * tilePx;
        const baseH = MACHINE_CATALOG[m.type].baseHeight * tilePx;
        ctx.drawImage(sprite, -baseW / 2, -baseH / 2, baseW, baseH);
      } else {
        ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
      }
      ctx.restore();

      // Animated overlays & Item Color Indicators (gold, iron, coal, water)
      if (m.type === 'wind_turbine') {
        const hubX = x + drawW * 0.5;
        const hubY = y + drawH * 0.38;
        const bladeLen = drawW * 0.34;
        const angle = nowSec * 2.4;
        ctx.save();
        ctx.translate(hubX, hubY);
        ctx.rotate(angle);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(2, tilePx * 0.08);
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -bladeLen);
          ctx.stroke();
        }
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      } else if (m.type === 'drill') {
        const oreColor =
          m.oreKind === 'gold'
            ? '#facc15'
            : m.oreKind === 'iron'
            ? '#f97316'
            : '#334155';
        const oreRim =
          m.oreKind === 'gold'
            ? '#fef08a'
            : m.oreKind === 'iron'
            ? '#fdba74'
            : '#94a3b8';
        // Color-coded ore lamp on drill head
        const sz = Math.max(4, tilePx * 0.22);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + tilePx * 0.14 - 1, y + tilePx * 0.14 - 1, sz + 2, sz + 2);
        ctx.fillStyle = oreColor;
        ctx.fillRect(x + tilePx * 0.14, y + tilePx * 0.14, sz, sz);
        ctx.fillStyle = oreRim;
        ctx.fillRect(x + tilePx * 0.14, y + tilePx * 0.14, Math.max(2, sz * 0.45), Math.max(2, sz * 0.45));

        if (m.status === 'Active') {
          const pulse = Math.sin(nowSec * 14) * tilePx * 0.04;
          ctx.fillStyle = oreColor;
          ctx.fillRect(x + tilePx * 0.42, y + tilePx * 0.32 + pulse, tilePx * 0.16, tilePx * 0.16);
        }
      } else if (m.type === 'water_pump') {
        // Blue water tank sight-glass indicator
        const hasWater = m.buffers.water > 0 || m.status === 'Active';
        if (hasWater) {
          const sz = Math.max(5, tilePx * 0.24);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + tilePx * 0.38 - 1, y + tilePx * 0.38 - 1, sz + 2, sz + 2);
          ctx.fillStyle = m.buffers.water > 0 ? '#38bdf8' : '#0284c7';
          ctx.fillRect(x + tilePx * 0.38, y + tilePx * 0.38, sz, sz);
        }
      } else if (m.type === 'ore_smelter') {
        // Multi-item color indicators: Water (blue), Ore/Liquid (gold/iron), Coal (charcoal/ember)
        const pip = Math.max(4, tilePx * 0.17);
        const slotPositions = [
          {
            active: m.buffers.water > 0,
            color: '#38bdf8', // Water
            ox: 0.2,
            oy: 0.22,
          },
          {
            active:
              m.buffers.raw_gold > 0 ||
              m.buffers.liquid_gold > 0 ||
              m.buffers.raw_iron > 0 ||
              m.buffers.liquid_iron > 0,
            color:
              m.buffers.raw_gold > 0 || m.buffers.liquid_gold > 0
                ? '#facc15' // Gold
                : '#f97316', // Iron
            ox: 0.2,
            oy: 0.54,
          },
          {
            active: m.buffers.raw_coal > 0 || m.smeltBoostTicks > 0,
            color: '#334155', // Coal
            rim: '#94a3b8',
            ox: 0.56,
            oy: 0.38,
          },
        ];
        for (const sp of slotPositions) {
          const px0 = x + sp.ox * tilePx;
          const py0 = y + sp.oy * tilePx;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(px0 - 1, py0 - 1, pip + 2, pip + 2);
          ctx.fillStyle = sp.active ? sp.color : '#1e293b';
          ctx.fillRect(px0, py0, pip, pip);
          if (sp.active && sp.rim) {
            ctx.fillStyle = sp.rim;
            ctx.fillRect(px0 + 1, py0 + 1, Math.max(1.5, pip * 0.4), Math.max(1.5, pip * 0.4));
          }
        }
        // Crucible chamber tint on second bay for Gold vs Iron
        const isGold = m.buffers.raw_gold > 0 || m.buffers.liquid_gold > 0;
        const isIron = m.buffers.raw_iron > 0 || m.buffers.liquid_iron > 0;
        if (isGold || isIron) {
          ctx.fillStyle = isGold ? '#facc15' : '#f97316';
          ctx.fillRect(
            x + drawW * 0.62,
            y + drawH * 0.32,
            drawW * 0.22,
            drawH * 0.36
          );
        }
      } else if (m.type === 'press_bar') {
        const isGold = m.buffers.liquid_gold > 0 || m.buffers.gold_bar > 0;
        const isIron = m.buffers.liquid_iron > 0 || m.buffers.iron_bar > 0;
        const metalColor = isGold ? '#facc15' : isIron ? '#cbd5e1' : null;
        if (m.status === 'Active') {
          const piston = Math.abs(Math.sin(nowSec * 4)) * tilePx * 0.14;
          ctx.fillStyle = metalColor ?? '#fbbf24';
          ctx.fillRect(x + drawW * 0.2, y + drawH * 0.3 + piston, drawW * 0.25, drawH * 0.16);
        }
        if (metalColor) {
          const sz = Math.max(4, tilePx * 0.22);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + drawW * 0.65 - 1, y + drawH * 0.36 - 1, sz * 1.4 + 2, sz + 2);
          ctx.fillStyle = metalColor;
          ctx.fillRect(x + drawW * 0.65, y + drawH * 0.36, sz * 1.4, sz);
        }
      } else if (m.type === 'truck_depot') {
        // Render colored cargo crate pips on the dock (Gold, Iron, Coal)
        const crateColors: string[] = [];
        for (let i = 0; i < m.buffers.gold_bar && crateColors.length < 10; i++) crateColors.push('#facc15');
        for (let i = 0; i < m.buffers.iron_bar && crateColors.length < 10; i++) crateColors.push('#cbd5e1');
        for (let i = 0; i < m.buffers.raw_coal && crateColors.length < 10; i++) crateColors.push('#334155');
        const pip = Math.max(3, tilePx * 0.13);
        crateColors.forEach((col, idx) => {
          const colX = idx % 5;
          const rowY = Math.floor(idx / 5);
          const cx0 = x + tilePx * 0.16 + colX * (pip + 1.5);
          const cy0 = y + tilePx * 0.56 + rowY * (pip + 1.5);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx0 - 0.5, cy0 - 0.5, pip + 1, pip + 1);
          ctx.fillStyle = col;
          ctx.fillRect(cx0, cy0, pip, pip);
        });
      } else if (m.type === 'scrubber') {
        ctx.save();
        ctx.translate(x + drawW / 2, y + drawH / 2);
        ctx.rotate((m.rotation * Math.PI) / 2);

        // Water level sight-glass on left bay
        if (m.buffers.water > 0) {
          const fillRatio = Math.min(1, m.buffers.water / 10);
          const gaugeW = drawW * 0.1;
          const gaugeMaxH = drawH * 0.5;
          const gaugeH = Math.max(3, gaugeMaxH * fillRatio);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-drawW * 0.31 - 1, -gaugeMaxH / 2 - 1, gaugeW + 2, gaugeMaxH + 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(-drawW * 0.31, gaugeMaxH / 2 - gaugeH, gaugeW, gaugeH);
        }

        // Spinning turbine fan inside circular chamber
        const fanCx = drawW * 0.125;
        const fanCy = 0;
        const bladeR = drawW * 0.16;
        const fanAngle = m.status === 'Active' ? nowSec * 7.5 : 0.4;
        ctx.save();
        ctx.translate(fanCx, fanCy);
        ctx.rotate(fanAngle);
        ctx.strokeStyle = m.status === 'Active' ? '#34d399' : '#64748b';
        ctx.lineWidth = Math.max(2, tilePx * 0.08);
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -bladeR);
          ctx.stroke();
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();

        ctx.restore();
      }

      // Draw port direction indicators for clarity
      const ports = getMachineWorldPorts(m);
      for (const p of ports) {
        drawPortArrow(ctx, p.x * tilePx, p.y * tilePx, tilePx, p.dir, p.kind);
      }

      // Truck Depot cargo collection indicator (0..10)
      if (m.type === 'truck_depot') {
        const cargo = m.buffers.raw_coal + m.buffers.iron_bar + m.buffers.gold_bar;
        if (cargo > 0) {
          ctx.font = `700 ${Math.max(9, Math.round(tilePx * 0.24))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const label = `${cargo}/${TRUCK_SELL_BATCH}`;
          ctx.fillStyle = '#0f172a';
          ctx.fillText(label, x + 4, y + 4);
          ctx.fillStyle = cargo >= TRUCK_SELL_BATCH ? '#34d399' : '#fbbf24';
          ctx.fillText(label, x + 3, y + 3);
        }
        if (m.status === 'Waiting Cargo' && cargo > 0) {
          const barW = drawW - 6;
          const barH = Math.max(2, tilePx * 0.07);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.fillRect(x + 3, y + drawH - barH - 2, barW, barH);
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(
            x + 3,
            y + drawH - barH - 2,
            barW * Math.min(1, cargo / TRUCK_SELL_BATCH),
            barH
          );
        }
      }

      // Status micro-bar / unpowered badge
      if (m.status === 'Unpowered') {
        const bx = x + drawW - tilePx * 0.36;
        const by = y + tilePx * 0.06;
        const bs = Math.max(9, tilePx * 0.3);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(bx, by, bs, bs);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bs, bs);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(bs * 0.78)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', bx + bs / 2, by + bs / 2 + 0.5);
      } else if (
        m.status === 'Active' &&
        m.type !== 'solar_panel' &&
        m.type !== 'wind_turbine' &&
        m.type !== 'power_pole'
      ) {
        // Tiny progress bar along bottom edge
        const barW = drawW - 6;
        const barH = Math.max(2, tilePx * 0.07);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(x + 3, y + drawH - barH - 2, barW, barH);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x + 3, y + drawH - barH - 2, barW * Math.min(1, m.progress), barH);
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const nowSec = now / 1000;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      // Resize canvas to parent bounds
      const parent = canvas.parentElement;
      if (parent) {
        const dpr = window.devicePixelRatio || 1;
        const pw = parent.clientWidth;
        const ph = parent.clientHeight;
        if (canvas.width !== Math.floor(pw * dpr) || canvas.height !== Math.floor(ph * dpr)) {
          canvas.width = Math.floor(pw * dpr);
          canvas.height = Math.floor(ph * dpr);
        }
      }

      // Keyboard pan
      const panSpeed = 420 * dt;
      const keys = keysRef.current;
      if (keys.has('w') || keys.has('arrowup')) cameraRef.current.y += panSpeed;
      if (keys.has('s') || keys.has('arrowdown')) cameraRef.current.y -= panSpeed;
      if (keys.has('a') || keys.has('arrowleft')) cameraRef.current.x += panSpeed;
      if (keys.has('d') || keys.has('arrowright')) cameraRef.current.x -= panSpeed;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.width / dpr;
      const ch = canvas.height / dpr;
      const state = gameStateRef.current;
      const cam = cameraRef.current;
      const tilePx = RENDER_TILE_PX * cam.zoom;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // Clear background
      ctx.fillStyle = '#0d1512';
      ctx.fillRect(0, 0, cw, ch);

      ctx.save();
      ctx.translate(Math.round(cam.x), Math.round(cam.y));

      // 1. Terrain Grid
      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          const cell = state.grid[y][x];
          const sprite = getTerrainSprite(cell.terrain, cell.variant, state.ecoTier);
          ctx.drawImage(sprite, x * tilePx, y * tilePx, tilePx + 0.4, tilePx + 0.4);

          if (cell.terrain === 'lake') {
            const shimmer = Math.sin(nowSec * 2.2 + x * 0.9 + y * 0.7);
            if (shimmer > 0.72) {
              ctx.fillStyle =
                state.ecoTier === 'Clean'
                  ? 'rgba(186, 230, 253, 0.28)'
                  : 'rgba(203, 213, 225, 0.18)';
              ctx.fillRect(
                x * tilePx + tilePx * 0.25,
                y * tilePx + tilePx * 0.45,
                tilePx * 0.35,
                Math.max(1.5, tilePx * 0.06)
              );
            }
          }
        }
      }

      // Subtle buildable grid hairlines
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 2; x <= GRID_COLS - 2; x++) {
        ctx.beginPath();
        ctx.moveTo(x * tilePx, 2 * tilePx);
        ctx.lineTo(x * tilePx, (GRID_ROWS - 2) * tilePx);
        ctx.stroke();
      }
      for (let y = 2; y <= GRID_ROWS - 2; y++) {
        ctx.beginPath();
        ctx.moveTo(2 * tilePx, y * tilePx);
        ctx.lineTo((GRID_COLS - 2) * tilePx, y * tilePx);
        ctx.stroke();
      }

      // 2. Pipes first, then non-pipe machines
      for (const m of Object.values(state.machines)) {
        if (isPipeMachine(m.type)) {
          drawMachineRotated(ctx, m, tilePx, nowSec);
        }
      }
      for (const m of Object.values(state.machines)) {
        if (!isPipeMachine(m.type)) {
          drawMachineRotated(ctx, m, tilePx, nowSec);
        }
      }

      // Selected machine highlight
      if (selectedMachineId && state.machines[selectedMachineId]) {
        const sel = state.machines[selectedMachineId];
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(
          sel.x * tilePx + 1,
          sel.y * tilePx + 1,
          sel.width * tilePx - 2,
          sel.height * tilePx - 2
        );
      }

      // 3. Delivery Truck Animations
      const truckSprite = getTruckSprite();
      for (const tr of state.trucks) {
        const tx = (tr.x + tr.width * 0.4 + tr.offsetX) * tilePx;
        const ty = (tr.y + 0.15) * tilePx;
        ctx.drawImage(truckSprite, tx, ty, tilePx * 0.9, tilePx * 0.9);
      }

      // 4. Overhead Power Wires (catenary sag + live pulse)
      for (const wire of state.wires) {
        const a = state.machines[wire.fromId];
        const b = state.machines[wire.toId];
        if (!a || !b) continue;
        const ca = getMachineCenter(a);
        const cb = getMachineCenter(b);
        const ax = ca.cx * tilePx;
        const ay = (ca.cy - 0.16) * tilePx;
        const bx = cb.cx * tilePx;
        const by = (cb.cy - 0.16) * tilePx;
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 + Math.min(18, Math.hypot(bx - ax, by - ay) * 0.12);

        const live = a.isPowered || b.isPowered;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(3, tilePx * 0.09);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.strokeStyle = live ? '#f59e0b' : '#64748b';
        ctx.lineWidth = Math.max(1.5, tilePx * 0.045);
        ctx.stroke();

        if (live) {
          const t = (nowSec * 0.8) % 1;
          const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
          const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(px - 2, py - 2, 4, 4);
        }
      }

      // 5. Wire Tool Overlay (port count & active drag line)
      if (toolMode.kind === 'wire') {
        for (const m of Object.values(state.machines)) {
          const spec = MACHINE_CATALOG[m.type];
          if (!spec.canWire) continue;
          const c = getMachineCenter(m);
          const used = countWiresForNode(state.wires, m.id);
          const full = used >= spec.maxWires;
          ctx.fillStyle = full ? '#ef4444' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(c.cx * tilePx, (c.cy - 0.16) * tilePx, Math.max(3.5, tilePx * 0.1), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        const startId = pointerRef.current.wireStartId;
        if (startId && state.machines[startId]) {
          const startNode = state.machines[startId];
          const sc = getMachineCenter(startNode);
          const sx = sc.cx * tilePx;
          const sy = (sc.cy - 0.16) * tilePx;

          // Draw max cable range ring
          ctx.beginPath();
          ctx.arc(sx, sy, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          const endWx = (pointerRef.current.screenX - cam.x);
          const endWy = (pointerRef.current.screenY - cam.y);
          const hovered =
            pointerRef.current.inside &&
            pointerRef.current.tileX >= 0 &&
            pointerRef.current.tileY >= 0
              ? getMachineAt(
                  state.machines,
                  pointerRef.current.tileX,
                  pointerRef.current.tileY
                )
              : undefined;

          let lineColor = '#38bdf8';
          if (hovered) {
            const check = canConnectWire(state, startId, hovered.id);
            lineColor = check.valid ? '#10b981' : '#ef4444';
          }
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(endWx, endWy);
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }

      // 5b. Hover Radius for Power Sources & Power Poles
      if (
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const hoveredNode = getMachineAt(
          state.machines,
          pointerRef.current.tileX,
          pointerRef.current.tileY
        );
        const alreadyDrawingWireRing =
          toolMode.kind === 'wire' &&
          hoveredNode &&
          pointerRef.current.wireStartId === hoveredNode.id;

        if (hoveredNode && isPowerNodeType(hoveredNode.type) && !alreadyDrawingWireRing) {
          const hc = getMachineCenter(hoveredNode);
          const hx = hc.cx * tilePx;
          const hy = hc.cy * tilePx;
          ctx.beginPath();
          ctx.arc(hx, hy, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
          ctx.lineWidth = 1.75;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 6. Placement Ghost Preview
      if (
        toolMode.kind === 'build' &&
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const tx = pointerRef.current.tileX;
        const ty = pointerRef.current.tileY;
        const { width, height } = getRotatedSize(toolMode.machineType, placementRotation);
        const check = canPlaceMachine(
          state,
          tx,
          ty,
          toolMode.machineType,
          placementRotation
        );

        if (isPowerNodeType(toolMode.machineType)) {
          const gx = (tx + width / 2) * tilePx;
          const gy = (ty + height / 2) * tilePx;
          ctx.beginPath();
          ctx.arc(gx, gy, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
          ctx.fillStyle = check.valid
            ? 'rgba(56, 189, 248, 0.07)'
            : 'rgba(239, 68, 68, 0.06)';
          ctx.fill();
          ctx.strokeStyle = check.valid
            ? 'rgba(56, 189, 248, 0.5)'
            : 'rgba(239, 68, 68, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = check.valid
          ? 'rgba(16, 185, 129, 0.32)'
          : 'rgba(239, 68, 68, 0.36)';
        ctx.fillRect(tx * tilePx, ty * tilePx, width * tilePx, height * tilePx);
        ctx.strokeStyle = check.valid ? '#10b981' : '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx * tilePx + 1, ty * tilePx + 1, width * tilePx - 2, height * tilePx - 2);

        // Draw ghost ports
        const tempMachine: MachineEntity = {
          id: 'ghost',
          type: toolMode.machineType,
          x: tx,
          y: ty,
          width,
          height,
          rotation: placementRotation,
          buffers: {
            water: 0,
            raw_coal: 0,
            raw_iron: 0,
            raw_gold: 0,
            liquid_iron: 0,
            liquid_gold: 0,
            iron_bar: 0,
            gold_bar: 0,
          },
          progress: 0,
          powerRatio: 1,
          isPowered: true,
          networkId: null,
          status: 'Active',
          smeltBoostTicks: 0,
          totalShipped: 0,
          pipeItem: null,
          pipeCount: 0,
          pipeProgress: 0,
          pipeFromDir: null,
          pipeLastOutDir: null,
          pipeStepCooldown: 0,
          pipeRedirectDir: null,
        };
        for (const p of getMachineWorldPorts(tempMachine)) {
          drawPortArrow(ctx, p.x * tilePx, p.y * tilePx, tilePx, p.dir, p.kind, true);
        }
      } else if (
        toolMode.kind === 'demolish' &&
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const target = getMachineAt(
          state.machines,
          pointerRef.current.tileX,
          pointerRef.current.tileY
        );
        if (target) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.fillRect(
            target.x * tilePx,
            target.y * tilePx,
            target.width * tilePx,
            target.height * tilePx
          );
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.strokeRect(
            target.x * tilePx + 1,
            target.y * tilePx + 1,
            target.width * tilePx - 2,
            target.height * tilePx - 2
          );
        }
      } else if (
        toolMode.kind === 'pipe_redirect' &&
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const target = getMachineAt(
          state.machines,
          pointerRef.current.tileX,
          pointerRef.current.tileY
        );
        if (target && isPipeMachine(target.type)) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
          ctx.fillRect(target.x * tilePx, target.y * tilePx, tilePx, tilePx);
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2;
          ctx.strokeRect(target.x * tilePx + 1, target.y * tilePx + 1, tilePx - 2, tilePx - 2);
        }
      }

      // 7. Smog Particles
      for (const s of state.smog) {
        const fade = 1 - s.age / s.maxAge;
        ctx.fillStyle = `rgba(71, 85, 105, ${s.alpha * fade})`;
        ctx.beginPath();
        ctx.arc(s.x * tilePx, s.y * tilePx, s.radius * tilePx, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Floating Popups (+Coins, +XP)
      for (const pop of state.popups) {
        const alpha = Math.max(0, 1 - pop.age / 1.25);
        const yLift = pop.age * tilePx * 0.7;
        ctx.font = `700 ${Math.max(11, Math.round(tilePx * 0.34))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
        ctx.fillText(pop.text, pop.x * tilePx + 1, pop.y * tilePx - yLift + 1);
        ctx.fillStyle =
          pop.tone === 'coin'
            ? `rgba(251, 191, 36, ${alpha})`
            : pop.tone === 'xp'
            ? `rgba(52, 211, 153, ${alpha})`
            : `rgba(248, 113, 113, ${alpha})`;
        ctx.fillText(pop.text, pop.x * tilePx, pop.y * tilePx - yLift);
      }

      ctx.restore();

      // Atmospheric pollution stage visuals at 25%, 50%, 75%, 100%
      if (state.pollution >= 25) {
        const p = state.pollution;
        if (p >= 100) {
          ctx.fillStyle = 'rgba(42, 34, 22, 0.34)';
          ctx.fillRect(0, 0, cw, ch);
        } else if (p >= 75) {
          ctx.fillStyle = 'rgba(56, 48, 34, 0.26)';
          ctx.fillRect(0, 0, cw, ch);
        } else if (p >= 50) {
          ctx.fillStyle = 'rgba(72, 62, 42, 0.17)';
          ctx.fillRect(0, 0, cw, ch);
        } else {
          ctx.fillStyle = 'rgba(84, 82, 62, 0.09)';
          ctx.fillRect(0, 0, cw, ch);
        }

        // Falling ash / soot flecks at 75% and 100%
        if (p >= 75) {
          const fleckCount = p >= 100 ? 48 : 24;
          ctx.fillStyle = p >= 100 ? 'rgba(217, 119, 6, 0.45)' : 'rgba(148, 163, 184, 0.38)';
          for (let i = 0; i < fleckCount; i++) {
            const fx = ((i * 97 + nowSec * (18 + (i % 5) * 6)) % cw);
            const fy = ((i * 61 + nowSec * (32 + (i % 4) * 9)) % ch);
            ctx.fillRect(fx, fy, 2, 2);
          }
        }

        // Toxic edge vignette + hazard border at 100%
        if (p >= 100) {
          const grad = ctx.createRadialGradient(
            cw / 2,
            ch / 2,
            Math.min(cw, ch) * 0.28,
            cw / 2,
            ch / 2,
            Math.max(cw, ch) * 0.72
          );
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(1, 'rgba(28, 18, 12, 0.55)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, cw, ch);

          const pulseAlpha = 0.35 + Math.sin(nowSec * 4) * 0.18;
          ctx.strokeStyle = `rgba(239, 68, 68, ${pulseAlpha})`;
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, cw - 4, ch - 4);
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [gameStateRef, toolMode, placementRotation, selectedMachineId, cameraRef]);

  const updatePointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    pointerRef.current.screenX = sx;
    pointerRef.current.screenY = sy;
    pointerRef.current.inside = true;
    const { tx, ty } = screenToWorld(sx, sy);
    pointerRef.current.tileX = tx;
    pointerRef.current.tileY = ty;
    return { sx, sy, tx, ty };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy, tx, ty } = updatePointerCoords(e);

    // Pan with Middle / Right click or Space+Left
    if (e.button === 1 || e.button === 2 || pointerRef.current.spaceHeld) {
      pointerRef.current.panning = true;
      pointerRef.current.panStartX = sx;
      pointerRef.current.panStartY = sy;
      pointerRef.current.camStartX = cameraRef.current.x;
      pointerRef.current.camStartY = cameraRef.current.y;
      return;
    }

    if (e.button !== 0) return;

    const state = gameStateRef.current;

    if (toolMode.kind === 'select') {
      const m = getMachineAt(state.machines, tx, ty);
      if (m) {
        onSelectMachine(m.id);
      } else {
        onSelectMachine(null);
        // Drag empty terrain in select mode pans smoothly
        pointerRef.current.panning = true;
        pointerRef.current.panStartX = sx;
        pointerRef.current.panStartY = sy;
        pointerRef.current.camStartX = cameraRef.current.x;
        pointerRef.current.camStartY = cameraRef.current.y;
      }
      return;
    }

    if (toolMode.kind === 'build') {
      onPlaceMachine(tx, ty);
      if (isPipeMachine(toolMode.machineType)) {
        pointerRef.current.paintingPipe = true;
      }
      return;
    }

    if (toolMode.kind === 'demolish') {
      onDemolishAt(tx, ty);
      pointerRef.current.erasing = true;
      return;
    }

    if (toolMode.kind === 'pipe_redirect') {
      const m = getMachineAt(state.machines, tx, ty);
      if (m && isPipeMachine(m.type)) {
        pointerRef.current.redirectPipeStart = { x: tx, y: ty };
        pointerRef.current.redirectDragged = false;
      }
      return;
    }

    if (toolMode.kind === 'wire') {
      const m = getMachineAt(state.machines, tx, ty);
      if (m && MACHINE_CATALOG[m.type].canWire) {
        pointerRef.current.wireStartId = m.id;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy, tx, ty } = updatePointerCoords(e);
    const state = gameStateRef.current;

    if (pointerRef.current.panning) {
      cameraRef.current.x =
        pointerRef.current.camStartX + (sx - pointerRef.current.panStartX);
      cameraRef.current.y =
        pointerRef.current.camStartY + (sy - pointerRef.current.panStartY);
      return;
    }

    if (
      pointerRef.current.paintingPipe &&
      toolMode.kind === 'build' &&
      isPipeMachine(toolMode.machineType)
    ) {
      if (canPlaceMachine(state, tx, ty, toolMode.machineType, 0).valid) {
        onPlaceMachine(tx, ty);
      }
    } else if (pointerRef.current.erasing && toolMode.kind === 'demolish') {
      if (getMachineAt(state.machines, tx, ty)) {
        onDemolishAt(tx, ty);
      }
    } else if (pointerRef.current.redirectPipeStart && toolMode.kind === 'pipe_redirect') {
      const start = pointerRef.current.redirectPipeStart;
      const dx = tx - start.x;
      const dy = ty - start.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        const dir: Direction =
          dy === -1 ? 0 : dx === 1 ? 1 : dy === 1 ? 2 : 3;
        onRedirectPipe(start.x, start.y, dir);
        pointerRef.current.redirectDragged = true;
        pointerRef.current.redirectPipeStart = { x: tx, y: ty };
      }
    }

    // Update hover feedback reason
    if (tx >= 0 && ty >= 0 && tx < GRID_COLS && ty < GRID_ROWS) {
      if (toolMode.kind === 'build') {
        const res = canPlaceMachine(state, tx, ty, toolMode.machineType, placementRotation);
        onHoverInfo({ tx, ty, reason: res.valid ? undefined : res.reason });
      } else if (toolMode.kind === 'pipe_redirect') {
        const target = getMachineAt(state.machines, tx, ty);
        if (target && isPipeMachine(target.type)) {
          const dirLabel =
            target.pipeRedirectDir === null
              ? 'Auto'
              : target.pipeRedirectDir === 0
              ? 'North'
              : target.pipeRedirectDir === 1
              ? 'East'
              : target.pipeRedirectDir === 2
              ? 'South'
              : 'West';
          onHoverInfo({ tx, ty, reason: `Pipe Flow: ${dirLabel} (Click or Drag)` });
        } else {
          onHoverInfo({ tx, ty, reason: 'Click or drag across a Pipe' });
        }
      } else if (toolMode.kind === 'demolish') {
        const target = getMachineAt(state.machines, tx, ty);
        if (target) {
          if (isPipeMachine(target.type)) {
            onHoverInfo({
              tx,
              ty,
              reason: `${MACHINE_CATALOG[target.type].name} · 100% Refund (+${MACHINE_CATALOG[target.type].cost}c)`,
            });
          } else {
            const totalInv = getTotalInventoryCount(state.inventory);
            onHoverInfo({
              tx,
              ty,
              reason:
                totalInv >= 20
                  ? 'Inventory Full (20/20) · No refund!'
                  : `Store in Inventory (${totalInv}/20)`,
            });
          }
        } else {
          onHoverInfo({ tx, ty });
        }
      } else if (toolMode.kind === 'wire' && pointerRef.current.wireStartId) {
        const hovered = getMachineAt(state.machines, tx, ty);
        if (hovered) {
          const wCheck = canConnectWire(state, pointerRef.current.wireStartId, hovered.id);
          onHoverInfo({ tx, ty, reason: wCheck.valid ? 'Release to connect' : wCheck.reason });
        } else {
          onHoverInfo({ tx, ty, reason: 'Drag to pole or machine' });
        }
      } else {
        onHoverInfo({ tx, ty });
      }
    } else {
      onHoverInfo(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { tx, ty } = updatePointerCoords(e);
    if (pointerRef.current.wireStartId && toolMode.kind === 'wire') {
      const target = getMachineAt(gameStateRef.current.machines, tx, ty);
      if (target) {
        onConnectWire(pointerRef.current.wireStartId, target.id);
      }
    } else if (
      pointerRef.current.redirectPipeStart &&
      !pointerRef.current.redirectDragged &&
      toolMode.kind === 'pipe_redirect'
    ) {
      const { x, y } = pointerRef.current.redirectPipeStart;
      onRedirectPipe(x, y);
    }
    pointerRef.current.panning = false;
    pointerRef.current.paintingPipe = false;
    pointerRef.current.erasing = false;
    pointerRef.current.wireStartId = null;
    pointerRef.current.redirectPipeStart = null;
    pointerRef.current.redirectDragged = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    const prevZoom = cam.zoom;
    const factor = e.deltaY < 0 ? 1.12 : 0.9;
    const nextZoom = Math.max(0.55, Math.min(2.5, prevZoom * factor));
    const scale = nextZoom / prevZoom;
    cam.x = sx - (sx - cam.x) * scale;
    cam.y = sy - (sy - cam.y) * scale;
    cam.zoom = nextZoom;
    onZoomChange?.(nextZoom);
  };

  return (
    <canvas
      ref={canvasRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        pointerRef.current.inside = false;
        pointerRef.current.panning = false;
        pointerRef.current.paintingPipe = false;
        pointerRef.current.erasing = false;
        onHoverInfo(null);
      }}
      onWheel={handleWheel}
      className="h-full w-full block cursor-crosshair touch-none pixelated"
    />
  );
};
