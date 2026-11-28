import React from 'react';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';

interface TitleOverlayProps {
  mode: 'TITLE_MENU' | 'PAUSED';
  hasSavedFactory: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  hasSavedFactory,
  onStartNew,
  onContinue,
  onResume,
}) => {
  const isPaused = mode === 'PAUSED';

  return (
    <div className="fixed inset-0 z-40 bg-[#0b1116]/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-[#141a21] border border-white/15 rounded-lg p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto foundry-scroll">
        <div className="flex items-baseline justify-between gap-4">
          <h1
            className="text-2xl sm:text-3xl text-amber-400 leading-tight"
            style={{ fontFamily: 'var(--font-pixel)' }}
          >
            SMOG INC.
          </h1>
          {isPaused && (
            <span className="font-mono text-xs font-bold text-amber-300">
              Game Menu
            </span>
          )}
        </div>

        <p className="text-sm text-slate-300 mt-2 leading-relaxed">
          Build an automated 32×32 pixel-art industrial valley surrounded by forest and lake water.
          Route 5-item single-type pipes, wire power grids, ship 10-item truckloads, and deploy
          Air Scrubbers before factory smog devastates your efficiency.
        </p>

        {/* Tutorial */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 text-xs text-slate-300">
          <div className="p-3 rounded bg-[#0e1318] border border-white/10">
            <div className="font-semibold text-amber-300 mb-1">1. Extract, Smelt &amp; Ship (Batch 10)</div>
            <p className="text-slate-400 leading-relaxed">
              Mine Coal, Iron, or Gold (400 XP) with 1x1 Drills. Feed Ore + Water (+ Coal boost) into
              the Ore Smelter&apos;s left bay (Top/Back/Bottom inputs), cast Bars in Press Bar, and send
              to Truck Depot — trucks dispatch &amp; sell once <strong className="text-slate-200">10 items</strong> are collected.
            </p>
          </div>

          <div className="p-3 rounded bg-[#0e1318] border border-white/10">
            <div className="font-semibold text-sky-300 mb-1">2. Pipes, Intersections &amp; Power</div>
            <p className="text-slate-400 leading-relaxed">
              Pipes hold up to <strong className="text-slate-200">5 items of 1 type</strong> (normal pipes carrying different items won&apos;t connect). Use{' '}
              <strong className="text-slate-200">Intersection Pipe</strong> for 4-way splits and{' '}
              <strong className="text-cyan-300">Pipe Tool</strong> to redirect flow. Hover Generators/Poles to view wire radius.
            </p>
          </div>

          <div className="p-3 rounded bg-[#0e1318] border border-white/10">
            <div className="font-semibold text-emerald-300 mb-1">3. Pollution Stages &amp; Air Scrubbers</div>
            <p className="text-slate-400 leading-relaxed">
              Smog reduces efficiency at <strong className="text-slate-200">25%</strong>,{' '}
              <strong className="text-slate-200">50%</strong>, <strong className="text-slate-200">75%</strong>, and{' '}
              <strong className="text-red-400">100%</strong>. Deploy 2x2 <strong className="text-emerald-300">Air Scrubbers</strong> (120 XP) fed with Water + 55W power to scrub pollution.
            </p>
          </div>

          <div className="p-3 rounded bg-[#0e1318] border border-white/10">
            <div className="font-semibold text-slate-100 mb-1">4. Inventory &amp; Refunds</div>
            <p className="text-slate-400 leading-relaxed">
              Demolishing machines stores them in Inventory (max 20; no refund if full), while Pipes refund 100% Coins. Machines show item colors: Gold (yellow), Iron (orange/silver), Coal (dark), Water (blue).
            </p>
          </div>
        </div>

        {/* Hotkeys & Controls */}
        <div className="mt-3 p-3 rounded bg-[#0e1318] border border-white/10 text-xs">
          <div className="font-semibold text-amber-300 mb-2">Hotkeys &amp; Controls</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span>Inspect / Clear Tool</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                I / Esc
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Wire Cable Tool</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300 bg-[#1a222c] border border-white/15 rounded">
                C
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Pipe Redirect Tool</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-300 bg-[#1a222c] border border-white/15 rounded">
                P
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Rotate Machine (90°)</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                R
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Demolish / Store</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-red-300 bg-[#1a222c] border border-white/15 rounded">
                X
              </kbd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Zoom Map In / Out</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                + / - / Scroll
              </kbd>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-0.5 border-t border-white/5">
              <span>Pan Camera</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 bg-[#1a222c] border border-white/15 rounded">
                WASD / Arrows / Drag Grass / Right-Drag
              </kbd>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-5">
          {isPaused ? (
            <>
              <button
                type="button"
                onClick={onResume}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Resume Game</span>
              </button>
              <button
                type="button"
                onClick={onStartNew}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1e2630] hover:bg-[#28323f] text-slate-200 border border-white/10 rounded-md transition-colors whitespace-nowrap cursor-pointer"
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
                  className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Continue Factory</span>
                </button>
              )}

              <button
                type="button"
                onClick={onStartNew}
                className={`flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  hasSavedFactory
                    ? 'bg-[#1e2630] hover:bg-[#28323f] text-slate-200 border border-white/10'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                }`}
              >
                {hasSavedFactory ? <RotateCcw className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                <span>{hasSavedFactory ? 'Start New Factory' : 'Start Game'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
