import React from 'react';
import { Check, Lock, X } from 'lucide-react';
import { UNLOCK_MILESTONES } from '../game/constants';

interface TechModalProps {
  open: boolean;
  xp: number;
  onClose: () => void;
}

export const TechModal: React.FC<TechModalProps> = ({ open, xp, onClose }) => {
  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside
        className={`absolute top-0 right-0 bottom-0 w-full max-w-md bg-[#141a21] border-l border-white/15 shadow-2xl flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2
              className="text-base text-amber-400"
              style={{ fontFamily: 'var(--font-pixel)' }}
            >
              Technology &amp; Field Guide
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Ship Coal, Iron Bars, and Gold Bars in batches of 10 to earn XP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded cursor-pointer"
            aria-label="Close Tech Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 p-5 space-y-3 overflow-y-auto foundry-scroll">
          {UNLOCK_MILESTONES.map((m) => {
            const unlocked = xp >= m.xp;
            return (
              <div
                key={m.xp}
                className={`p-3.5 rounded-md border ${
                  unlocked
                    ? 'bg-emerald-500/5 border-emerald-500/30'
                    : 'bg-[#0e1318] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unlocked ? (
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-slate-100">
                      {m.title}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      unlocked ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {m.xp} XP {unlocked ? '· Unlocked' : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{m.summary}</p>
                <div className="text-xs text-slate-200 mt-2 font-mono">
                  {m.unlocks.join(' · ')}
                </div>
              </div>
            );
          })}

          <div className="p-3.5 rounded-md bg-[#0e1318] border border-white/10 text-xs text-slate-300 space-y-2">
            <div className="font-semibold text-amber-300">Machine Item Color Guide</div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#facc15] border border-black/50" />
                <span>Gold (Ore / Molten / Bar)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#f97316] border border-black/50" />
                <span>Iron (Ore / Molten / Steel)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#334155] border border-[#94a3b8]" />
                <span>Coal (Fuel / Ore)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#38bdf8] border border-black/50" />
                <span>Water (Coolant)</span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-md bg-[#0e1318] border border-white/10 text-xs text-slate-300 space-y-1">
            <div className="font-semibold text-amber-300">Production, Scrubbing &amp; Wiring Guide</div>
            <p>
              Coal: Drill (1x1) → Pipe / Intersection Pipe → Truck Depot (ships at 10 items) = 10 Coins &amp; 4 XP each. Normal pipes holding different items stay disconnected.
            </p>
            <p>
              Iron / Gold: Ore + Water (+ optional Coal boost) into Ore Smelter Left Bay (Top/Back/Bottom inputs) → Press Bar → Truck Depot.
            </p>
            <p>
              Air Scrubber (2x2): Requires Water + 55W power to continuously remove smog.
            </p>
            <p>
              Power &amp; Keys: Press C to Wire, I to Inspect, P for Pipe Tool. Hover any Solar Panel, Wind Turbine, or Power Pole to see its 6.5-tile wire radius.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};
