import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Cable,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hammer,
  Lock,
  MousePointer2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  isPipeMachine,
  MACHINE_CATALOG,
  MACHINE_ORDER,
  MAX_MACHINE_INVENTORY,
} from '../game/constants';
import { getTotalInventoryCount } from '../game/simulation';
import { getMachineIconUrl } from '../game/sprites';
import {
  Direction,
  InventoryMachineType,
  MachineCategory,
  MachineInventory,
  MachineType,
  ToolMode,
} from '../game/types';

interface BuildDockProps {
  toolMode: ToolMode;
  placementRotation: Direction;
  coins: number;
  xp: number;
  inventory: MachineInventory;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSetTool: (mode: ToolMode) => void;
  onRotate: () => void;
  onHoverItem?: (machineType: MachineType | null) => void;
}

const CATEGORIES: Array<'All' | MachineCategory> = [
  'All',
  'Power',
  'Extraction',
  'Processing',
  'Logistics',
];

export const BuildDock: React.FC<BuildDockProps> = ({
  toolMode,
  placementRotation,
  coins,
  xp,
  inventory,
  collapsed,
  onToggleCollapse,
  onSetTool,
  onRotate,
  onHoverItem,
}) => {
  const [category, setCategory] = useState<'All' | MachineCategory>('All');
  const stripRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [scrollMeta, setScrollMeta] = useState({
    scrollLeft: 0,
    maxScroll: 0,
    ratio: 1,
  });

  const icons = useMemo(() => {
    const map: Partial<Record<MachineType, string>> = {};
    for (const t of MACHINE_ORDER) {
      map[t] = getMachineIconUrl(t);
    }
    return map;
  }, []);

  const totalInv = getTotalInventoryCount(inventory);
  const visibleMachines = MACHINE_ORDER.filter(
    (t) => category === 'All' || MACHINE_CATALOG[t].category === category
  );

  const syncScrollMeta = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const ratio = el.scrollWidth > 0 ? Math.min(1, el.clientWidth / el.scrollWidth) : 1;
    setScrollMeta({
      scrollLeft: Math.min(el.scrollLeft, maxScroll),
      maxScroll,
      ratio,
    });
  }, []);

  useEffect(() => {
    syncScrollMeta();
    const el = stripRef.current;
    if (!el) return;
    const ro = new ResizeObserver(syncScrollMeta);
    ro.observe(el);
    window.addEventListener('resize', syncScrollMeta);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncScrollMeta);
    };
  }, [visibleMachines.length, category, syncScrollMeta]);

  const scrollStripTo = (nextLeft: number) => {
    const el = stripRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, nextLeft));
    syncScrollMeta();
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrollMeta.maxScroll <= 0) return;
    const track = trackRef.current;
    const strip = stripRef.current;
    if (!track || !strip) return;

    const updateFromClientX = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      const thumbPct = Math.max(0.14, Math.min(1, scrollMeta.ratio));
      const thumbPx = rect.width * thumbPct;
      const usablePx = Math.max(1, rect.width - thumbPx);
      const rawOffset = clientX - rect.left - thumbPx / 2;
      const frac = Math.max(0, Math.min(1, rawOffset / usablePx));
      strip.scrollLeft = frac * (strip.scrollWidth - strip.clientWidth);
      syncScrollMeta();
    };

    updateFromClientX(e.clientX);
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedSpec =
    toolMode.kind === 'build' ? MACHINE_CATALOG[toolMode.machineType] : null;

  const canScroll = scrollMeta.maxScroll > 2;
  const thumbWidthPct = canScroll ? Math.max(14, scrollMeta.ratio * 100) : 100;
  const scrollProgress = canScroll ? scrollMeta.scrollLeft / scrollMeta.maxScroll : 0;
  const thumbLeftPct = canScroll ? scrollProgress * (100 - thumbWidthPct) : 0;

  return (
    <div
      className={`fixed left-0 right-0 bottom-0 z-30 pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        collapsed ? 'translate-y-full' : 'translate-y-0'
      }`}
    >
      <footer className="relative pointer-events-auto bg-[#141a21]/95 backdrop-blur-sm border-t border-white/15 px-4 pt-2.5 pb-2 select-none shadow-2xl">
        {/* Custom Sliding Handle Tab (stays pinned at bottom-0 when dock slides down) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="absolute bottom-full left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-1.5 px-4 py-1 text-[11px] font-medium text-slate-200 hover:text-amber-300 bg-[#141a21] border border-b-0 border-white/20 rounded-t-md shadow-lg transition-colors cursor-pointer"
          title={collapsed ? 'Show Build Dock' : 'Hide Build Dock'}
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
              <span>Show Build Dock</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Hide Dock</span>
            </>
          )}
        </button>

        {/* Category & Active Tool Controls Row */}
        <div className="flex items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-1 p-0.5 bg-[#0e1318] rounded-md border border-white/10">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  if (stripRef.current) stripRef.current.scrollLeft = 0;
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-[#212934] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Helpful contextual instruction line */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 truncate">
            {selectedSpec ? (
              <>
                <span className="text-slate-200 font-medium">{selectedSpec.name}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedSpec.baseWidth}x{selectedSpec.baseHeight}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedSpec.placementRule}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedSpec.description}</span>
              </>
            ) : toolMode.kind === 'pipe_redirect' ? (
              <span>
                Click a Pipe to cycle flow (Auto/N/E/S/W), drag toward a neighbor to redirect it, or click a Junction Pipe to rotate.
              </span>
            ) : toolMode.kind === 'wire' ? (
              <span>
                Drag from a Generator or Power Pole to any machine (power output splits equally across connected machines).
              </span>
            ) : toolMode.kind === 'demolish' ? (
              <span>
                Demolishing Pipes refunds 100% Coins. Demolishing machines stores them in Inventory ({totalInv}/{MAX_MACHINE_INVENTORY}; 0 refund if full).
              </span>
            ) : (
              <span>Hover any machine for live info, click to inspect/configure, drag grass to pan, scroll to zoom.</span>
            )}
          </div>

          {/* Action Tools */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSetTool({ kind: 'select' })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode.kind === 'select'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-[#1e2630] text-slate-300 hover:text-white border-white/10'
              }`}
              title="Select & Inspect (I / Esc)"
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span>Inspect</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ kind: 'pipe_redirect' })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode.kind === 'pipe_redirect'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : 'bg-[#1e2630] text-slate-300 hover:text-white border-white/10'
              }`}
              title="Redirect Pipe Flow (P)"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Pipe Tool</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ kind: 'wire' })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode.kind === 'wire'
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : 'bg-[#1e2630] text-slate-300 hover:text-white border-white/10'
              }`}
              title="Manual Cable Wiring Tool (C)"
            >
              <Cable className="w-3.5 h-3.5" />
              <span>Wire Cable</span>
            </button>

            <button
              type="button"
              onClick={onRotate}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border bg-[#1e2630] text-slate-200 hover:text-white border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Rotate Machine Orientation (R)"
            >
              <RotateCw className="w-3.5 h-3.5 text-amber-400" />
              <span>Rotate ({placementRotation * 90}°)</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTool({ kind: 'demolish' })}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode.kind === 'demolish'
                  ? 'bg-red-500/20 text-red-300 border-red-500/40'
                  : 'bg-[#1e2630] text-slate-300 hover:text-white border-white/10'
              }`}
              title="Demolish Machine (X)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Demolish</span>
            </button>
          </div>
        </div>

        {/* Machine Cards Strip (native scrollbar hidden, driven by custom slider + wheel) */}
        <div
          ref={stripRef}
          onScroll={syncScrollMeta}
          onWheel={(e) => {
            if (!stripRef.current || Math.abs(e.deltaY) === 0) return;
            stripRef.current.scrollLeft += e.deltaY;
          }}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar"
        >
          {visibleMachines.map((type) => {
            const spec = MACHINE_CATALOG[type];
            const unlocked = xp >= spec.unlockXp;
            const stockCount = !isPipeMachine(type)
              ? inventory[type as InventoryMachineType]
              : 0;
            const affordable = stockCount > 0 || coins >= spec.cost;
            const isActive =
              toolMode.kind === 'build' && toolMode.machineType === type;

            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  if (unlocked) {
                    if (toolMode.kind === 'build' && toolMode.machineType === type) {
                      onSetTool({ kind: 'select' });
                    } else {
                      onSetTool({ kind: 'build', machineType: type });
                    }
                  }
                }}
                onMouseEnter={() => onHoverItem?.(type)}
                onMouseLeave={() => onHoverItem?.(null)}
                disabled={!unlocked}
                className={`group flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border text-left transition-colors shrink-0 ${
                  !unlocked
                    ? 'bg-[#10151b] border-white/5 opacity-55 cursor-not-allowed'
                    : isActive
                    ? 'bg-amber-500/15 border-amber-400/60 cursor-pointer'
                    : 'bg-[#1b222b] border-white/10 hover:border-white/25 hover:bg-[#222b36] cursor-pointer'
                }`}
              >
                <div className="relative w-9 h-9 rounded bg-[#0e1318] border border-white/10 flex items-center justify-center shrink-0">
                  {icons[type] ? (
                    <img
                      src={icons[type]}
                      alt={spec.name}
                      className="w-8 h-8 pixelated"
                    />
                  ) : (
                    <Hammer className="w-4 h-4 text-slate-400" />
                  )}
                  {!unlocked && (
                    <div className="absolute inset-0 bg-black/65 flex items-center justify-center rounded">
                      <Lock className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {spec.name}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {spec.baseWidth}x{spec.baseHeight}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums mt-0.5">
                    {unlocked ? (
                      <>
                        {stockCount > 0 ? (
                          <span className="text-emerald-400 font-bold">
                            Inv {stockCount} (Free)
                          </span>
                        ) : (
                          <span
                            className={
                              affordable ? 'text-amber-400 font-bold' : 'text-red-400 font-bold'
                            }
                          >
                            {spec.cost}c
                          </span>
                        )}
                        {spec.powerDelta !== 0 && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span
                              className={
                                spec.powerDelta > 0 ? 'text-emerald-400' : 'text-sky-400'
                              }
                            >
                              {spec.powerDelta > 0
                                ? `+${spec.powerDelta}W`
                                : `${spec.powerDelta}W`}
                            </span>
                          </>
                        )}
                      </>
                    ) : (
                      <span className="text-emerald-400">Unlock {spec.unlockXp} XP</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Hotbar Slider */}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            disabled={!canScroll || scrollMeta.scrollLeft <= 1}
            onClick={() => scrollStripTo(scrollMeta.scrollLeft - 260)}
            className="p-0.5 rounded bg-[#0e1318] border border-white/10 text-slate-300 hover:text-amber-300 hover:border-amber-400/40 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            title="Scroll Hotbar Left"
            aria-label="Scroll Hotbar Left"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div
            ref={trackRef}
            onPointerDown={handleTrackPointerDown}
            role="slider"
            aria-label="Hotbar Scroll Slider"
            aria-valuemin={0}
            aria-valuemax={Math.round(scrollMeta.maxScroll)}
            aria-valuenow={Math.round(scrollMeta.scrollLeft)}
            className={`relative flex-1 h-2.5 rounded-full bg-[#0e1318] border border-white/10 overflow-hidden ${
              canScroll ? 'cursor-pointer' : 'opacity-45 cursor-default'
            }`}
          >
            <div
              className="absolute top-0.5 bottom-0.5 rounded-full bg-amber-500 hover:bg-amber-400 border border-slate-950/60 transition-colors"
              style={{
                width: `${thumbWidthPct}%`,
                left: `${thumbLeftPct}%`,
              }}
            />
          </div>

          <button
            type="button"
            disabled={!canScroll || scrollMeta.scrollLeft >= scrollMeta.maxScroll - 1}
            onClick={() => scrollStripTo(scrollMeta.scrollLeft + 260)}
            className="p-0.5 rounded bg-[#0e1318] border border-white/10 text-slate-300 hover:text-amber-300 hover:border-amber-400/40 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            title="Scroll Hotbar Right"
            aria-label="Scroll Hotbar Right"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
