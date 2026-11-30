import { useCallback, useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { BuildDock } from './components/BuildDock';
import { BuildItemHoverPanel } from './components/BuildItemHoverPanel';
import { CanvasHoverInfo, GameCanvas } from './components/GameCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { soundFX } from './game/audio';
import {
  createEmptyBuffers,
  createEmptyInventory,
  getJunctionOpenDirs,
  GRID_COLS,
  GRID_ROWS,
  isPipeMachine,
  MACHINE_CATALOG,
  MAX_MACHINE_INVENTORY,
  RENDER_TILE_PX,
  RESOURCE_META,
  STORAGE_KEY,
  UNLOCK_MILESTONES,
} from './game/constants';
import { INSPECT_CURSOR } from './game/cursors';
import {
  canConnectWire,
  canPlaceMachine,
  createInitialGameState,
  createMachineEntity,
  getMachineAt,
  getTotalInventoryCount,
  hasWireBetween,
  nextId,
  solvePowerGrid,
  stepSimulation,
} from './game/simulation';
import {
  Direction,
  EcoTier,
  GameState,
  GameStateMode,
  InventoryMachineType,
  MachineEntity,
  MachineInventory,
  MachineType,
  MolderRecipe,
  PowerWire,
  ResourceType,
  ToolMode,
} from './game/types';

interface SavedPayload {
  coins: number;
  xp: number;
  inventory?: MachineInventory;
  pollution: number;
  machines: Record<string, MachineEntity>;
  wires: PowerWire[];
}

function loadSavedPayload(): SavedPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPayload;
    if (!parsed || typeof parsed.coins !== 'number' || !parsed.machines) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const gameStateRef = useRef<GameState>(createInitialGameState());
  const cameraRef = useRef<{ x: number; y: number; zoom: number }>({
    x: 40,
    y: 20,
    zoom: 0.9,
  });
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [hasSavedFactory, setHasSavedFactory] = useState<boolean>(() => !!loadSavedPayload());
  const [toolMode, setToolMode] = useState<ToolMode>({ kind: 'select' });
  const [placementRotation, setPlacementRotation] = useState<Direction>(0);
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [mapZoom, setMapZoom] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<CanvasHoverInfo | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [hoveredBuildItem, setHoveredBuildItem] = useState<MachineType | null>(null);

  // Synced HUD state snapshot
  const [hud, setHud] = useState<{
    mode: GameStateMode;
    simSpeed: 1 | 2;
    coins: number;
    xp: number;
    inventory: MachineInventory;
    inventoryCount: number;
    totalSupplyW: number;
    totalDemandW: number;
    pollution: number;
    ecoTier: EcoTier;
    efficiency: number;
    tick: number;
  }>({
    mode: 'TITLE_MENU',
    simSpeed: 1,
    coins: gameStateRef.current.coins,
    xp: gameStateRef.current.xp,
    inventory: createEmptyInventory(),
    inventoryCount: 0,
    totalSupplyW: 0,
    totalDemandW: 0,
    pollution: 0,
    ecoTier: 'Clean',
    efficiency: 1,
    tick: 0,
  });

  const lastUnlockedXpRef = useRef<number>(0);
  const lastPollutionTierRef = useRef<EcoTier>('Clean');
  const selectedMachineIdRef = useRef<string | null>(selectedMachineId);
  selectedMachineIdRef.current = selectedMachineId;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const syncHudFromRef = useCallback(() => {
    const s = gameStateRef.current;
    const invCount = getTotalInventoryCount(s.inventory);
    const hasInspector = selectedMachineIdRef.current !== null;

    setHud((prev) => {
      if (
        !hasInspector &&
        prev.mode === s.mode &&
        prev.simSpeed === s.simSpeed &&
        prev.coins === s.coins &&
        prev.xp === s.xp &&
        prev.inventoryCount === invCount &&
        prev.totalSupplyW === s.totalSupplyW &&
        prev.totalDemandW === s.totalDemandW &&
        prev.ecoTier === s.ecoTier &&
        prev.efficiency === s.efficiency &&
        Math.round(prev.pollution * 10) === Math.round(s.pollution * 10)
      ) {
        return prev;
      }
      return {
        mode: s.mode,
        simSpeed: s.simSpeed,
        coins: s.coins,
        xp: s.xp,
        inventory: prev.inventoryCount === invCount && !hasInspector ? prev.inventory : { ...s.inventory },
        inventoryCount: invCount,
        totalSupplyW: s.totalSupplyW,
        totalDemandW: s.totalDemandW,
        pollution: s.pollution,
        ecoTier: s.ecoTier,
        efficiency: s.efficiency,
        tick: s.tickCount,
      };
    });

    // Check newly reached unlock milestones for notification
    for (const m of UNLOCK_MILESTONES) {
      if (m.xp > 0 && s.xp >= m.xp && lastUnlockedXpRef.current < m.xp) {
        lastUnlockedXpRef.current = m.xp;
        showToast(`Unlocked: ${m.title}`);
      }
    }

    // Notify when crossing 25%, 50%, 75%, 100% pollution tiers
    if (s.ecoTier !== lastPollutionTierRef.current) {
      lastPollutionTierRef.current = s.ecoTier;
      if (s.ecoTier === 'Hazy') showToast('Pollution reached 25% — Air Hazy (85% Eff)');
      else if (s.ecoTier === 'Polluted') showToast('Pollution reached 50% — Forest & Lake Polluted (70% Eff)');
      else if (s.ecoTier === 'Severe') showToast('Pollution reached 75% — Severe Smog & Ash (55% Eff)');
      else if (s.ecoTier === 'Toxic') showToast('Pollution reached 100% — TOXIC CRITICAL (40% Eff)');
    }
  }, [showToast]);

  const centerCamera = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const mapW = GRID_COLS * RENDER_TILE_PX;
    const mapH = GRID_ROWS * RENDER_TILE_PX;
    const fitZoom = Math.min(vw / (mapW + 40), (vh - 110) / (mapH + 40), 1.05);
    const zoom = Math.max(0.55, Number(fitZoom.toFixed(2)));
    cameraRef.current = {
      x: Math.round((vw - mapW * zoom) / 2),
      y: Math.round((vh - 110 - mapH * zoom) / 2),
      zoom,
    };
    setMapZoom(zoom);
  }, []);

  const applyMapZoom = useCallback((nextZoomRaw: number) => {
    const el = viewportRef.current;
    const cam = cameraRef.current;
    const prevZoom = cam.zoom;
    const nextZoom = Math.max(0.55, Math.min(2.5, Number(nextZoomRaw.toFixed(2))));
    if (el) {
      const cx = el.clientWidth / 2;
      const cy = el.clientHeight / 2;
      const scale = nextZoom / prevZoom;
      cam.x = cx - (cx - cam.x) * scale;
      cam.y = cy - (cy - cam.y) * scale;
    }
    cam.zoom = nextZoom;
    setMapZoom(nextZoom);
  }, []);

  useEffect(() => {
    centerCamera();
    window.addEventListener('resize', centerCamera);
    return () => window.removeEventListener('resize', centerCamera);
  }, [centerCamera]);

  // Simulation interval (200ms) + Auto-save every 3s (only when state changed)
  useEffect(() => {
    let lastSavedSig = '';
    const interval = setInterval(() => {
      const s = gameStateRef.current;
      if (s.mode === 'PLAYING') {
        stepSimulation(s, 0.2);
        syncHudFromRef();
      }
    }, 200);

    const saveInterval = setInterval(() => {
      const s = gameStateRef.current;
      if (s.mode === 'PLAYING' || s.mode === 'PAUSED') {
        const invCount = getTotalInventoryCount(s.inventory);
        const sig = `${s.tickCount}:${s.coins}:${s.xp}:${invCount}:${s.wires.length}:${Object.keys(s.machines).length}`;
        if (sig === lastSavedSig) return;
        try {
          const payload: SavedPayload = {
            coins: s.coins,
            xp: s.xp,
            inventory: s.inventory,
            pollution: s.pollution,
            machines: s.machines,
            wires: s.wires,
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
          lastSavedSig = sig;
          setHasSavedFactory(true);
        } catch {
          // ignore storage quota errors
        }
      }
    }, 3000);

    return () => {
      clearInterval(interval);
      clearInterval(saveInterval);
    };
  }, [syncHudFromRef]);

  // Keyboard shortcuts (paused when Menu is open except Escape to resume)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const mode = gameStateRef.current.mode;
      if (mode === 'TITLE_MENU') return;

      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (mode === 'PAUSED') {
          gameStateRef.current.mode = 'PLAYING';
          syncHudFromRef();
        } else {
          setToolMode({ kind: 'select' });
          setSelectedMachineId(null);
        }
        return;
      }

      if (mode !== 'PLAYING') return;

      if (k === 'r') {
        setPlacementRotation((prev) => ((prev + 1) % 4) as Direction);
      } else if (k === 'i') {
        setToolMode({ kind: 'select' });
      } else if (k === 'p') {
        setToolMode({ kind: 'pipe_redirect' });
      } else if (k === 'c') {
        setToolMode({ kind: 'wire' });
      } else if (k === 'x') {
        setToolMode({ kind: 'demolish' });
      } else if (k === '=' || k === '+') {
        applyMapZoom(cameraRef.current.zoom + 0.15);
      } else if (k === '-') {
        applyMapZoom(cameraRef.current.zoom - 0.15);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyMapZoom, syncHudFromRef]);

  const handleStartNew = () => {
    const fresh = createInitialGameState();
    fresh.mode = 'PLAYING';
    gameStateRef.current = fresh;
    lastUnlockedXpRef.current = 0;
    lastPollutionTierRef.current = 'Clean';
    setSelectedMachineId(null);
    setToolMode({ kind: 'select' });
    centerCamera();
    syncHudFromRef();
  };

  const handleContinue = () => {
    const saved = loadSavedPayload();
    const fresh = createInitialGameState();
    if (saved) {
      fresh.coins = saved.coins;
      fresh.xp = saved.xp;
      fresh.inventory = { ...createEmptyInventory(), ...(saved.inventory ?? {}) };
      fresh.pollution = saved.pollution ?? 0;
      fresh.machines = saved.machines;
      // Migrate legacy machine types and backfill new fields
      for (const m of Object.values(fresh.machines)) {
        const rawType = m.type as string;
        if (rawType === 'drill') {
          m.type = m.oreKind === 'coal' ? 'coal_drill' : 'iron_drill';
          m.oreKind = m.oreKind === 'coal' ? 'coal' : 'iron';
        } else if (rawType === 'press_bar') {
          m.type = 'molder';
        }
        m.buffers = { ...createEmptyBuffers(), ...(m.buffers ?? {}) };
        if (m.powerReceivedW === undefined) m.powerReceivedW = 0;
        if (m.steamTimer === undefined) m.steamTimer = 0;
        if (m.molderRecipe === undefined) m.molderRecipe = 'bar';
        if (m.pipeRedirectDir === undefined) m.pipeRedirectDir = null;
        if (m.pipeLastOutDir === undefined) m.pipeLastOutDir = null;
        if (m.pipeCount === undefined) m.pipeCount = m.pipeItem ? 1 : 0;
        if (m.pipeLastItem === undefined) m.pipeLastItem = m.pipeItem ?? null;
        if (m.pipeVertItem === undefined) m.pipeVertItem = null;
        if (m.pipeVertCount === undefined) m.pipeVertCount = 0;
        if (m.pipeVertProgress === undefined) m.pipeVertProgress = 0;
        if (m.pipeVertFromDir === undefined) m.pipeVertFromDir = null;
        if (m.pipeVertStepCooldown === undefined) m.pipeVertStepCooldown = 0;
        if (m.pipeHorzItem === undefined) m.pipeHorzItem = null;
        if (m.pipeHorzCount === undefined) m.pipeHorzCount = 0;
        if (m.pipeHorzProgress === undefined) m.pipeHorzProgress = 0;
        if (m.pipeHorzFromDir === undefined) m.pipeHorzFromDir = null;
        if (m.pipeHorzStepCooldown === undefined) m.pipeHorzStepCooldown = 0;
      }
      fresh.wires = saved.wires ?? [];
      lastUnlockedXpRef.current = saved.xp;
      const power = solvePowerGrid(fresh.machines, fresh.wires);
      fresh.networks = power.networks;
      fresh.totalSupplyW = power.totalSupplyW;
      fresh.totalDemandW = power.totalDemandW;
    }
    fresh.mode = 'PLAYING';
    gameStateRef.current = fresh;
    setSelectedMachineId(null);
    centerCamera();
    syncHudFromRef();
  };

  const handlePlaceMachine = useCallback(
    (x: number, y: number, overrideRotation?: Direction) => {
      if (toolMode.kind !== 'build') return;
      const s = gameStateRef.current;
      const rot = overrideRotation ?? placementRotation;
      const check = canPlaceMachine(s, x, y, toolMode.machineType, rot);
      if (!check.valid) {
        if (check.reason && overrideRotation === undefined) showToast(check.reason);
        if (overrideRotation === undefined) soundFX.playError();
        return;
      }
      const spec = MACHINE_CATALOG[toolMode.machineType];
      const cell = s.grid[y][x];
      const entity = createMachineEntity(
        toolMode.machineType,
        x,
        y,
        rot,
        cell.terrain
      );
      if (
        !isPipeMachine(toolMode.machineType) &&
        s.inventory[toolMode.machineType as InventoryMachineType] > 0
      ) {
        s.inventory[toolMode.machineType as InventoryMachineType] -= 1;
      } else {
        s.coins -= spec.cost;
      }
      s.machines[entity.id] = entity;
      const power = solvePowerGrid(s.machines, s.wires);
      s.networks = power.networks;
      s.totalSupplyW = power.totalSupplyW;
      s.totalDemandW = power.totalDemandW;
      soundFX.playPlace();
      syncHudFromRef();
    },
    [toolMode, placementRotation, showToast, syncHudFromRef]
  );

  const handleRedirectPipe = useCallback(
    (x: number, y: number, forcedDir?: Direction | null) => {
      const s = gameStateRef.current;
      const target = getMachineAt(s.machines, x, y);
      if (!target) return;
      if (target.type === 'pipe') {
        if (forcedDir !== undefined) {
          target.pipeRedirectDir = forcedDir;
        } else {
          if (target.pipeRedirectDir === null) target.pipeRedirectDir = 0;
          else if (target.pipeRedirectDir === 3) target.pipeRedirectDir = null;
          else target.pipeRedirectDir = ((target.pipeRedirectDir + 1) % 4) as Direction;
        }
        target.pipeLastOutDir = null;
        soundFX.playPlace();
        syncHudFromRef();
      } else if (target.type === 'pipe_junction') {
        target.rotation = ((target.rotation + 1) % 4) as Direction;
        soundFX.playPlace();
        syncHudFromRef();
      }
    },
    [syncHudFromRef]
  );

  const demolishMachineById = useCallback(
    (id: string) => {
      const s = gameStateRef.current;
      const m = s.machines[id];
      if (!m) return;

      if (isPipeMachine(m.type)) {
        // Demolishing pipe or intersection pipe returns 100% Coin cost
        s.coins += MACHINE_CATALOG[m.type].cost;
      } else {
        // Non-pipe machine goes into Machine Inventory (max 20); no refund when at max
        const totalInv = getTotalInventoryCount(s.inventory);
        if (totalInv < MAX_MACHINE_INVENTORY) {
          s.inventory[m.type as InventoryMachineType] += 1;
        } else {
          showToast('Machine inventory full (20/20) — no refund');
        }
      }

      delete s.machines[id];
      s.wires = s.wires.filter((w) => w.fromId !== id && w.toId !== id);
      if (selectedMachineId === id) {
        setSelectedMachineId(null);
      }
      const power = solvePowerGrid(s.machines, s.wires);
      s.networks = power.networks;
      s.totalSupplyW = power.totalSupplyW;
      s.totalDemandW = power.totalDemandW;
      soundFX.playDemolish();
      syncHudFromRef();
    },
    [selectedMachineId, showToast, syncHudFromRef]
  );

  const handleDemolishAt = useCallback(
    (x: number, y: number) => {
      const s = gameStateRef.current;
      const target = getMachineAt(s.machines, x, y);
      if (!target) return;
      demolishMachineById(target.id);
    },
    [demolishMachineById]
  );

  const handleConnectWire = useCallback(
    (fromId: string, toId: string) => {
      const s = gameStateRef.current;
      if (fromId !== toId && hasWireBetween(s.wires, fromId, toId)) {
        s.wires = s.wires.filter(
          (w) =>
            !(
              (w.fromId === fromId && w.toId === toId) ||
              (w.fromId === toId && w.toId === fromId)
            )
        );
        const power = solvePowerGrid(s.machines, s.wires);
        s.networks = power.networks;
        s.totalSupplyW = power.totalSupplyW;
        s.totalDemandW = power.totalDemandW;
        soundFX.playDemolish();
        showToast('Removed wire connection');
        syncHudFromRef();
        return;
      }
      const check = canConnectWire(s, fromId, toId);
      if (!check.valid) {
        if (check.reason && fromId !== toId) {
          showToast(check.reason);
          soundFX.playError();
        }
        return;
      }
      s.wires.push({
        id: nextId('wire'),
        fromId,
        toId,
      });
      const power = solvePowerGrid(s.machines, s.wires);
      s.networks = power.networks;
      s.totalSupplyW = power.totalSupplyW;
      s.totalDemandW = power.totalDemandW;
      soundFX.playWire();
      syncHudFromRef();
    },
    [showToast, syncHudFromRef]
  );

  const handleDisconnectWires = useCallback(
    (machineId: string) => {
      const s = gameStateRef.current;
      s.wires = s.wires.filter((w) => w.fromId !== machineId && w.toId !== machineId);
      const power = solvePowerGrid(s.machines, s.wires);
      s.networks = power.networks;
      s.totalSupplyW = power.totalSupplyW;
      s.totalDemandW = power.totalDemandW;
      soundFX.playDemolish();
      syncHudFromRef();
    },
    [syncHudFromRef]
  );

  const handleChangeMolderRecipe = useCallback(
    (machineId: string, recipe: MolderRecipe) => {
      const s = gameStateRef.current;
      const m = s.machines[machineId];
      if (!m || m.type !== 'molder') return;
      m.molderRecipe = recipe;
      soundFX.playPlace();
      syncHudFromRef();
    },
    [syncHudFromRef]
  );

  const handleResetFactory = () => {
    localStorage.removeItem(STORAGE_KEY);
    setHasSavedFactory(false);
    handleStartNew();
    showToast('Factory reset to clean valley');
  };

  const handleHoverInfo = useCallback(
    (info: CanvasHoverInfo | null) => {
      setHoverInfo(info);
      if (info?.machineId && selectedMachineId && info.machineId !== selectedMachineId) {
        setSelectedMachineId(null);
      }
    },
    [selectedMachineId]
  );

  const selectedMachine =
    selectedMachineId ? gameStateRef.current.machines[selectedMachineId] : undefined;
  const selectedNetwork =
    selectedMachine?.networkId != null
      ? gameStateRef.current.networks[selectedMachine.networkId]
      : undefined;

  return (
    <div
      className="app-white-cursor h-screen w-screen flex flex-col bg-[#0e1318] overflow-hidden"
      style={{ '--inspect-cursor': INSPECT_CURSOR } as React.CSSProperties}
    >
      <TopHud
        coins={hud.coins}
        xp={hud.xp}
        inventoryCount={hud.inventoryCount}
        totalSupplyW={hud.totalSupplyW}
        totalDemandW={hud.totalDemandW}
        pollution={hud.pollution}
        ecoTier={hud.ecoTier}
        efficiency={hud.efficiency}
        simSpeed={hud.simSpeed}
        mode={hud.mode}
        muted={muted}
        onTogglePause={() => {
          const s = gameStateRef.current;
          if (s.mode === 'PLAYING') {
            s.mode = 'PAUSED';
            setHoverInfo(null);
          } else if (s.mode === 'PAUSED') {
            s.mode = 'PLAYING';
          }
          syncHudFromRef();
        }}
        onToggleSpeed={() => {
          if (gameStateRef.current.mode !== 'PLAYING') return;
          const s = gameStateRef.current;
          s.simSpeed = s.simSpeed === 1 ? 2 : 1;
          syncHudFromRef();
        }}
        onToggleMute={() => {
          soundFX.muted = !muted;
          setMuted(!muted);
        }}
        onResetCamera={() => {
          if (gameStateRef.current.mode === 'PLAYING') centerCamera();
        }}
      />

      {/* Main Canvas Stage */}
      <main ref={viewportRef} className="relative flex-1 min-h-0 overflow-hidden">
        <GameCanvas
          gameStateRef={gameStateRef}
          toolMode={toolMode}
          placementRotation={placementRotation}
          selectedMachineId={selectedMachineId}
          cameraRef={cameraRef}
          onSelectMachine={setSelectedMachineId}
          onPlaceMachine={handlePlaceMachine}
          onRedirectPipe={handleRedirectPipe}
          onDemolishAt={handleDemolishAt}
          onConnectWire={handleConnectWire}
          onHoverInfo={handleHoverInfo}
          onZoomChange={setMapZoom}
        />

        {/* Subtle Hover Coordinate / Validation Readout */}
        {hoverInfo && hud.mode === 'PLAYING' && (
          <div
            className={`pointer-events-none absolute left-3 bottom-3 px-2.5 py-1 rounded bg-[#141a21]/90 border border-white/10 text-xs font-mono text-slate-300 tabular-nums transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              dockCollapsed ? 'translate-y-0' : '-translate-y-[148px]'
            }`}
          >
            <span>
              Tile ({hoverInfo.tx}, {hoverInfo.ty})
            </span>
            {hoverInfo.reason && (
              <span className="text-red-400 ml-2">· {hoverInfo.reason}</span>
            )}
          </div>
        )}

        {/* Map-Only Zoom In / Zoom Out Custom Sliding Control */}
        {hud.mode === 'PLAYING' && (
          <div
            className={`absolute right-3 bottom-3 z-20 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#141a21]/95 backdrop-blur-sm border border-white/15 shadow-lg transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              dockCollapsed ? 'translate-y-0' : '-translate-y-[148px]'
            }`}
          >
            <button
              type="button"
              onClick={() => applyMapZoom(mapZoom - 0.15)}
              className="p-1 text-slate-300 hover:text-amber-300 rounded hover:bg-white/5 transition-colors cursor-pointer"
              title="Zoom Out Map (-)"
              aria-label="Zoom Out Map"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0.55}
              max={2.5}
              step={0.05}
              value={mapZoom}
              onChange={(e) => applyMapZoom( parseFloat(e.target.value) )}
              className="foundry-slider w-24"
              aria-label="Map Zoom"
            />
            <button
              type="button"
              onClick={() => applyMapZoom(mapZoom + 0.15)}
              className="p-1 text-slate-300 hover:text-amber-300 rounded hover:bg-white/5 transition-colors cursor-pointer"
              title="Zoom In Map (+)"
              aria-label="Zoom In Map"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] font-bold text-slate-200 tabular-nums w-10 text-right">
              {Math.round(mapZoom * 100)}%
            </span>
          </div>
        )}

        {/* Floating Machine Hover Info Tooltip */}
        {hoverInfo?.machineId && hud.mode === 'PLAYING' && (() => {
          const hm = gameStateRef.current.machines[hoverInfo.machineId];
          if (!hm) return null;
          const spec = MACHINE_CATALOG[hm.type];
          const isConsumer = spec.powerDelta < 0;
          const isGenerator = spec.powerDelta > 0;
          const reqW = isConsumer ? Math.abs(spec.powerDelta) : 0;
          const recvW = hm.powerReceivedW ?? 0;
          const powerOk = !isConsumer || recvW + 0.001 >= reqW;
          const net = hm.networkId != null ? gameStateRef.current.networks[hm.networkId] : undefined;

          const vw = viewportRef.current?.clientWidth ?? 1200;
          const vh = viewportRef.current?.clientHeight ?? 700;
          const cardW = 264;
          const cardH = 178;
          const left = Math.max(10, Math.min(vw - cardW - 12, hoverInfo.screenX + 18));
          const top = Math.max(10, Math.min(vh - cardH - 12, hoverInfo.screenY + 18));

          const bufEntries = (Object.keys(hm.buffers) as ResourceType[]).filter(
            (rk) => hm.buffers[rk] > 0
          );

          return (
            <div
              className="pointer-events-none absolute z-20 w-[264px] bg-[#141a21]/95 backdrop-blur-sm border border-white/15 rounded-lg p-2.5 shadow-xl text-[11px] select-none"
              style={{ left, top }}
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="font-semibold text-slate-100 truncate">
                  {spec.name} ({hm.width}x{hm.height})
                </span>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    hm.status === 'Active'
                      ? 'text-emerald-400'
                      : hm.status === 'Unpowered' || hm.status === 'Waste Full'
                      ? 'text-red-400'
                      : 'text-amber-300'
                  }`}
                >
                  {hm.status}
                </span>
              </div>

              <div className="pt-1.5 space-y-1 text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Input</span>
                  <span className="font-mono text-right truncate">{spec.inputSummary}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Output</span>
                  <span className="font-mono text-right truncate">
                    {hm.type === 'molder'
                      ? `Iron ${hm.molderRecipe.toUpperCase()} / Gold BAR`
                      : spec.outputSummary}
                  </span>
                </div>

                {isConsumer && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Power</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        powerOk ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {recvW.toFixed(1)}W / {reqW}W
                    </span>
                  </div>
                )}

                {isGenerator && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Power</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        recvW > 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      +{recvW.toFixed(0)}W
                      {net && net.consumerCount > 0
                        ? net.supplyW >= net.demandW
                          ? ` (${net.consumerCount} mach · +${net.extraPerMachineW.toFixed(1)}W)`
                          : ` (${Math.round(net.ratio * 100)}% of ${net.demandW}W)`
                        : ''}
                    </span>
                  </div>
                )}

                {hm.type === 'power_pole' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Power</span>
                    <span className="font-mono text-sky-300">Relay (0W)</span>
                  </div>
                )}

                {!isConsumer && !isGenerator && !isPipeMachine(hm.type) && hm.type !== 'power_pole' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Power</span>
                    <span className="font-mono text-emerald-400">0W (None Required)</span>
                  </div>
                )}

                {spec.pollutionPerTick !== 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">
                      {spec.pollutionPerTick < 0 ? 'Scrub' : 'Smog'}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        spec.pollutionPerTick < 0 ? 'text-emerald-400' : 'text-slate-300'
                      }`}
                    >
                      {spec.pollutionPerTick > 0
                        ? `+${spec.pollutionPerTick.toFixed(2)}`
                        : spec.pollutionPerTick.toFixed(2)}
                      /s
                    </span>
                  </div>
                )}

                {hm.type === 'pipe' && (() => {
                  const dirName =
                    hm.pipeRedirectDir === null
                      ? 'Auto'
                      : hm.pipeRedirectDir === 0
                      ? 'North'
                      : hm.pipeRedirectDir === 1
                      ? 'East'
                      : hm.pipeRedirectDir === 2
                      ? 'South'
                      : 'West';
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Flow</span>
                        <span className="font-mono text-cyan-300">{dirName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Carried</span>
                        <span className="font-mono text-amber-300 tabular-nums">
                          {hm.pipeItem && hm.pipeCount > 0
                            ? `${RESOURCE_META[hm.pipeItem].label} ×${hm.pipeCount}/5`
                            : 'Empty (0/5)'}
                        </span>
                      </div>
                    </>
                  );
                })()}

                {hm.type === 'pipe_junction' && (() => {
                  const arms = getJunctionOpenDirs(hm.rotation)
                    .map((d) => ['N', 'E', 'S', 'W'][d])
                    .join('/');
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">3-Way Arms</span>
                        <span className="font-mono text-cyan-300">{arms}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Carried (1 type)</span>
                        <span className="font-mono text-amber-300 tabular-nums">
                          {hm.pipeItem && hm.pipeCount > 0
                            ? `${RESOURCE_META[hm.pipeItem].label} ×${hm.pipeCount}/5`
                            : 'Empty (0/5)'}
                        </span>
                      </div>
                    </>
                  );
                })()}

                {hm.type === 'pipe_intersection' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Vertical (N↔S)</span>
                      <span className="font-mono text-amber-300 tabular-nums">
                        {hm.pipeVertItem && hm.pipeVertCount > 0
                          ? `${RESOURCE_META[hm.pipeVertItem].label} ×${hm.pipeVertCount}/5`
                          : 'Empty (0/5)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Horizontal (E↔W)</span>
                      <span className="font-mono text-amber-300 tabular-nums">
                        {hm.pipeHorzItem && hm.pipeHorzCount > 0
                          ? `${RESOURCE_META[hm.pipeHorzItem].label} ×${hm.pipeHorzCount}/5`
                          : 'Empty (0/5)'}
                      </span>
                    </div>
                  </>
                )}

                {bufEntries.length > 0 && (
                  <div className="pt-1 border-t border-white/10 font-mono text-[10px] text-amber-300 truncate">
                    Stored:{' '}
                    {bufEntries
                      .map((rk) => `${RESOURCE_META[rk].short}×${hm.buffers[rk]}`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Transient Action / Unlock Toast */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded bg-[#141a21]/95 border border-amber-400/40 text-xs font-medium text-amber-300 shadow-lg">
            {toastMsg}
          </div>
        )}

        {/* Sliding Contextual Inspector or Hover Preview */}
        <div
          className={`absolute top-3 right-3 z-20 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            (selectedMachine || hoveredBuildItem) && hud.mode !== 'TITLE_MENU'
              ? 'translate-x-0 opacity-100 pointer-events-auto'
              : 'translate-x-[115%] opacity-0 pointer-events-none'
          }`}
        >
          {selectedMachine ? (
            <InspectorPanel
              machine={selectedMachine}
              wires={gameStateRef.current.wires}
              network={selectedNetwork}
              totalInventory={hud.inventoryCount}
              onClose={() => setSelectedMachineId(null)}
              onRedirectPipe={handleRedirectPipe}
              onChangeMolderRecipe={handleChangeMolderRecipe}
              onDisconnectWires={handleDisconnectWires}
              onDemolish={demolishMachineById}
            />
          ) : hoveredBuildItem ? (
            <BuildItemHoverPanel
              machineType={hoveredBuildItem}
              inventoryCount={hud.inventoryCount}
              coins={hud.coins}
              xp={hud.xp}
              onClose={() => setHoveredBuildItem(null)}
            />
          ) : null}
        </div>

      </main>

      {hud.mode === 'PLAYING' && (
        <BuildDock
          toolMode={toolMode}
          placementRotation={placementRotation}
          coins={hud.coins}
          xp={hud.xp}
          inventory={hud.inventory}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
          onSetTool={setToolMode}
          onRotate={() => setPlacementRotation((prev) => ((prev + 1) % 4) as Direction)}
          onHoverItem={setHoveredBuildItem}
        />
      )}

      {(hud.mode === 'TITLE_MENU' || hud.mode === 'PAUSED') && (
        <TitleOverlay
          mode={hud.mode}
          hasSavedFactory={hasSavedFactory}
          xp={hud.xp}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onResume={() => {
            gameStateRef.current.mode = 'PLAYING';
            syncHudFromRef();
          }}
          onRestart={handleResetFactory}
        />
      )}
    </div>
  );
}
