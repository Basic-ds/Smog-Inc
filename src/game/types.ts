export type GameStateMode = 'TITLE_MENU' | 'PLAYING' | 'PAUSED';

export type TerrainType =
  | 'grass'
  | 'forest'
  | 'lake'
  | 'shore'
  | 'ore_coal'
  | 'ore_iron'
  | 'ore_gold';

export type MachineType =
  | 'solar_panel'
  | 'wind_turbine'
  | 'power_pole'
  | 'pipe'
  | 'pipe_intersection'
  | 'drill'
  | 'water_pump'
  | 'ore_smelter'
  | 'press_bar'
  | 'scrubber'
  | 'truck_depot';

export type Direction = 0 | 1 | 2 | 3; // 0=North, 1=East, 2=South, 3=West

export type ToolMode =
  | { kind: 'select' }
  | { kind: 'build'; machineType: MachineType }
  | { kind: 'pipe_redirect' }
  | { kind: 'wire' }
  | { kind: 'demolish' };

export type ResourceType =
  | 'water'
  | 'raw_coal'
  | 'raw_iron'
  | 'raw_gold'
  | 'liquid_iron'
  | 'liquid_gold'
  | 'iron_bar'
  | 'gold_bar';

export type EcoTier = 'Clean' | 'Hazy' | 'Polluted' | 'Severe' | 'Toxic';

export type InventoryMachineType = Exclude<MachineType, 'pipe' | 'pipe_intersection'>;
export type MachineInventory = Record<InventoryMachineType, number>;

export interface GridCell {
  x: number;
  y: number;
  terrain: TerrainType;
  variant: number;
}

export interface MachineBuffers {
  water: number;
  raw_coal: number;
  raw_iron: number;
  raw_gold: number;
  liquid_iron: number;
  liquid_gold: number;
  iron_bar: number;
  gold_bar: number;
}

export type MachineStatusReason =
  | 'Active'
  | 'Idle'
  | 'Unpowered'
  | 'Low Power'
  | 'Needs Ore'
  | 'Needs Water'
  | 'Needs Liquid'
  | 'Output Full'
  | 'Waiting Cargo';

export interface PortSpec {
  lx: number; // local tile x within unrotated footprint
  ly: number; // local tile y within unrotated footprint
  dir: Direction; // local outward direction
  kind: 'input' | 'output';
  label: string;
}

export interface WorldPort {
  x: number; // tile inside machine footprint
  y: number;
  dir: Direction; // outward direction in world space
  nx: number; // neighbor tile outside this port
  ny: number;
  kind: 'input' | 'output';
  label: string;
}

export interface MachineEntity {
  id: string;
  type: MachineType;
  x: number; // top-left grid x
  y: number; // top-left grid y
  width: number; // world width in tiles
  height: number; // world height in tiles
  rotation: Direction; // 0, 1, 2, 3 (90 deg steps)
  oreKind?: 'coal' | 'iron' | 'gold';
  buffers: MachineBuffers;
  progress: number;
  powerRatio: number;
  isPowered: boolean;
  networkId: number | null;
  status: MachineStatusReason;
  smeltBoostTicks: number;
  totalShipped: number;
  // Pipe state (only used when type === 'pipe': max 5 items of 1 item type)
  pipeItem: ResourceType | null;
  pipeCount: number;
  pipeProgress: number;
  pipeFromDir: Direction | null;
  pipeLastOutDir: Direction | null;
  pipeStepCooldown: number;
  pipeRedirectDir: Direction | null;
}

export interface PowerWire {
  id: string;
  fromId: string;
  toId: string;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  tone: 'coin' | 'xp' | 'warn';
  age: number;
}

export interface SmogParticle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  age: number;
  maxAge: number;
}

export interface TruckAnimation {
  depotId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  offsetX: number;
  phase: 'arriving' | 'loading' | 'departing';
  timer: number;
}

export interface PowerNetworkSummary {
  id: number;
  supplyW: number;
  demandW: number;
  ratio: number;
  nodeCount: number;
}

export interface GameState {
  mode: GameStateMode;
  simSpeed: 1 | 2;
  coins: number;
  xp: number;
  inventory: MachineInventory;
  pollution: number; // 0 - 100
  ecoTier: EcoTier;
  efficiency: number; // 1.0 | 0.85 | 0.70 | 0.55 | 0.40
  totalSupplyW: number;
  totalDemandW: number;
  tickCount: number;
  grid: GridCell[][];
  machines: Record<string, MachineEntity>;
  wires: PowerWire[];
  popups: FloatingPopup[];
  smog: SmogParticle[];
  trucks: TruckAnimation[];
  networks: Record<number, PowerNetworkSummary>;
}

export type MachineCategory = 'Power' | 'Extraction' | 'Processing' | 'Logistics';

export interface MachineCatalogItem {
  type: MachineType;
  name: string;
  category: MachineCategory;
  baseWidth: number;
  baseHeight: number;
  rotatable: boolean;
  cost: number;
  unlockXp: number;
  powerDelta: number; // positive = generates, negative = consumes, 0 = passive
  pollutionPerTick: number;
  canWire: boolean;
  maxWires: number; // every consumer machine has 1 power input
  ports: PortSpec[];
  description: string;
  placementRule: string;
}

export interface UnlockMilestone {
  xp: number;
  title: string;
  summary: string;
  unlocks: string[];
}
