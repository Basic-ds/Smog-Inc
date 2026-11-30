import React, { useEffect, useRef, useState } from 'react';
import { getCanvasCursor } from '../game/cursors';
import {
  BASE_TILE_PX,
  createEmptyBuffers,
  DIR_VEC,
  getJunctionOpenDirs,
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
  hasWireBetween,
  resolveNormalPipeConnection,
  resolvePipeCarriedResource,
} from '../game/simulation';
import {
  getDirectionalPipeSprite,
  getJunctionPipeSprite,
  getMachineSprite,
  getPipeSprite,
  getTerrainSprite,
  getTruckSprite,
} from '../game/sprites';
import {
  Direction,
  EcoTier,
  GameState,
  MachineEntity,
  MachineType,
  ToolMode,
} from '../game/types';

function isPowerNodeType(type: MachineType): boolean {
  return (
    type === 'solar_panel' ||
    type === 'wind_turbine' ||
    type === 'steam_turbine' ||
    type === 'power_pole'
  );
}

export interface CanvasHoverInfo {
  tx: number;
  ty: number;
  screenX: number;
  screenY: number;
  machineId?: string;
  reason?: string;
}

interface GameCanvasProps {
  gameStateRef: React.MutableRefObject<GameState>;
  toolMode: ToolMode;
  placementRotation: Direction;
  selectedMachineId: string | null;
  cameraRef: React.MutableRefObject<{ x: number; y: number; zoom: number }>;
  onSelectMachine: (id: string | null) => void;
  onPlaceMachine: (x: number, y: number, overrideRotation?: Direction) => void;
  onRedirectPipe: (x: number, y: number, dir?: Direction | null) => void;
  onDemolishAt: (x: number, y: number) => void;
  onConnectWire: (fromId: string, toId: string) => void;
  onHoverInfo: (info: CanvasHoverInfo | null) => void;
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
  const animTimeRef = useRef<number>(0);
  const [isPanning, setIsPanning] = useState(false);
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

