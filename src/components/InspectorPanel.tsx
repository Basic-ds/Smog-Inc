import React from 'react';
import { ArrowRightLeft, Cable, Trash2, X } from 'lucide-react';
import {
  isPipeMachine,
  MACHINE_CATALOG,
  MAX_MACHINE_INVENTORY,
  RESOURCE_META,
  TRUCK_SELL_BATCH,
} from '../game/constants';
import { countWiresForNode } from '../game/simulation';
import { getMachineIconUrl } from '../game/sprites';
import {
  Direction,
  MachineEntity,
  PowerNetworkSummary,
  PowerWire,
  ResourceType,
} from '../game/types';

interface InspectorPanelProps {
  machine: MachineEntity;
  wires: PowerWire[];
  network?: PowerNetworkSummary;
  totalInventory: number;
  onClose: () => void;
  onRedirectPipe: (x: number, y: number, dir?: Direction | null) => void;
  onDisconnectWires: (machineId: string) => void;
  onDemolish: (machineId: string) => void;
}

const BUFFER_KEYS: ResourceType[] = [
  'water',
  'raw_coal',
  'raw_iron',
  'raw_gold',
  'liquid_iron',
  'liquid_gold',
  'iron_bar',
  'gold_bar',
];

const DIR_LABELS: Record<Direction, string> = {
  0: 'North',
  1: 'East',
  2: 'South',
  3: 'West',
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  machine,
  wires,
  network,
  totalInventory,
  onClose,
  onRedirectPipe,
  onDisconnectWires,
  onDemolish,
}) => {
  const spec = MACHINE_CATALOG[machine.type];
  const wireCount = countWiresForNode(wires, machine.id);
  const iconUrl = getMachineIconUrl(machine.type);

  const nonEmptyBuffers = BUFFER_KEYS.filter((k) => machine.buffers[k] > 0);
  const isPipe = isPipeMachine(machine.type);
  const inventoryFull = totalInventory >= MAX_MACHINE_INVENTORY;

  return (
    <aside className="w-72 bg-[#141a21]/95 backdrop-blur-sm border border-white/15 rounded-lg p-3.5 shadow-xl text-xs select-none">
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
              {machine.width}x{machine.height} · ({machine.x}, {machine.y})
              {machine.oreKind ? ` · ${machine.oreKind.toUpperCase()}` : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
          aria-label="Close Inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Status & Power */}
      <div className="py-2.5 space-y-2 border-b border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Status</span>
          <span
            className={`font-mono font-bold ${
              machine.status === 'Active'
                ? 'text-emerald-400'
                : machine.status === 'Unpowered'
                ? 'text-red-400'
                : 'text-amber-300'
            }`}
          >
            {machine.status}
          </span>
        </div>

        {spec.canWire && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Power Port</span>
            <span className="font-mono text-sky-300 tabular-nums">
              {wireCount}/{spec.maxWires} linked
              {network
                ? ` · ${network.supplyW}W/${network.demandW}W`
                : ' · Offline'}
            </span>
          </div>
        )}

        {spec.pollutionPerTick !== 0 && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">
              {spec.pollutionPerTick < 0 ? 'Pollution Scrub' : 'Emissions'}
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

        {isPipe && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Pipe Buffer (1 type)</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {machine.pipeItem && machine.pipeCount > 0
                  ? `${RESOURCE_META[machine.pipeItem].label} ×${machine.pipeCount}/5`
                  : 'Empty (0/5)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Flow Redirect</span>
              <span className="font-mono text-cyan-300">
                {machine.pipeRedirectDir === null
                  ? machine.type === 'pipe_intersection'
                    ? 'Auto (4-Way Split)'
                    : 'Auto'
                  : DIR_LABELS[machine.pipeRedirectDir]}
              </span>
            </div>
          </>
        )}

        {machine.type === 'truck_depot' && (() => {
          const cargo =
            machine.buffers.raw_coal +
            machine.buffers.iron_bar +
            machine.buffers.gold_bar;
          return (
            <>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Cargo Batch</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    cargo >= TRUCK_SELL_BATCH ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {cargo}/{TRUCK_SELL_BATCH} items
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Accepts</span>
                <span className="font-mono text-slate-300 text-[11px]">
                  Coal, Iron Bar, Gold Bar
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Total Shipped</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {machine.totalShipped} units
                </span>
              </div>
            </>
          );
        })()}
      </div>

      {/* Internal Buffers */}
      {!isPipe && machine.type !== 'power_pole' && (
        <div className="py-2.5 border-b border-white/10">
          <div className="text-slate-400 mb-1.5">Buffers</div>
          {nonEmptyBuffers.length === 0 ? (
            <div className="text-slate-500 italic">No items stored</div>
          ) : (
            <div className="space-y-1">
              {nonEmptyBuffers.map((res) => (
                <div
                  key={res}
                  className="flex items-center justify-between font-mono text-[11px]"
                >
                  <span className="flex items-center gap-1.5 text-slate-200">
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-black/60 shrink-0"
                      style={{ backgroundColor: RESOURCE_META[res].color }}
                    />
                    <span>{RESOURCE_META[res].label}</span>
                  </span>
                  <span className="text-amber-300 tabular-nums">
                    {machine.buffers[res]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="pt-2.5 flex flex-wrap items-center gap-2">
        {isPipe && (
          <button
            type="button"
            onClick={() => onRedirectPipe(machine.x, machine.y)}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Redirect</span>
          </button>
        )}
        {spec.canWire && wireCount > 0 && (
          <button
            type="button"
            onClick={() => onDisconnectWires(machine.id)}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Cable className="w-3.5 h-3.5" />
            <span>Unwire</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onDemolish(machine.id)}
          className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded transition-colors whitespace-nowrap cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>
            {isPipe
              ? `Demolish (+${spec.cost}c)`
              : inventoryFull
              ? 'Scrap (No Refund)'
              : 'Demolish (+1 Inv)'}
          </span>
        </button>
      </div>
    </aside>
  );
};
