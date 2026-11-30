import React from 'react';
import { MACHINE_CATALOG } from '../game/constants';
import { getMachineIconUrl } from '../game/sprites';
import { MachineType } from '../game/types';

interface BuildItemHoverPanelProps {
  machineType: MachineType;
  inventoryCount: number;
  coins: number;
  xp: number;
  onClose: () => void;
}

export const BuildItemHoverPanel: React.FC<BuildItemHoverPanelProps> = ({
  machineType,
  xp,
}) => {
  const spec = MACHINE_CATALOG[machineType];
  const iconUrl = getMachineIconUrl(machineType);
  const unlocked = xp >= spec.unlockXp;

  return (
    <aside className="w-76 bg-[#141a21]/95 backdrop-blur-sm border border-white/15 rounded-lg p-3.5 shadow-xl text-xs select-none">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded bg-[#0e1318] border border-white/10 flex items-center justify-center shrink-0">
            <img src={iconUrl} alt={spec.name} className="w-8 h-8 pixelated" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100 leading-tight">
              {spec.name}
            </h3>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">
              {spec.baseWidth}×{spec.baseHeight} · {spec.category}
            </div>
          </div>
        </div>
        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
          Preview
        </span>
      </div>

      {/* Details */}
      <div className="py-2.5 space-y-2 border-b border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Cost / Value</span>
          <span className="font-mono font-bold text-amber-400 tabular-nums">
            {spec.cost} Coins
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Input</span>
          <span className="font-mono text-slate-200 text-right">{spec.inputSummary}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Output</span>
          <span className="font-mono text-slate-200 text-right">{spec.outputSummary}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-400">Power Delta</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              spec.powerDelta > 0
                ? 'text-emerald-400'
                : spec.powerDelta < 0
                ? 'text-sky-400'
                : 'text-slate-300'
            }`}
          >
            {spec.powerDelta > 0
              ? `+${spec.powerDelta}W`
              : spec.powerDelta < 0
              ? `${spec.powerDelta}W`
              : '0W'}
          </span>
        </div>

        {spec.pollutionPerTick !== 0 && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">
              {spec.pollutionPerTick < 0 ? 'Smog Scrubber' : 'Emissions'}
            </span>
            <span
              className={`font-mono tabular-nums ${
                spec.pollutionPerTick < 0 ? 'text-emerald-400 font-bold' : 'text-slate-300'
              }`}
            >
              {spec.pollutionPerTick > 0
                ? `+${spec.pollutionPerTick.toFixed(2)}`
                : spec.pollutionPerTick.toFixed(2)}{' '}
              smog/s
            </span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-slate-400">Unlock Requirement</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              unlocked ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {spec.unlockXp} XP {unlocked ? '· Unlocked' : '· Locked'}
          </span>
        </div>
      </div>

      {/* Description & Placement Rule */}
      <div className="pt-2.5 space-y-1.5 text-slate-300">
        <p className="text-[11px] leading-relaxed text-slate-300">{spec.description}</p>
        <div className="text-[10px] font-mono text-slate-400">
          Rule: {spec.placementRule}
        </div>
      </div>
    </aside>
  );
};
