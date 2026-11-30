import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Cog,
  Keyboard,
  Lock,
  Play,
  RotateCcw,
} from 'lucide-react';
import { APP_VERSION, UNLOCK_MILESTONES } from '../game/constants';
import { INSPECT_CURSOR } from '../game/cursors';

interface TitleOverlayProps {
  mode: 'TITLE_MENU' | 'PAUSED';
  hasSavedFactory: boolean;
  xp: number;
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onRestart: () => void;
}

type MenuSubmenu = 'tutorial' | 'hotkey' | 'machinery';

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  hasSavedFactory,
  xp,
  onStartNew,
  onContinue,
  onResume,
  onRestart,
}) => {
  const isPaused = mode === 'PAUSED';
  const [activeSubmenu, setActiveSubmenu] = useState<MenuSubmenu | null>(null);

  const submenuTitle =
    activeSubmenu === 'tutorial'
      ? 'Tutorial'
      : activeSubmenu === 'hotkey'
      ? 'Hotkey'
      : activeSubmenu === 'machinery'
      ? 'Machinery & Guide'
      : null;

  return (
    <>
      {/* Main Menu (Vertical Composition) */}
      <div
        className="menu-inspect-cursor fixed inset-0 z-40 bg-[#0b1116]/82 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
        style={{ '--inspect-cursor': INSPECT_CURSOR } as React.CSSProperties}
      >
        <div className="w-full max-w-md bg-[#141a21] border border-white/15 rounded-lg p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto foundry-scroll flex flex-col">
          {/* Title & Version */}
          <div className="flex items-baseline justify-between gap-3">
            <h1
              className="text-2xl sm:text-3xl text-amber-400 leading-tight"
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              SMOG INC.
            </h1>
            <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums shrink-0">
              {APP_VERSION}
            </span>
          </div>

          {isPaused && (
            <div className="font-mono text-xs font-bold text-emerald-300 mt-1">
              Paused · Game Menu
            </div>
          )}

          {/* Game Description */}
          <p className="text-sm text-slate-300 mt-3 leading-relaxed">
            Build and power an automated 32×32 pixel-art industrial valley surrounded by forest and
            lake water. Ship goods by truck to earn Coins and XP while balancing grid electricity,
            waste disposal, and valley smog.
          </p>

          {/* Submenu Buttons (Vertical Stack) */}
          <div className="flex flex-col gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setActiveSubmenu('tutorial')}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-amber-300 bg-[#0e1318] hover:bg-[#1a222c] border border-white/15 hover:border-amber-400/50 rounded-md transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Tutorial</span>
              </span>
              <ArrowRight className="w-4 h-4 text-slate-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSubmenu('hotkey')}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-sky-300 bg-[#0e1318] hover:bg-[#1a222c] border border-white/15 hover:border-sky-400/50 rounded-md transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 shrink-0" />
                <span>Hotkey</span>
              </span>
              <ArrowRight className="w-4 h-4 text-slate-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSubmenu('machinery')}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-emerald-300 bg-[#0e1318] hover:bg-[#1a222c] border border-white/15 hover:border-emerald-400/50 rounded-md transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Cog className="w-4 h-4 shrink-0" />
                <span>Machinery &amp; Guide</span>
              </span>
              <ArrowRight className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          {/* Primary Menu Actions (Vertical Stack) */}
          <div className="flex flex-col gap-2.5 mt-5 pt-5 border-t border-white/10">
            {isPaused ? (
              <>
                <button
                  type="button"
                  onClick={onResume}
                  className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Resume Game</span>
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1e2630] hover:bg-red-500/20 hover:border-red-500/40 hover:text-red-200 text-slate-200 border border-white/10 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart Factory</span>
                </button>
              </>
            ) : (
              <>
                {hasSavedFactory && (
                  <button
                    type="button"
                    onClick={onContinue}
                    className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>Continue Factory</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onStartNew}
                  className={`w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    hasSavedFactory
                      ? 'bg-[#1e2630] hover:bg-[#28323f] text-slate-200 border border-white/10'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  }`}
                >
                  {hasSavedFactory ? <RotateCcw className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                  <span>{hasSavedFactory ? 'Restart Factory' : 'Start Game'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Overlapping Submenu Page (blocks interaction with main menu behind it) */}
      {activeSubmenu !== null && (
        <div
          className="menu-inspect-cursor fixed inset-0 z-50 bg-[#0b1116]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          style={{ '--inspect-cursor': INSPECT_CURSOR } as React.CSSProperties}
        >
          <div className="w-full max-w-2xl bg-[#141a21] border border-white/20 rounded-lg p-6 sm:p-7 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-white/10 shrink-0">
              <h2
                className="text-lg sm:text-xl text-amber-400 leading-tight"
                style={{ fontFamily: 'var(--font-pixel)' }}
              >
                {submenuTitle}
              </h2>
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-amber-300 bg-[#0e1318] hover:bg-[#1a222c] border border-white/15 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Main Menu</span>
              </button>
            </div>

            <div className="mt-4 flex-1 min-h-0 overflow-y-auto foundry-scroll pr-1">
              {activeSubmenu === 'tutorial' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10">
                    <div className="font-semibold text-amber-300 mb-1">1. Build &amp; Route Logistics</div>
                    <p className="text-slate-400 leading-relaxed">
                      Hover hotbar items to preview specs (click an active item again to return to Inspect). Connect lines with <strong className="text-slate-200">Pipes</strong> (instant transfer when connected, solid item-colored flow arrows), 3-way <strong className="text-slate-200">Junction Pipes</strong>, or <strong className="text-slate-200">Intersection Pipes</strong>.
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10">
                    <div className="font-semibold text-sky-300 mb-1">2. Wire Power &amp; Hover Info</div>
                    <p className="text-slate-400 leading-relaxed">
                      Use <strong className="text-slate-200">Wire Cable (C)</strong> to link generators and Power Poles (re-wire an existing link to remove it). Power allocates by each machine&apos;s needed wattage, and extra power splits <strong className="text-slate-200">equally</strong>. Hover any machine for live info.
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10">
                    <div className="font-semibold text-emerald-300 mb-1">3. Pollution &amp; Gold/XP</div>
                    <p className="text-slate-400 leading-relaxed">
                      Smog levels scale Gold and XP earnings from Truck Depot shipments (while machine production rates remain 100% efficient). Clear waste outputs and monitor valley smog as you expand.
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10">
                    <div className="font-semibold text-slate-100 mb-1">4. Inventory &amp; Machinery Guide</div>
                    <p className="text-slate-400 leading-relaxed">
                      Demolishing machines stores up to 20 in Inventory for free reuse; Pipes refund 100% Coins. Open <strong className="text-emerald-300">Machinery &amp; Guide</strong> from the Main Menu for production lines and XP unlocks.
                    </p>
                  </div>
                </div>
              )}

              {activeSubmenu === 'hotkey' && (
                <div className="p-4 rounded bg-[#0e1318] border border-white/10 text-xs">
                  <div className="font-semibold text-sky-300 mb-3">Hotkeys &amp; Controls</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 text-slate-400">
                    <div className="flex items-center justify-between gap-2">
                      <span>Inspect / Clear Tool (White)</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-100 bg-[#1a222c] border border-white/15 rounded">
                        I / Esc
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Pipe Redirect Tool (Blue)</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300 bg-[#1a222c] border border-white/15 rounded">
                        P
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Wire Cable Add/Remove (Yellow)</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-yellow-300 bg-[#1a222c] border border-white/15 rounded">
                        C
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Demolish / Store (Red)</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-red-300 bg-[#1a222c] border border-white/15 rounded">
                        X
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Rotate Machine (90°)</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                        R
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Zoom Map In / Out</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                        + / - / Scroll
                      </kbd>
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                      <span>Pan Camera</span>
                      <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                        WASD / Arrows / Drag Grass / Right-Drag
                      </kbd>
                    </div>
                  </div>
                </div>
              )}

              {activeSubmenu === 'machinery' && (
                <div className="space-y-3 text-xs text-slate-300">
                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-300">1. Coal Fuel &amp; Direct Shipping</span>
                      <span className="font-mono text-[11px] text-slate-400">0 XP</span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-200">
                      Coal Drill (30c, -20W) → Raw Coal → Truck Depot (10c / 2 XP each)
                    </p>
                    <p className="text-slate-400">
                      Raw Coal also boosts Ore Smelters (1.5x) and fires Boilers for steam power.
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-orange-300">2. Iron Smelting &amp; Industrial Molder</span>
                      <span className="font-mono text-[11px] text-slate-400">40–120 XP</span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-200">
                      Iron Drill (50c, -20W) + Water Pump (-20W) → Ore Smelter (-35W) → Liquid Iron → Industrial Molder (-40W) → Truck Depot
                    </p>
                    <div className="text-slate-400">
                      Molder Recipes: <strong className="text-slate-200">Bolt</strong> (1→2, 8c),{' '}
                      <strong className="text-slate-200">Bar</strong> (1→1, 38c),{' '}
                      <strong className="text-slate-200">Plate</strong> (2→1, 18c). Liquid Gold always molds <strong className="text-yellow-300">Gold Bars</strong> (1→1, 95c).
                    </div>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-yellow-300">3. Alluvial Gold Washing</span>
                      <span className="font-mono text-[11px] text-slate-400">160 XP</span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-200">
                      Dig Site (2×2 Grass, 0W) → Rich Soil + Water → Trommel (3×1, -45W) → Raw Gold → Ore Smelter → Molder → Gold Bar
                    </p>
                    <p className="text-slate-400">
                      Trommel (2 inputs: Rich Soil + Water) outputs <strong className="text-yellow-300">Raw Gold</strong> (East), <strong className="text-amber-500">Dirt</strong> (North), &amp; <strong className="text-teal-300">Recycled Water</strong> (South). Dump waste via Discharge Pipes or production stalls!
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sky-300">4. Steam Power, Wind &amp; Air Scrubbing</span>
                      <span className="font-mono text-[11px] text-slate-400">40–240 XP</span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-200">
                      Water + Coal → Boiler (0W) → Steam → Steam Turbine (+110W + Recycled Water)
                    </p>
                    <p className="text-slate-400">
                      <strong className="text-slate-200">Wind Turbine</strong> (90c, +65W, 240 XP). <strong className="text-emerald-300">Air Scrubber</strong> (Water + 65W, -1.60 smog/s) cleans smog. <strong className="text-teal-300">Discharge Pipe</strong> (15c, 1 rotatable input, 0W) dumps Water/Dirt cleanly.
                    </p>
                  </div>

                  <div className="p-3.5 rounded bg-[#0e1318] border border-white/10 space-y-2">
                    <div className="font-semibold text-amber-300">Item &amp; Junction Color Guide</div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#facc15] border border-black/50" />
                        <span>Gold (Raw / Molten / Bar)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#f97316] border border-black/50" />
                        <span>Iron (Ore / Bolt / Plate / Bar)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#334155] border border-[#94a3b8]" />
                        <span>Coal / Rich Soil / Dirt</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#38bdf8] border border-black/50" />
                        <span>Water / Recycled / Steam</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="font-semibold text-emerald-300">XP Unlock Milestones</div>
                    {UNLOCK_MILESTONES.map((m) => {
                      const unlocked = xp >= m.xp;
                      return (
                        <div
                          key={m.xp}
                          className={`p-3 rounded border ${
                            unlocked
                              ? 'bg-emerald-500/5 border-emerald-500/30'
                              : 'bg-[#0e1318] border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {unlocked ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className="font-semibold text-slate-100">{m.title}</span>
                            </div>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                unlocked ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {m.xp} XP {unlocked ? '· Unlocked' : ''}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-300 mt-1">
                            {m.unlocks.join(' · ')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