    const drawPipeArrowHead = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      tilePx: number,
      dir: Direction,
      colorOrForced: string | boolean = false
    ) => {
      const r = Math.max(5, tilePx * 0.20);
      const angle =
        dir === 0 ? -Math.PI / 2 : dir === 1 ? 0 : dir === 2 ? Math.PI / 2 : Math.PI;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.globalAlpha = 1.0;

      ctx.beginPath();
      ctx.moveTo(r * 1.05, 0);
      ctx.lineTo(-r * 0.72, -r * 0.94);
      ctx.lineTo(-r * 0.34, 0);
      ctx.lineTo(-r * 0.72, r * 0.94);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2.0, tilePx * 0.07);
      ctx.strokeStyle = '#090d16';
      ctx.stroke();
      ctx.fillStyle =
        typeof colorOrForced === 'string'
          ? colorOrForced
          : colorOrForced
          ? '#22d3ee'
          : '#fde047';
      ctx.fill();
      ctx.restore();
    };

    const frameGrid: (MachineEntity | undefined)[] = new Array(GRID_COLS * GRID_ROWS);
    const getFrameNb = (gx: number, gy: number): MachineEntity | undefined =>
      gx >= 0 && gx < GRID_COLS && gy >= 0 && gy < GRID_ROWS
        ? frameGrid[gy * GRID_COLS + gx]
        : undefined;

    let cachedEcoTier: EcoTier | null = null;
    let cachedGridRef: GameState['grid'] | null = null;
    let terrainCacheCanvas: HTMLCanvasElement | null = null;
    let lakeCoords: Array<{ x: number; y: number }> = [];
    let cachedGradW = 0;
    let cachedGradH = 0;
    let cachedToxicGrad: CanvasGradient | null = null;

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

      const drawIntersectionIndicators = (
        cx: number,
        cy: number,
        size: number,
        vertColor: string,
        horzColor: string
      ) => {
        const len = Math.max(10, size * 0.62);
        const thick = Math.max(3.5, size * 0.16);
        // Horizontal bar
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - len / 2 - 1, cy - thick / 2 - 1, len + 2, thick + 2);
        ctx.fillStyle = horzColor;
        ctx.fillRect(cx - len / 2, cy - thick / 2, len, thick);

        // Vertical bar overlapping in the middle
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - thick / 2 - 1, cy - len / 2 - 1, thick + 2, len + 2);
        ctx.fillStyle = vertColor;
        ctx.fillRect(cx - thick / 2, cy - len / 2, thick, len);
      };

      const resolveAxisColor = (
        pipe: MachineEntity,
        axisDirs: [Direction, Direction]
      ): string => {
        const isVertAxis = axisDirs[0] === 0 || axisDirs[0] === 2;
        if (isVertAxis && pipe.pipeVertItem && pipe.pipeVertCount > 0) {
          return RESOURCE_META[pipe.pipeVertItem].color;
        }
        if (!isVertAxis && pipe.pipeHorzItem && pipe.pipeHorzCount > 0) {
          return RESOURCE_META[pipe.pipeHorzItem].color;
        }
        for (let di = 0; di < axisDirs.length; di++) {
          const d = axisDirs[di];
          const vec = DIR_VEC[d];
          const nb = getFrameNb(pipe.x + vec.dx, pipe.y + vec.dy);
          if (!nb) continue;
          if (nb.type === 'pipe' && nb.pipeItem && nb.pipeCount > 0) {
            return RESOURCE_META[nb.pipeItem].color;
          }
          if (nb.type === 'pipe_intersection') {
            const laneItem = isVertAxis ? nb.pipeVertItem : nb.pipeHorzItem;
            const laneCount = isVertAxis ? nb.pipeVertCount : nb.pipeHorzCount;
            if (laneItem && laneCount > 0) {
              return RESOURCE_META[laneItem].color;
            }
          }
        }
        return '#64748b';
      };

      if (isPipeMachine(m.type)) {
        // Normal Pipe (v1.8.5): 1 connection (max 1 in, 1 out), v1.8.4 middle-of-tile visual,
        // directional arrow only on input, output, corner/turn, or forced redirect
        if (m.type === 'pipe') {
          const conn = resolveNormalPipeConnection(m, getFrameNb);
          const hasRedirect = m.pipeRedirectDir !== null;
          const isPipeTool = toolMode.kind === 'pipe_redirect';
          const forced = hasRedirect && isPipeTool;
          const showArrow =
            conn.outDir !== null &&
            (conn.isMachineInput ||
              conn.isMachineOutput ||
              conn.isCorner ||
              (isPipeTool && hasRedirect));
          const dirPipeSprite = getDirectionalPipeSprite(
            conn.arms,
            conn.outDir,
            showArrow,
            forced
          );
          ctx.drawImage(dirPipeSprite, x, y, tilePx, tilePx);
          if (showArrow && conn.outDir !== null) {
            const carried = resolvePipeCarriedResource(m, getFrameNb);
            const arrowColor =
              carried
                ? RESOURCE_META[carried].color
                : forced
                ? '#22d3ee'
                : '#fde047';
            drawPipeArrowHead(
              ctx,
              x + tilePx * 0.5,
              y + tilePx * 0.5,
              tilePx,
              conn.outDir,
              arrowColor
            );
          }

          if (m.pipeItem && m.pipeCount > 0) {
            const meta = RESOURCE_META[m.pipeItem];
            let offX = 0;
            let offY = 0;
            if (showArrow) {
              // Keep item pip strictly on incoming/outgoing pipe arms so it never overlaps the middle arrowhead
              if (m.pipeFromDir !== null && conn.outDir !== null && m.pipeProgress >= 0.5) {
                const ov = DIR_VEC[conn.outDir];
                const u = (m.pipeProgress - 0.5) * 2;
                const dist = 0.4 + u * 0.07;
                offX = ov.dx * dist;
                offY = ov.dy * dist;
              } else if (m.pipeFromDir !== null) {
                const fv = DIR_VEC[m.pipeFromDir];
                const u = Math.min(1, m.pipeProgress * 2);
                const dist = 0.47 - u * 0.07;
                offX = fv.dx * dist;
                offY = fv.dy * dist;
              } else if (conn.inDir !== null) {
                const iv = DIR_VEC[conn.inDir];
                offX = iv.dx * 0.42;
                offY = iv.dy * 0.42;
              } else if (conn.outDir !== null) {
                const ov = DIR_VEC[conn.outDir];
                offX = ov.dx * 0.42;
                offY = ov.dy * 0.42;
              }
            } else if (m.pipeFromDir !== null) {
              const fv = DIR_VEC[m.pipeFromDir];
              const t = 1 - m.pipeProgress;
              offX = fv.dx * 0.36 * t;
              offY = fv.dy * 0.36 * t;
            }
            const ix = (m.x + 0.5 + offX) * tilePx;
            const iy = (m.y + 0.5 + offY) * tilePx;
            const sz = Math.max(3, tilePx * (showArrow ? 0.15 : 0.21));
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
          return;
        }

        // 3-Way Junction Pipe (2->1 merge or 1->2 equal split, 1 item type)
        if (m.type === 'pipe_junction') {
          const juncSprite = getJunctionPipeSprite(m.rotation);
          ctx.drawImage(juncSprite, x, y, tilePx, tilePx);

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
          return;
        }

        // Straight-Through Intersection Pipe (N<->S / E<->W)
        let mask = 0;
        const dirs: Array<{ dir: Direction; bit: number }> = [
          { dir: 0, bit: 1 },
          { dir: 1, bit: 2 },
          { dir: 2, bit: 4 },
          { dir: 3, bit: 8 },
        ];
        for (let di = 0; di < dirs.length; di++) {
          const { dir, bit } = dirs[di];
          const vec = DIR_VEC[dir];
          const nb = getFrameNb(m.x + vec.dx, m.y + vec.dy);
          if (!nb) continue;
          if (isPipeMachine(nb.type) || nb.type === 'truck_depot') {
            mask |= bit;
          } else {
            const ports = getMachineWorldPorts(nb);
            for (let pi = 0; pi < ports.length; pi++) {
              if (ports[pi].nx === m.x && ports[pi].ny === m.y) {
                mask |= bit;
                break;
              }
            }
          }
        }
        const pipeSprite = getPipeSprite(mask, true);
        ctx.drawImage(pipeSprite, x, y, tilePx, tilePx);

        const isHovered =
          pointerRef.current.inside &&
          pointerRef.current.tileX === m.x &&
          pointerRef.current.tileY === m.y;
        const vertCol = isHovered ? '#3b82f6' : resolveAxisColor(m, [0, 2]);
        const horzCol = isHovered ? '#ef4444' : resolveAxisColor(m, [1, 3]);
        drawIntersectionIndicators(
          x + tilePx * 0.5,
          y + tilePx * 0.5,
          tilePx,
          vertCol,
          horzCol
        );

        const drawLaneItem = (
          item: MachineEntity['pipeVertItem'],
          count: number,
          progress: number,
          fromDir: Direction | null,
          badgeSide: 'top' | 'bottom'
        ) => {
          if (!item || count <= 0) return;
          const meta = RESOURCE_META[item];
          let offX = 0;
          let offY = 0;
          if (fromDir !== null) {
            const fv = DIR_VEC[fromDir];
            const t = 1 - progress;
            offX = fv.dx * 0.4 * t;
            offY = fv.dy * 0.4 * t;
          }
          const ix = (m.x + 0.5 + offX) * tilePx;
          const iy = (m.y + 0.5 + offY) * tilePx;
          const sz = Math.max(4, tilePx * 0.22);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(ix - sz / 2 - 1, iy - sz / 2 - 1, sz + 2, sz + 2);
          ctx.fillStyle = meta.color;
          ctx.fillRect(ix - sz / 2, iy - sz / 2, sz, sz);
          if (count > 1) {
            ctx.font = `700 ${Math.max(8, Math.round(tilePx * 0.22))}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'right';
            ctx.textBaseline = badgeSide === 'top' ? 'top' : 'bottom';
            const bx = (m.x + 0.94) * tilePx;
            const by = (m.y + (badgeSide === 'top' ? 0.06 : 0.96)) * tilePx;
            ctx.fillStyle = '#0f172a';
            ctx.fillText(`${count}`, bx + 1, by + 1);
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(`${count}`, bx, by);
          }
        };

        drawLaneItem(m.pipeHorzItem, m.pipeHorzCount, m.pipeHorzProgress, m.pipeHorzFromDir, 'bottom');
        drawLaneItem(m.pipeVertItem, m.pipeVertCount, m.pipeVertProgress, m.pipeVertFromDir, 'top');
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
      } else if (m.type === 'coal_drill' || m.type === 'iron_drill') {
        const oreColor = m.type === 'iron_drill' ? '#f97316' : '#334155';
        const oreRim = m.type === 'iron_drill' ? '#fdba74' : '#94a3b8';
        const sz = Math.max(4, tilePx * 0.22);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + tilePx * 0.14 - 1, y + tilePx * 0.14 - 1, sz + 2, sz + 2);
        ctx.fillStyle = oreColor;
        ctx.fillRect(x + tilePx * 0.14, y + tilePx * 0.14, sz, sz);
        ctx.fillStyle = oreRim;
        ctx.fillRect(
          x + tilePx * 0.14,
          y + tilePx * 0.14,
          Math.max(2, sz * 0.45),
          Math.max(2, sz * 0.45)
        );

        if (m.status === 'Active') {
          const pulse = Math.sin(nowSec * 14) * tilePx * 0.04;
          ctx.fillStyle = oreColor;
          ctx.fillRect(x + tilePx * 0.42, y + tilePx * 0.32 + pulse, tilePx * 0.16, tilePx * 0.16);
        }
      } else if (m.type === 'water_pump') {
        const hasWater = m.buffers.water > 0 || m.status === 'Active';
        if (hasWater) {
          const sz = Math.max(5, tilePx * 0.24);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + tilePx * 0.38 - 1, y + tilePx * 0.38 - 1, sz + 2, sz + 2);
          ctx.fillStyle = m.buffers.water > 0 ? '#38bdf8' : '#0284c7';
          ctx.fillRect(x + tilePx * 0.38, y + tilePx * 0.38, sz, sz);
        }
      } else if (m.type === 'discharge_pipe') {
        if (m.status === 'Active') {
          const r = (Math.sin(nowSec * 6) * 0.08 + 0.24) * tilePx;
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + tilePx * 0.5 - r, y + tilePx * 0.5 - r, r * 2, r * 2);
        }
      } else if (m.type === 'dig_site') {
        if (m.buffers.rich_soil > 0 || m.status === 'Active') {
          const sz = Math.max(5, tilePx * 0.24);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + drawW * 0.26 - 1, y + drawH * 0.58 - 1, sz + 2, sz + 2);
          ctx.fillStyle = '#92400e';
          ctx.fillRect(x + drawW * 0.26, y + drawH * 0.58, sz, sz);
        }
      } else if (m.type === 'trommel') {
        ctx.save();
        ctx.translate(x + drawW / 2, y + drawH / 2);
        ctx.rotate((m.rotation * Math.PI) / 2);
        const bw = MACHINE_CATALOG.trommel.baseWidth * tilePx;
        const bh = MACHINE_CATALOG.trommel.baseHeight * tilePx;
        // Rotary drum animation in middle bay
        if (m.status === 'Active') {
          const offset = (nowSec * 12) % (tilePx * 0.28);
          ctx.fillStyle = '#cbd5e1';
          for (let i = -2; i <= 2; i++) {
            const rx = i * tilePx * 0.18 + offset - tilePx * 0.14;
            if (rx > -bw * 0.14 && rx < bw * 0.14) {
              ctx.fillRect(rx, -bh * 0.22, 2, bh * 0.44);
            }
          }
        }
        // Waste warning indicator if dirt or recycled_water is full
        if (m.buffers.dirt >= 6 || m.buffers.recycled_water >= 6) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-tilePx * 0.12, -bh * 0.3, tilePx * 0.24, tilePx * 0.16);
        }
        // Gold pan glint on right bay when holding raw_gold
        if (m.buffers.raw_gold > 0) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(bw * 0.28, -bh * 0.16, tilePx * 0.22, tilePx * 0.22);
        }
        ctx.restore();
      } else if (m.type === 'boiler') {
        ctx.save();
        ctx.translate(x + drawW / 2, y + drawH / 2);
        ctx.rotate((m.rotation * Math.PI) / 2);
        const bw = MACHINE_CATALOG.boiler.baseWidth * tilePx;
        const bh = MACHINE_CATALOG.boiler.baseHeight * tilePx;
        if (m.status === 'Active') {
          const glow = 0.65 + Math.sin(nowSec * 10) * 0.25;
          ctx.fillStyle = `rgba(251, 146, 60, ${glow})`;
          ctx.fillRect(-bw * 0.34, -bh * 0.2, bw * 0.18, bh * 0.4);
        }
        if (m.buffers.high_pressure_steam > 0) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(bw * 0.14, -bh * 0.18, bw * 0.18, bh * 0.36);
        }
        ctx.restore();
      } else if (m.type === 'steam_turbine') {
        ctx.save();
        ctx.translate(x + drawW / 2, y + drawH / 2);
        ctx.rotate((m.rotation * Math.PI) / 2);
        // Spinning dynamo rotor on right half
        const rotorCx = drawW * 0.22;
        const rotorCy = 0;
        const bladeR = drawW * 0.14;
        const angle = m.status === 'Active' ? nowSec * 9 : 0.3;
        ctx.save();
        ctx.translate(rotorCx, rotorCy);
        ctx.rotate(angle);
        ctx.strokeStyle = m.status === 'Active' ? '#38bdf8' : '#64748b';
        ctx.lineWidth = Math.max(2, tilePx * 0.08);
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -bladeR);
          ctx.stroke();
        }
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();

        if (m.buffers.recycled_water > 0) {
          ctx.fillStyle = m.buffers.recycled_water >= 8 ? '#ef4444' : '#2dd4bf';
          ctx.fillRect(-drawW * 0.34, drawH * 0.14, drawW * 0.16, drawH * 0.16);
        }
        ctx.restore();
      } else if (m.type === 'ore_smelter') {
        const pip = Math.max(4, tilePx * 0.17);
        const slotPositions = [
          {
            active: m.buffers.water > 0,
            color: '#38bdf8',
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
                ? '#facc15'
                : '#f97316',
            ox: 0.2,
            oy: 0.54,
          },
          {
            active: m.buffers.raw_coal > 0 || m.smeltBoostTicks > 0,
            color: '#334155',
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
        const isGold = m.buffers.raw_gold > 0 || m.buffers.liquid_gold > 0;
        const isIron = m.buffers.raw_iron > 0 || m.buffers.liquid_iron > 0;
        if (isGold || isIron) {
          ctx.fillStyle = isGold ? '#facc15' : '#f97316';
          ctx.fillRect(x + drawW * 0.62, y + drawH * 0.32, drawW * 0.22, drawH * 0.36);
        }
      } else if (m.type === 'molder') {
        const isGold = m.buffers.liquid_gold > 0 || m.buffers.gold_bar > 0;
        const isIron =
          m.buffers.liquid_iron > 0 ||
          m.buffers.iron_bar > 0 ||
          m.buffers.iron_bolt > 0 ||
          m.buffers.iron_plate > 0;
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
        // Selected recipe indicator tag (BOLT / BAR / PLT)
        const tag =
          m.molderRecipe === 'bolt' ? 'BLT' : m.molderRecipe === 'plate' ? 'PLT' : 'BAR';
        ctx.font = `700 ${Math.max(8, Math.round(tilePx * 0.2))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(tag, x + drawW - 3, y + 4);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(tag, x + drawW - 4, y + 3);
      } else if (m.type === 'truck_depot') {
        const crateColors: string[] = [];
        for (let i = 0; i < m.buffers.gold_bar && crateColors.length < 10; i++) crateColors.push('#facc15');
        for (let i = 0; i < m.buffers.iron_bar && crateColors.length < 10; i++) crateColors.push('#e2e8f0');
        for (let i = 0; i < m.buffers.iron_plate && crateColors.length < 10; i++) crateColors.push('#cbd5e1');
        for (let i = 0; i < m.buffers.iron_bolt && crateColors.length < 10; i++) crateColors.push('#94a3b8');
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
        const cargo =
          m.buffers.raw_coal +
          m.buffers.iron_bolt +
          m.buffers.iron_plate +
          m.buffers.iron_bar +
          m.buffers.gold_bar;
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

      // Status micro-bar / unpowered / waste-full badge
      if (m.status === 'Unpowered' || m.status === 'Waste Full') {
        const bx = x + drawW - tilePx * 0.36;
        const by = y + tilePx * 0.06;
        const bs = Math.max(9, tilePx * 0.3);
        ctx.fillStyle = m.status === 'Waste Full' ? '#ea580c' : '#dc2626';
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
        m.type !== 'power_pole' &&
        m.type !== 'discharge_pipe'
      ) {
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
      const state = gameStateRef.current;
      const isPlaying = state.mode === 'PLAYING';
      if (isPlaying) {
        animTimeRef.current += dt * state.simSpeed;
      }
      const nowSec = animTimeRef.current;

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

      // Keyboard pan (disabled when paused / menu open)
      if (isPlaying) {
        const panSpeed = 420 * dt;
        const keys = keysRef.current;
        if (keys.has('w') || keys.has('arrowup')) cameraRef.current.y += panSpeed;
        if (keys.has('s') || keys.has('arrowdown')) cameraRef.current.y -= panSpeed;
        if (keys.has('a') || keys.has('arrowleft')) cameraRef.current.x += panSpeed;
        if (keys.has('d') || keys.has('arrowright')) cameraRef.current.x -= panSpeed;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const cw = canvas.width / dpr;
      const ch = canvas.height / dpr;
      const cam = cameraRef.current;
      const tilePx = RENDER_TILE_PX * cam.zoom;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.imageSmoothingEnabled = false;

      // Clear background
      ctx.fillStyle = '#0d1512';
      ctx.fillRect(0, 0, cw, ch);

      const camX = Math.round(cam.x);
      const camY = Math.round(cam.y);

      // Visible world tile bounds for frustum culling
      const visMinX = Math.max(0, Math.floor(-camX / tilePx) - 1);
      const visMaxX = Math.min(GRID_COLS - 1, Math.ceil((cw - camX) / tilePx) + 1);
      const visMinY = Math.max(0, Math.floor(-camY / tilePx) - 1);
      const visMaxY = Math.min(GRID_ROWS - 1, Math.ceil((ch - camY) / tilePx) + 1);

      ctx.save();
      ctx.translate(camX, camY);

      // 1. Static Terrain Grid (cached offscreen per ecoTier: 1 drawImage instead of 1536 per frame)
      if (!terrainCacheCanvas || cachedEcoTier !== state.ecoTier || cachedGridRef !== state.grid) {
        if (!terrainCacheCanvas) {
          terrainCacheCanvas = document.createElement('canvas');
          terrainCacheCanvas.width = GRID_COLS * BASE_TILE_PX;
          terrainCacheCanvas.height = GRID_ROWS * BASE_TILE_PX;
        }
        const tctx = terrainCacheCanvas.getContext('2d')!;
        tctx.imageSmoothingEnabled = false;
        const rebuildLakes = cachedGridRef !== state.grid;
        if (rebuildLakes) lakeCoords = [];
        for (let y = 0; y < GRID_ROWS; y++) {
          for (let x = 0; x < GRID_COLS; x++) {
            const cell = state.grid[y][x];
            if (rebuildLakes && cell.terrain === 'lake') {
              lakeCoords.push({ x, y });
            }
            const sprite = getTerrainSprite(cell.terrain, cell.variant, state.ecoTier);
            tctx.drawImage(
              sprite,
              x * BASE_TILE_PX,
              y * BASE_TILE_PX,
              BASE_TILE_PX,
              BASE_TILE_PX
            );
          }
        }
        cachedEcoTier = state.ecoTier;
        cachedGridRef = state.grid;
      }
      ctx.drawImage(
        terrainCacheCanvas,
        0,
        0,
        GRID_COLS * tilePx,
        GRID_ROWS * tilePx
      );

      // Lake shimmer (only iterate precomputed lake tiles inside viewport)
      if (lakeCoords.length > 0) {
        ctx.fillStyle =
          state.ecoTier === 'Clean'
            ? 'rgba(186, 230, 253, 0.28)'
            : 'rgba(203, 213, 225, 0.18)';
        const shW = tilePx * 0.35;
        const shH = Math.max(1.5, tilePx * 0.06);
        for (let li = 0; li < lakeCoords.length; li++) {
          const lc = lakeCoords[li];
          if (lc.x < visMinX || lc.x > visMaxX || lc.y < visMinY || lc.y > visMaxY) continue;
          const shimmer = Math.sin(nowSec * 2.2 + lc.x * 0.9 + lc.y * 0.7);
          if (shimmer > 0.72) {
            ctx.fillRect(
              lc.x * tilePx + tilePx * 0.25,
              lc.y * tilePx + tilePx * 0.45,
              shW,
              shH
            );
          }
        }
      }

      // Subtle buildable grid hairlines (single batched path + stroke)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1;
      const gStartX = Math.max(2, visMinX);
      const gEndX = Math.min(GRID_COLS - 2, visMaxX);
      const gStartY = Math.max(2, visMinY);
      const gEndY = Math.min(GRID_ROWS - 2, visMaxY);
      ctx.beginPath();
      for (let x = gStartX; x <= gEndX; x++) {
        const px = x * tilePx;
        ctx.moveTo(px, 2 * tilePx);
        ctx.lineTo(px, (GRID_ROWS - 2) * tilePx);
      }
      for (let y = gStartY; y <= gEndY; y++) {
        const py = y * tilePx;
        ctx.moveTo(2 * tilePx, py);
        ctx.lineTo((GRID_COLS - 2) * tilePx, py);
      }
      ctx.stroke();

      // 2. Build O(1) spatial grid + partition machines once per frame, then draw visible ones
      frameGrid.fill(undefined);
      const framePipes: MachineEntity[] = [];
      const frameNonPipes: MachineEntity[] = [];
      for (const id in state.machines) {
        const m = state.machines[id];
        for (let dy = 0; dy < m.height; dy++) {
          const rowOffset = (m.y + dy) * GRID_COLS + m.x;
          for (let dx = 0; dx < m.width; dx++) {
            frameGrid[rowOffset + dx] = m;
          }
        }
        // Viewport culling
        if (
          m.x + m.width - 1 < visMinX ||
          m.x > visMaxX ||
          m.y + m.height - 1 < visMinY ||
          m.y > visMaxY
        ) {
          continue;
        }
        if (isPipeMachine(m.type)) {
          framePipes.push(m);
        } else {
          frameNonPipes.push(m);
        }
      }

      for (let i = 0; i < framePipes.length; i++) {
        drawMachineRotated(ctx, framePipes[i], tilePx, nowSec);
      }
      for (let i = 0; i < frameNonPipes.length; i++) {
        drawMachineRotated(ctx, frameNonPipes[i], tilePx, nowSec);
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

          if (spec.powerDelta < 0) {
            const reqW = Math.abs(spec.powerDelta);
            const recvW = Math.round(m.powerReceivedW);
            const sufficient = m.powerReceivedW + 0.001 >= reqW;
            const txt = `${recvW}/${reqW}W`;
            ctx.font = `700 ${Math.max(9, Math.round(tilePx * 0.24))}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle = '#0f172a';
            ctx.fillText(txt, c.cx * tilePx + 1, m.y * tilePx - 1);
            ctx.fillStyle = sufficient ? '#34d399' : '#f87171';
            ctx.fillText(txt, c.cx * tilePx, m.y * tilePx - 2);
          }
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
          let isDisconnectPreview = false;
          if (hovered && hovered.id !== startId) {
            if (hasWireBetween(state.wires, startId, hovered.id)) {
              lineColor = '#f97316';
              isDisconnectPreview = true;
            } else {
              const check = canConnectWire(state, startId, hovered.id);
              lineColor = check.valid ? '#10b981' : '#ef4444';
            }
          }
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(endWx, endWy);
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 2.5;
          if (isDisconnectPreview) ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 5b. Hover Radius for Power Sources & Power Poles (hovering pole also faintly reveals other power machines' radii)
      if (
        isPlaying &&
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const hoveredNode = getFrameNb(
          pointerRef.current.tileX,
          pointerRef.current.tileY
        );
        const alreadyDrawingWireRing =
          toolMode.kind === 'wire' &&
          hoveredNode &&
          pointerRef.current.wireStartId === hoveredNode.id;

        if (hoveredNode && isPowerNodeType(hoveredNode.type)) {
          if (hoveredNode.type === 'power_pole') {
            for (const other of Object.values(state.machines)) {
              if (other.id === hoveredNode.id || !isPowerNodeType(other.type)) continue;
              const oc = getMachineCenter(other);
              ctx.beginPath();
              ctx.arc(oc.cx * tilePx, oc.cy * tilePx, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.065)';
              ctx.fill();
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
              ctx.lineWidth = 1.6;
              ctx.setLineDash([5, 4]);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
          if (!alreadyDrawingWireRing) {
            const hc = getMachineCenter(hoveredNode);
            const hx = hc.cx * tilePx;
            const hy = hc.cy * tilePx;
            ctx.beginPath();
            ctx.arc(hx, hy, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // 6. Placement Ghost Preview
      if (
        isPlaying &&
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
          if (toolMode.machineType === 'power_pole') {
            for (const other of Object.values(state.machines)) {
              if (!isPowerNodeType(other.type)) continue;
              const oc = getMachineCenter(other);
              ctx.beginPath();
              ctx.arc(oc.cx * tilePx, oc.cy * tilePx, MAX_WIRE_RANGE * tilePx, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.065)';
              ctx.fill();
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
              ctx.lineWidth = 1.6;
              ctx.setLineDash([5, 4]);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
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

        const tempMachine: MachineEntity = {
          id: 'ghost',
          type: toolMode.machineType,
          x: tx,
          y: ty,
          width,
          height,
          rotation: placementRotation,
          buffers: createEmptyBuffers(),
          progress: 0,
          powerRatio: 1,
          powerReceivedW: 0,
          isPowered: true,
          networkId: null,
          status: 'Active',
          smeltBoostTicks: 0,
          steamTimer: 0,
          molderRecipe: 'bar',
          totalShipped: 0,
          pipeItem: null,
          pipeCount: 0,
          pipeProgress: 0,
          pipeFromDir: null,
          pipeLastOutDir: null,
          pipeStepCooldown: 0,
          pipeRedirectDir: null,
          pipeVertItem: null,
          pipeVertCount: 0,
          pipeVertProgress: 0,
          pipeVertFromDir: null,
          pipeVertStepCooldown: 0,
          pipeHorzItem: null,
          pipeHorzCount: 0,
          pipeHorzProgress: 0,
          pipeHorzFromDir: null,
          pipeHorzStepCooldown: 0,
        };

        if (toolMode.machineType === 'pipe') {
          const ghostConn = resolveNormalPipeConnection(tempMachine, getFrameNb);
          const showGhostArrow =
            ghostConn.outDir !== null &&
            (ghostConn.isMachineInput || ghostConn.isMachineOutput || ghostConn.isCorner);
          const ghostSprite = getDirectionalPipeSprite(
            ghostConn.arms,
            ghostConn.outDir,
            showGhostArrow,
            false
          );
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(ghostSprite, tx * tilePx, ty * tilePx, tilePx, tilePx);
          if (showGhostArrow && ghostConn.outDir !== null) {
            drawPipeArrowHead(
              ctx,
              (tx + 0.5) * tilePx,
              (ty + 0.5) * tilePx,
              tilePx,
              ghostConn.outDir,
              false
            );
          }
          ctx.restore();
        } else if (toolMode.machineType === 'pipe_junction') {
          const ghostSprite = getJunctionPipeSprite(placementRotation);
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(ghostSprite, tx * tilePx, ty * tilePx, tilePx, tilePx);
          ctx.restore();
        } else if (toolMode.machineType === 'pipe_intersection') {
          const len = Math.max(10, tilePx * 0.62);
          const thick = Math.max(3.5, tilePx * 0.16);
          const cx = (tx + 0.5) * tilePx;
          const cy = (ty + 0.5) * tilePx;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx - len / 2 - 1, cy - thick / 2 - 1, len + 2, thick + 2);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(cx - len / 2, cy - thick / 2, len, thick);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx - thick / 2 - 1, cy - len / 2 - 1, thick + 2, len + 2);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(cx - thick / 2, cy - len / 2, thick, len);
        }

        // Draw ghost ports
        for (const p of getMachineWorldPorts(tempMachine)) {
          drawPortArrow(ctx, p.x * tilePx, p.y * tilePx, tilePx, p.dir, p.kind, true);
        }
      } else if (
        toolMode.kind === 'demolish' &&
        pointerRef.current.inside &&
        pointerRef.current.tileX >= 0 &&
        pointerRef.current.tileY >= 0
      ) {
        const target = getFrameNb(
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
        const target = getFrameNb(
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

      // 7. Smog Particles (viewport culled)
      for (let i = 0; i < state.smog.length; i++) {
        const s = state.smog[i];
        if (s.x < visMinX - 1 || s.x > visMaxX + 1 || s.y < visMinY - 1 || s.y > visMaxY + 1) continue;
        const fade = 1 - s.age / s.maxAge;
        ctx.fillStyle = `rgba(71, 85, 105, ${s.alpha * fade})`;
        ctx.beginPath();
        ctx.arc(s.x * tilePx, s.y * tilePx, s.radius * tilePx, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Floating Popups (+Coins, +XP)
      if (state.popups.length > 0) {
        ctx.font = `700 ${Math.max(11, Math.round(tilePx * 0.34))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        for (let i = 0; i < state.popups.length; i++) {
          const pop = state.popups[i];
          const alpha = Math.max(0, 1 - pop.age / 1.25);
          const yLift = pop.age * tilePx * 0.7;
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
            const fx = (i * 97 + nowSec * (18 + (i % 5) * 6)) % cw;
            const fy = (i * 61 + nowSec * (32 + (i % 4) * 9)) % ch;
            ctx.fillRect(fx, fy, 2, 2);
          }
        }

        // Toxic edge vignette + hazard border at 100% (gradient cached by viewport size)
        if (p >= 100) {
          if (!cachedToxicGrad || cachedGradW !== cw || cachedGradH !== ch) {
            cachedGradW = cw;
            cachedGradH = ch;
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
            cachedToxicGrad = grad;
          }
          ctx.fillStyle = cachedToxicGrad;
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
    if (gameStateRef.current.mode !== 'PLAYING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy, tx, ty } = updatePointerCoords(e);

    // Pan with Middle / Right click or Space+Left
    if (e.button === 1 || e.button === 2 || pointerRef.current.spaceHeld) {
      pointerRef.current.panning = true;
      setIsPanning(true);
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
        setIsPanning(true);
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
    if (gameStateRef.current.mode !== 'PLAYING') return;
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
      if (canPlaceMachine(state, tx, ty, toolMode.machineType, placementRotation).valid) {
        onPlaceMachine(tx, ty, placementRotation);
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

    // Update hover feedback & machine info readout
    if (tx >= 0 && ty >= 0 && tx < GRID_COLS && ty < GRID_ROWS) {
      const hoveredMachine = getMachineAt(state.machines, tx, ty);
      const base = {
        tx,
        ty,
        screenX: sx,
        screenY: sy,
        machineId: hoveredMachine?.id,
      };
      if (toolMode.kind === 'build') {
        const res = canPlaceMachine(state, tx, ty, toolMode.machineType, placementRotation);
        onHoverInfo({ ...base, reason: res.valid ? undefined : res.reason });
      } else if (toolMode.kind === 'pipe_redirect') {
        if (hoveredMachine && hoveredMachine.type === 'pipe_intersection') {
          onHoverInfo({ ...base, reason: 'Intersection: Straight N↔S / E↔W only' });
        } else if (hoveredMachine && hoveredMachine.type === 'pipe_junction') {
          const arms = getJunctionOpenDirs(hoveredMachine.rotation)
            .map((d) => ['N', 'E', 'S', 'W'][d])
            .join('/');
          onHoverInfo({ ...base, reason: `Junction: Open ${arms} (Click to rotate)` });
        } else if (hoveredMachine && hoveredMachine.type === 'pipe') {
          const dirLabel =
            hoveredMachine.pipeRedirectDir === null
              ? 'Auto'
              : hoveredMachine.pipeRedirectDir === 0
              ? 'North'
              : hoveredMachine.pipeRedirectDir === 1
              ? 'East'
              : hoveredMachine.pipeRedirectDir === 2
              ? 'South'
              : 'West';
          onHoverInfo({ ...base, reason: `Pipe Flow: ${dirLabel} (Click or Drag)` });
        } else {
          onHoverInfo({ ...base, reason: 'Click or drag across a Pipe' });
        }
      } else if (toolMode.kind === 'demolish') {
        if (hoveredMachine) {
          if (isPipeMachine(hoveredMachine.type)) {
            onHoverInfo({
              ...base,
              reason: `${MACHINE_CATALOG[hoveredMachine.type].name} · 100% Refund (+${MACHINE_CATALOG[hoveredMachine.type].cost}c)`,
            });
          } else {
            const totalInv = getTotalInventoryCount(state.inventory);
            onHoverInfo({
              ...base,
              reason:
                totalInv >= 20
                  ? 'Inventory Full (20/20) · No refund!'
                  : `Store in Inventory (${totalInv}/20)`,
            });
          }
        } else {
          onHoverInfo(base);
        }
      } else if (toolMode.kind === 'wire' && pointerRef.current.wireStartId) {
        if (hoveredMachine && hoveredMachine.id !== pointerRef.current.wireStartId) {
          if (hasWireBetween(state.wires, pointerRef.current.wireStartId, hoveredMachine.id)) {
            onHoverInfo({ ...base, reason: 'Release to remove cable connection' });
          } else {
            const wCheck = canConnectWire(state, pointerRef.current.wireStartId, hoveredMachine.id);
            onHoverInfo({ ...base, reason: wCheck.valid ? 'Release to connect' : wCheck.reason });
          }
        } else {
          onHoverInfo({ ...base, reason: 'Drag to pole or machine' });
        }
      } else {
        onHoverInfo(base);
      }
    } else {
      onHoverInfo(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameStateRef.current.mode === 'PLAYING') {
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
    }
    pointerRef.current.panning = false;
    setIsPanning(false);
    pointerRef.current.paintingPipe = false;
    pointerRef.current.erasing = false;
    pointerRef.current.wireStartId = null;
    pointerRef.current.redirectPipeStart = null;
    pointerRef.current.redirectDragged = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (gameStateRef.current.mode !== 'PLAYING') return;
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
        setIsPanning(false);
        pointerRef.current.paintingPipe = false;
        pointerRef.current.erasing = false;
        onHoverInfo(null);
      }}
      onWheel={handleWheel}
      style={{ cursor: getCanvasCursor(toolMode, isPanning) }}
      className="h-full w-full block touch-none pixelated"
    />
  );
};
