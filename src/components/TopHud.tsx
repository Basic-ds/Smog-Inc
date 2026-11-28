import React from 'react';
import {
  BookOpen,
  Menu,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Crosshair,
} from 'lucide-react';
import { MAX_MACHINE_INVENTORY, UNLOCK_MILESTONES } from '../game/constants';
import { EcoTier, GameStateMode } from '../game/types';

interface TopHudProps {
  coins: number;
  xp: number;
  inventoryCount: number;
  totalSupplyW: number;
  totalDemandW: number;
  pollution: number;
  ecoTier: EcoTier;
  efficiency: number;
  simSpeed: 1 | 2;
  mode: GameStateMode;
  muted: boolean;
  onTogglePause: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onOpenTech: () => void;
  onResetCamera: () => void;
  onResetFactory: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  coins,
  xp,
  inventoryCount,
  totalSupplyW,
  totalDemandW,
  pollution,
  ecoTier,
  efficiency,
  simSpeed,
  mode,
  muted,
  onTogglePause,
  onToggleSpeed,
  onToggleMute,
  onOpenTech,
  onResetCamera,
  onResetFactory,
}) => {
  const nextMilestone = UNLOCK_MILESTONES.find((m) => xp < m.xp);
  const ecoColor =
    ecoTier === 'Clean'
      ? 'text-emerald-400'
      : ecoTier === 'Hazy'
      ? 'text-lime-300'
      : ecoTier === 'Polluted'
      ? 'text-amber-400'
      : ecoTier === 'Severe'
      ? 'text-orange-400'
      : 'text-red-500';

  const powerOverload = totalDemandW > totalSupplyW;

  return (
    <header className="flex items-center justify-between gap-4 px-5 py-2.5 bg-[#141a21] border-b border-white/10 select-none">
      {/* Brand */}
      <div className="flex items-center gap-3 shrink-0">
        <span
          className="text-base tracking-wide text-amber-400 whitespace-nowrap"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          SMOG INC.
        </span>
      </div>

      {/* Unboxed Telemetry Metrics (Zero-Pill Discipline) */}
      <div className="flex items-center gap-3.5 text-xs sm:text-sm overflow-x-auto whitespace-nowrap">
        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">Coins</span>
          <span className="font-mono font-bold text-amber-400 tabular-nums">
            {coins}
          </span>
        </div>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">XP</span>
          <span className="font-mono font-bold text-emerald-400 tabular-nums">
            {xp}
            {nextMilestone ? `/${nextMilestone.xp}` : ' MAX'}
          </span>
        </div>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">Inv</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              inventoryCount >= MAX_MACHINE_INVENTORY
                ? 'text-red-400'
                : inventoryCount > 0
                ? 'text-emerald-300'
                : 'text-slate-300'
            }`}
          >
            {inventoryCount}/{MAX_MACHINE_INVENTORY}
          </span>
        </div>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">Power</span>
          <span
            className={`font-mono font-bold tabular-nums ${
              powerOverload ? 'text-red-400' : 'text-sky-400'
            }`}
          >
            {totalSupplyW}W / {totalDemandW}W
          </span>
        </div>

        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>

        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">Environment</span>
          <span className={`font-mono font-bold tabular-nums ${ecoColor}`}>
            {ecoTier} ({Math.round(pollution)}% Smog · {Math.round(efficiency * 100)}% Eff)
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenTech}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Unlocks</span>
        </button>

        <button
          type="button"
          onClick={onTogglePause}
          title={mode === 'PAUSED' ? 'Close Menu & Resume' : 'Open Game Menu'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#1e2630] hover:bg-[#28323f] border border-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {mode === 'PAUSED' ? (
            <>
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              <span>Resume</span>
            </>
          ) : (
            <>
              <Menu className="w-3.5 h-3.5 text-amber-400" />
              <span>Menu</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleSpeed}
          className="px-2.5 py-1.5 text-xs font-mono font-bold text-slate-200 bg-[#1e2630] hover:bg-[#28323f] border border-white/10 rounded-md transition-colors tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
          title="Toggle Simulation Speed"
        >
          {simSpeed}x
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          className="p-1.5 text-slate-300 hover:text-white bg-[#1e2630] hover:bg-[#28323f] border border-white/10 rounded-md transition-colors cursor-pointer"
          title="Center Camera"
          aria-label="Center Camera"
        >
          <Crosshair className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className="p-1.5 text-slate-300 hover:text-white bg-[#1e2630] hover:bg-[#28323f] border border-white/10 rounded-md transition-colors cursor-pointer"
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onResetFactory}
          className="p-1.5 text-slate-300 hover:text-red-300 bg-[#1e2630] hover:bg-red-500/15 border border-white/10 rounded-md transition-colors cursor-pointer"
          title="Reset Factory"
          aria-label="Reset Factory"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
