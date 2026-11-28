import { useCallback, useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { BuildDock } from './components/BuildDock';
import { GameCanvas } from './components/GameCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { TechModal } from './components/TechModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { soundFX } from './game/audio';
import {
  createEmptyInventory,
  GRID_COLS,
  GRID_ROWS,
  isPipeMachine,
  MACHINE_CATALOG,
  MAX_MACHINE_INVENTORY,
  RENDER_TILE_PX,
  STORAGE_KEY,
  UNLOCK_MILESTONES,
} from './game/constants';
import {
  canConnectWire,
  canPlaceMachine,
  createInitialGameState,
  createMachineEntity,
  getMachineAt,
  getTotalInventoryCount,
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
  PowerWire,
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
  const [showTechModal, setShowTechModal] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [mapZoom, setMapZoom] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{
    tx: number;
    ty: number;
    reason?: string;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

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
    setHud({
      mode: s.mode,
      simSpeed: s.simSpeed,
      coins: s.coins,
      xp: s.xp,
      inventory: { ...s.inventory },
      inventoryCount: getTotalInventoryCount(s.inventory),
      totalSupplyW: s.totalSupplyW,
      totalDemandW: s.totalDemandW,
      pollution: s.pollution,
      ecoTier: s.ecoTier,
      efficiency: s.efficiency,
      tick: s.tickCount,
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

  // Simulation interval (200ms) + Auto-save every 3s
  useEffect(() => {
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (gameStateRef.current.mode === 'TITLE_MENU') return;

      const k = e.key.toLowerCase();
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
      } else if (k === 'escape') {
        if (gameStateRef.current.mode === 'PAUSED') {
          gameStateRef.current.mode = 'PLAYING';
          syncHudFromRef();
        } else {
          setToolMode({ kind: 'select' });
          setSelectedMachineId(null);
          setShowTechModal(false);
        }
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
      // Ensure legacy saved pipes have pipeRedirectDir, pipeCount, and pipeLastOutDir initialized
      for (const m of Object.values(fresh.machines)) {
        if (m.pipeRedirectDir === undefined) m.pipeRedirectDir = null;
        if (m.pipeLastOutDir === undefined) m.pipeLastOutDir = null;
        if (m.pipeCount === undefined) m.pipeCount = m.pipeItem ? 1 : 0;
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
    (x: number, y: number) => {
      if (toolMode.kind !== 'build') return;
      const s = gameStateRef.current;
      const check = canPlaceMachine(s, x, y, toolMode.machineType, placementRotation);
      if (!check.valid) {
        if (check.reason) showToast(check.reason);
        soundFX.playError();
        return;
      }
      const spec = MACHINE_CATALOG[toolMode.machineType];
      const cell = s.grid[y][x];
      const entity = createMachineEntity(
        toolMode.machineType,
        x,
        y,
        placementRotation,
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
      if (!target || !isPipeMachine(target.type)) return;
      if (forcedDir !== undefined) {
        target.pipeRedirectDir = forcedDir;
      } else {
        // Cycle Auto -> N (0) -> E (1) -> S (2) -> W (3) -> Auto (null)
        if (target.pipeRedirectDir === null) target.pipeRedirectDir = 0;
        else if (target.pipeRedirectDir === 3) target.pipeRedirectDir = null;
        else target.pipeRedirectDir = ((target.pipeRedirectDir + 1) % 4) as Direction;
      }
      soundFX.playPlace();
      syncHudFromRef();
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

  const handleResetFactory = () => {
    localStorage.removeItem(STORAGE_KEY);
    setHasSavedFactory(false);
    handleStartNew();
    showToast('Factory reset to clean valley');
  };

  const selectedMachine =
    selectedMachineId ? gameStateRef.current.machines[selectedMachineId] : undefined;
  const selectedNetwork =
    selectedMachine?.networkId != null
      ? gameStateRef.current.networks[selectedMachine.networkId]
      : undefined;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0e1318] overflow-hidden">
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
          if (s.mode === 'PLAYING') s.mode = 'PAUSED';
          else if (s.mode === 'PAUSED') s.mode = 'PLAYING';
          syncHudFromRef();
        }}
        onToggleSpeed={() => {
          const s = gameStateRef.current;
          s.simSpeed = s.simSpeed === 1 ? 2 : 1;
          syncHudFromRef();
        }}
        onToggleMute={() => {
          soundFX.muted = !muted;
          setMuted(!muted);
        }}
        onOpenTech={() => setShowTechModal(true)}
        onResetCamera={centerCamera}
        onResetFactory={handleResetFactory}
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
          onHoverInfo={setHoverInfo}
          onZoomChange={setMapZoom}
        />

        {/* Subtle Hover Coordinate / Validation Readout */}
        {hoverInfo && hud.mode !== 'TITLE_MENU' && (
          <div
            className={`pointer-events-none absolute left-3 bottom-3 px-2.5 py-1 rounded bg-[#141a21]/90 border border-white/10 text-xs font-mono text-slate-300 tabular-nums transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              dockCollapsed ? 'translate-y-0' : '-translate-y-[124px]'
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
        {hud.mode !== 'TITLE_MENU' && (
          <div
            className={`absolute right-3 bottom-3 z-20 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#141a21]/95 backdrop-blur-sm border border-white/15 shadow-lg transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              dockCollapsed ? 'translate-y-0' : '-translate-y-[124px]'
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

        {/* Transient Action / Unlock Toast */}
        {toastMsg && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded bg-[#141a21]/95 border border-amber-400/40 text-xs font-medium text-amber-300 shadow-lg">
            {toastMsg}
          </div>
        )}

        {/* Sliding Contextual Inspector */}
        <div
          className={`absolute top-3 right-3 z-20 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            selectedMachine && hud.mode !== 'TITLE_MENU'
              ? 'translate-x-0 opacity-100 pointer-events-auto'
              : 'translate-x-[115%] opacity-0 pointer-events-none'
          }`}
        >
          {selectedMachine && (
            <InspectorPanel
              machine={selectedMachine}
              wires={gameStateRef.current.wires}
              network={selectedNetwork}
              totalInventory={hud.inventoryCount}
              onClose={() => setSelectedMachineId(null)}
              onRedirectPipe={handleRedirectPipe}
              onDisconnectWires={handleDisconnectWires}
              onDemolish={demolishMachineById}
            />
          )}
        </div>

      </main>

      {hud.mode !== 'TITLE_MENU' && (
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
        />
      )}

      <TechModal
        open={showTechModal}
        xp={hud.xp}
        onClose={() => setShowTechModal(false)}
      />

      {(hud.mode === 'TITLE_MENU' || hud.mode === 'PAUSED') && (
        <TitleOverlay
          mode={hud.mode}
          hasSavedFactory={hasSavedFactory}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onResume={() => {
            gameStateRef.current.mode = 'PLAYING';
            syncHudFromRef();
          }}
        />
      )}
    </div>
  );
}
