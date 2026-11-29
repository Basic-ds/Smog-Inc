import React from 'react';
import { ArrowRightLeft, Cable, Trash2, X } from 'lucide-react';
import {
  getJunctionOpenDirs,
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
  MolderRecipe,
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
  onChangeMolderRecipe: (machineId: string, recipe: MolderRecipe) => void;
  onDisconnectWires: (machineId: string) => void;
  onDemolish: (machineId: string) => void;
}

const BUFFER_KEYS: ResourceType[] = [
  'water',
  'recycled_water',
  'high_pressure_steam',
  'rich_soil',
  'dirt',
  'raw_coal',
  'raw_iron',
  'raw_gold',
  'liquid_iron',
  'liquid_gold',
  'iron_bolt',
  'iron_plate',
  'iron_bar',
  'gold_bar',
];

const DIR_LABELS: Record<Direction, string> = {
  0: 'North',
  1: 'East',
  2: 'South',
  3: 'West',
};

const MOLDER_RECIPES: Array<{ key: MolderRecipe; label: string; ratio: string }> = [
  { key: 'bolt', label: 'Bolt', ratio: '1→2' },
  { key: 'bar', label: 'Bar', ratio: '1→1' },
  { key: 'plate', label: 'Plate', ratio: '2→1' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  machine,
  wires,
  network,
  totalInventory,
  onClose,
  onRedirectPipe,
  onChangeMolderRecipe,
  onDisconnectWires,
  onDemolish,
}) => {
  const spec = MACHINE_CATALOG[machine.type];
  const wireCount = countWiresForNode(wires, machine.id);
  const iconUrl = getMachineIconUrl(machine.type);

  const nonEmptyBuffers = BUFFER_KEYS.filter((k) => machine.buffers[k] > 0);
  const isPipe = isPipeMachine(machine.type);
  const inventoryFull = totalInventory >= MAX_MACHINE_INVENTORY;

  const isConsumer = spec.powerDelta < 0;
  const isGenerator = spec.powerDelta > 0;
  const requiredW = isConsumer ? Math.abs(spec.powerDelta) : 0;
  const receivedW = machine.powerReceivedW ?? 0;
  const powerSufficient = !isConsumer || receivedW + 0.001 >= requiredW;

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
              {machine.width}x{machine.height} · ({machine.x}, {machine.y})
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

      {/* Status, Power & Ports */}
      <div className="py-2.5 space-y-2 border-b border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Status</span>
          <span
            className={`font-mono font-bold ${
              machine.status === 'Active'
                ? 'text-emerald-400'
                : machine.status === 'Unpowered' || machine.status === 'Waste Full'
                ? 'text-red-400'
                : 'text-amber-300'
            }`}
          >
            {machine.status}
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

        {isConsumer && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Power Consumption</span>
              <span className="font-mono text-slate-200 tabular-nums">{requiredW}W</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Power Received</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  powerSufficient ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {receivedW.toFixed(1)}W ({powerSufficient ? 'Sufficient' : 'Insufficient'})
              </span>
            </div>
          </>
        )}

        {isGenerator && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Power Output</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                receivedW > 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              +{receivedW.toFixed(0)}W
              {network && network.consumerCount > 0
                ? network.supplyW >= network.demandW
                  ? ` (${network.consumerCount} mach · +${network.extraPerMachineW.toFixed(1)}W extra)`
                  : ` (${Math.round(network.ratio * 100)}% of ${network.demandW}W)`
                : ''}
            </span>
          </div>
        )}

        {machine.type === 'power_pole' && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Power</span>
            <span className="font-mono text-sky-300">Relay (0W)</span>
          </div>
        )}

        {!isConsumer && !isGenerator && !isPipe && machine.type !== 'power_pole' && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Power</span>
            <span className="font-mono text-emerald-400">None Required (0W)</span>
          </div>
        )}

        {spec.canWire && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Power Port</span>
            <span className="font-mono text-sky-300 tabular-nums">
              {wireCount}/{spec.maxWires} linked
              {network
                ? ` · Grid ${network.supplyW}W/${network.demandW}W`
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

        {machine.type === 'pipe' && (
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
                  ? 'Auto'
                  : DIR_LABELS[machine.pipeRedirectDir]}
              </span>
            </div>
          </>
        )}

        {machine.type === 'pipe_junction' && (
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
              <span className="text-slate-400">3-Way Arms</span>
              <span className="font-mono text-cyan-300">
                {getJunctionOpenDirs(machine.rotation)
                  .map((d) => DIR_LABELS[d][0])
                  .join(' / ')}
              </span>
            </div>
          </>
        )}

        {machine.type === 'pipe_intersection' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Vertical (N↔S)</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {machine.pipeVertItem && machine.pipeVertCount > 0
                  ? `${RESOURCE_META[machine.pipeVertItem].label} ×${machine.pipeVertCount}/5`
                  : 'Empty (0/5)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Horizontal (E↔W)</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {machine.pipeHorzItem && machine.pipeHorzCount > 0
                  ? `${RESOURCE_META[machine.pipeHorzItem].label} ×${machine.pipeHorzCount}/5`
                  : 'Empty (0/5)'}
              </span>
            </div>
          </>
        )}

        {machine.type === 'discharge_pipe' && (
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Total Dumped</span>
            <span className="font-mono text-teal-300 tabular-nums">
              {machine.totalShipped} units (0 smog)
            </span>
          </div>
        )}

        {machine.type === 'truck_depot' && (() => {
          const cargo =
            machine.buffers.raw_coal +
            machine.buffers.iron_bolt +
            machine.buffers.iron_plate +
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
                <span className="text-slate-400">Total Shipped</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {machine.totalShipped} units
                </span>
              </div>
            </>
          );
        })()}
      </div>

      {/* Industrial Molder Iron Recipe Selector */}
      {machine.type === 'molder' && (
        <div className="py-2.5 border-b border-white/10">
          <div className="text-slate-400 mb-1.5">Iron Mold Mode</div>
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#0e1318] rounded border border-white/10">
            {MOLDER_RECIPES.map((rec) => {
              const active = machine.molderRecipe === rec.key;
              return (
                <button
                  key={rec.key}
                  type="button"
                  onClick={() => onChangeMolderRecipe(machine.id, rec.key)}
                  className={`px-1.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div>{rec.label}</div>
                  <div className="font-mono text-[10px] opacity-80">{rec.ratio}</div>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5">
            Liquid Gold always molds Gold Bar (1→1).
          </div>
        </div>
      )}

      {/* Internal Buffers */}
      {!isPipe && machine.type !== 'power_pole' && machine.type !== 'discharge_pipe' && (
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
        {(machine.type === 'pipe' || machine.type === 'pipe_junction') && (
          <button
            type="button"
            onClick={() => onRedirectPipe(machine.x, machine.y)}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>{machine.type === 'pipe_junction' ? 'Rotate T' : 'Redirect'}</span>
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
