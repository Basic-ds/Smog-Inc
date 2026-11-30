import {
  Direction,
  GridCell,
  MachineBuffers,
  MachineCatalogItem,
  MachineEntity,
  MachineInventory,
  MachineType,
  ResourceType,
  TerrainType,
  UnlockMilestone,
  WorldPort,
} from './types';

export const APP_VERSION = 'v1.8.8';
export const GRID_COLS = 32;
export const GRID_ROWS = 32;
export const BASE_TILE_PX = 16;
export const RENDER_TILE_PX = 36;
export const MAX_WIRE_RANGE = 6.5; // tiles between machine centers
export const MAX_MACHINE_INVENTORY = 20;
export const PIPE_MAX_ITEMS = 5;
export const TRUCK_SELL_BATCH = 10;
export const TRUCK_MAX_CARGO = 20;
export const STORAGE_KEY = 'smog_inc_save_v2';

export function isPipeMachine(type: MachineType): boolean {
  return type === 'pipe' || type === 'pipe_junction' || type === 'pipe_intersection';
}

export const INITIAL_COINS = 300;
export const INITIAL_XP = 0;

export function createEmptyInventory(): MachineInventory {
  return {
    solar_panel: 0,
    wind_turbine: 0,
    steam_turbine: 0,
    boiler: 0,
    power_pole: 0,
    discharge_pipe: 0,
    coal_drill: 0,
    iron_drill: 0,
    water_pump: 0,
    dig_site: 0,
    trommel: 0,
    ore_smelter: 0,
    molder: 0,
    scrubber: 0,
    truck_depot: 0,
  };
}

export const DIR_VEC: Record<Direction, { dx: number; dy: number }> = {
  0: { dx: 0, dy: -1 }, // North
  1: { dx: 1, dy: 0 },  // East
  2: { dx: 0, dy: 1 },  // South
  3: { dx: -1, dy: 0 }, // West
};

export function oppositeDir(d: Direction): Direction {
  return ((d + 2) % 4) as Direction;
}

export function getPipeOutDir(rotation: Direction): Direction {
  return ((1 + rotation) % 4) as Direction;
}

export function getPipeRotationForOutDir(outDir: Direction): Direction {
  return ((outDir + 3) % 4) as Direction;
}

export function getJunctionOpenDirs(rotation: Direction): Direction[] {
  return [
    ((0 + rotation) % 4) as Direction,
    ((1 + rotation) % 4) as Direction,
    ((2 + rotation) % 4) as Direction,
  ];
}

export function isJunctionArm(rotation: Direction, dir: Direction): boolean {
  return dir !== (((3 + rotation) % 4) as Direction);
}

export const RESOURCE_META: Record<
  ResourceType,
  { label: string; short: string; color: string; coinValue: number; xpValue: number }
> = {
  water: { label: 'Water', short: 'H2O', color: '#38bdf8', coinValue: 0, xpValue: 0 },
  recycled_water: { label: 'Recycled Water', short: 'R-H2O', color: '#2dd4bf', coinValue: 0, xpValue: 0 },
  high_pressure_steam: { label: 'High-Pressure Steam', short: 'STEAM', color: '#e2e8f0', coinValue: 0, xpValue: 0 },
  rich_soil: { label: 'Rich Soil', short: 'SOIL', color: '#78350f', coinValue: 0, xpValue: 0 },
  dirt: { label: 'Dirt', short: 'DIRT', color: '#a16207', coinValue: 0, xpValue: 0 },
  raw_coal: { label: 'Raw Coal', short: 'COAL', color: '#334155', coinValue: 10, xpValue: 2 },
  raw_iron: { label: 'Raw Iron', short: 'FE', color: '#c2410c', coinValue: 0, xpValue: 0 },
  raw_gold: { label: 'Raw Gold', short: 'AU', color: '#eab308', coinValue: 0, xpValue: 0 },
  liquid_iron: { label: 'Liquid Iron', short: 'L-FE', color: '#f97316', coinValue: 0, xpValue: 0 },
  liquid_gold: { label: 'Liquid Gold', short: 'L-AU', color: '#facc15', coinValue: 0, xpValue: 0 },
  iron_bolt: { label: 'Iron Bolt', short: 'BOLT', color: '#94a3b8', coinValue: 8, xpValue: 1.5 },
  iron_plate: { label: 'Iron Plate', short: 'PLATE', color: '#cbd5e1', coinValue: 18, xpValue: 3 },
  iron_bar: { label: 'Iron Bar', short: 'FE-BAR', color: '#e2e8f0', coinValue: 38, xpValue: 7 },
  gold_bar: { label: 'Gold Bar', short: 'AU-BAR', color: '#fde047', coinValue: 95, xpValue: 16 },
};

export const MACHINE_CATALOG: Record<MachineType, MachineCatalogItem> = {
  solar_panel: {
    type: 'solar_panel',
    name: 'Solar Panel',
    category: 'Power',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: false,
    cost: 45,
    unlockXp: 0,
    powerDelta: 30,
    pollutionPerTick: 0,
    canWire: true,
    maxWires: 2,
    ports: [],
    description: '2x2 clean solar array generating 30W (allocated by machine need, extra shared equally).',
    placementRule: 'Place on open 2x2 grass.',
    inputSummary: 'Sunlight',
    outputSummary: '+30W Power',
  },
  wind_turbine: {
    type: 'wind_turbine',
    name: 'Wind Turbine',
    category: 'Power',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: false,
    cost: 90,
    unlockXp: 240,
    powerDelta: 65,
    pollutionPerTick: 0,
    canWire: true,
    maxWires: 3,
    ports: [],
    description: '2x2 high-output clean wind generator supplying 65W (90c).',
    placementRule: 'Place on open 2x2 grass.',
    inputSummary: 'Wind',
    outputSummary: '+65W Power',
  },
  boiler: {
    type: 'boiler',
    name: 'Boiler',
    category: 'Power',
    baseWidth: 2,
    baseHeight: 1,
    rotatable: true,
    cost: 75,
    unlockXp: 40,
    powerDelta: 0,
    pollutionPerTick: 1.15,
    canWire: false,
    maxWires: 0,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Back In' },
      { lx: 0, ly: 0, dir: 2, kind: 'input', label: 'Bottom In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Steam Out' },
    ],
    description: '2x1 coal-fired boiler (2 inputs, 1 steam output, no power needed). Boils Water + Coal into High-Pressure Steam & smog.',
    placementRule: 'Place on open 2x1 grass.',
    inputSummary: 'Water + Raw Coal',
    outputSummary: 'High-Pressure Steam',
  },
  steam_turbine: {
    type: 'steam_turbine',
    name: 'Steam Turbine',
    category: 'Power',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: true,
    cost: 150,
    unlockXp: 40,
    powerDelta: 110,
    pollutionPerTick: 0,
    canWire: true,
    maxWires: 4,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Steam In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Recycled H2O Out', outputs: ['recycled_water'] },
    ],
    description: '2x2 turbine converting High-Pressure Steam into 110W + Recycled Water (stalls if waste backs up).',
    placementRule: 'Place on open 2x2 grass.',
    inputSummary: 'High-Pressure Steam',
    outputSummary: '+110W Power + Recycled H2O',
  },
  power_pole: {
    type: 'power_pole',
    name: 'Power Pole',
    category: 'Power',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: false,
    cost: 10,
    unlockXp: 0,
    powerDelta: 0,
    pollutionPerTick: 0,
    canWire: true,
    maxWires: 6,
    ports: [],
    description: '1x1 relay tower (up to 6 cable links) distributing power by machine need and sharing surplus equally.',
    placementRule: 'Place on grass or shore.',
    inputSummary: 'Grid Power',
    outputSummary: 'Need + Equal Extra',
  },
  pipe: {
    type: 'pipe',
    name: 'Pipe',
    category: 'Logistics',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: false,
    cost: 5,
    unlockXp: 0,
    powerDelta: 0,
    pollutionPerTick: 0,
    canWire: false,
    maxWires: 0,
    ports: [],
    description: '1x1 single-connection conduit (holds up to 5 items of 1 type; max 1 input & 1 output path).',
    placementRule: 'Place on grass or shore.',
    inputSummary: '1 Connection (1 type)',
    outputSummary: 'Auto / 1-Way Flow',
  },
  pipe_junction: {
    type: 'pipe_junction',
    name: 'Junction Pipe',
    category: 'Logistics',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 5,
    unlockXp: 0,
    powerDelta: 0,
    pollutionPerTick: 0,
    canWire: false,
    maxWires: 0,
    ports: [],
    description: '1x1 3-direction T-junction (press R to rotate). Merges 2 inputs into 1 or splits 1 input into 2 equally (1 item type only).',
    placementRule: 'Place on grass or shore.',
    inputSummary: '1 Item Type (3-Way T)',
    outputSummary: '2→1 Merge / 1→2 Split',
  },
  pipe_intersection: {
    type: 'pipe_intersection',
    name: 'Intersection Pipe',
    category: 'Logistics',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: false,
    cost: 5,
    unlockXp: 0,
    powerDelta: 0,
    pollutionPerTick: 0,
    canWire: false,
    maxWires: 0,
    ports: [],
    description: '1x1 straight-through cross junction (same cost as Pipe). Transfers items only vertically (N/S) or horizontally (E/W).',
    placementRule: 'Place on grass or shore.',
    inputSummary: 'N↔S / E↔W Lanes',
    outputSummary: 'Straight Cross-Through',
  },
  discharge_pipe: {
    type: 'discharge_pipe',
    name: 'Discharge Pipe',
    category: 'Logistics',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 15,
    unlockXp: 0,
    powerDelta: 0,
    pollutionPerTick: 0,
    canWire: false,
    maxWires: 0,
    ports: [{ lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Waste In' }],
    description: '1x1 ground drain (1 input, press R to rotate) that safely dumps Water, Recycled Water, or Dirt with zero pollution.',
    placementRule: 'Place on grass or shore.',
    inputSummary: 'Water / Recycled H2O / Dirt',
    outputSummary: 'Ground Dump (No Pollution)',
  },
  coal_drill: {
    type: 'coal_drill',
    name: 'Coal Drill',
    category: 'Extraction',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 30,
    unlockXp: 0,
    powerDelta: -20,
    pollutionPerTick: 0.42,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 1, kind: 'output', label: 'Coal Out' }],
    description: '1x1 extractor (1 output, 20W power). Mines Raw Coal from coal veins.',
    placementRule: 'Place directly on a Coal Vein.',
    inputSummary: 'Coal Vein',
    outputSummary: 'Raw Coal',
  },
  iron_drill: {
    type: 'iron_drill',
    name: 'Iron Drill',
    category: 'Extraction',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 50,
    unlockXp: 0,
    powerDelta: -20,
    pollutionPerTick: 0.42,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 1, kind: 'output', label: 'Iron Out' }],
    description: '1x1 extractor (1 output, 20W power). Mines Raw Iron from iron veins.',
    placementRule: 'Place directly on an Iron Vein.',
    inputSummary: 'Iron Vein',
    outputSummary: 'Raw Iron',
  },
  water_pump: {
    type: 'water_pump',
    name: 'Water Pump',
    category: 'Extraction',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 65,
    unlockXp: 40,
    powerDelta: -20,
    pollutionPerTick: 0.1,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 1, kind: 'output', label: 'Water Out' }],
    description: '1x1 shore pump (1 output, 20W power) supplying lake water.',
    placementRule: 'Place on Lake Shore tiles.',
    inputSummary: 'Lake Shore',
    outputSummary: 'Water',
  },
  dig_site: {
    type: 'dig_site',
    name: 'Dig Site',
    category: 'Extraction',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: true,
    cost: 55,
    unlockXp: 160,
    powerDelta: 0,
    pollutionPerTick: 0.25,
    canWire: false,
    maxWires: 0,
    ports: [{ lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Soil Out' }],
    description: '2x2 excavation pit (no power needed). Extracts Rich Soil from grass for Gold Trommels.',
    placementRule: 'Place on open 2x2 grass only.',
    inputSummary: 'Grass Terrain',
    outputSummary: 'Rich Soil',
  },
  trommel: {
    type: 'trommel',
    name: 'Trommel',
    category: 'Processing',
    baseWidth: 3,
    baseHeight: 1,
    rotatable: true,
    cost: 160,
    unlockXp: 160,
    powerDelta: -45,
    pollutionPerTick: 0.55,
    canWire: true,
    maxWires: 1,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Back In' },
      { lx: 0, ly: 0, dir: 2, kind: 'input', label: 'Bottom In' },
      { lx: 2, ly: 0, dir: 1, kind: 'output', label: 'Gold Out', outputs: ['raw_gold'] },
      { lx: 1, ly: 0, dir: 0, kind: 'output', label: 'Dirt Out', outputs: ['dirt'] },
      { lx: 1, ly: 0, dir: 2, kind: 'output', label: 'Waste H2O Out', outputs: ['recycled_water'] },
    ],
    description: '3x1 rotary washer (2 inputs, 3 outputs). Separates Rich Soil + Water into Raw Gold, Dirt, and Recycled Water (stalls if waste fills).',
    placementRule: 'Place on open 3x1 grass.',
    inputSummary: 'Rich Soil + Water',
    outputSummary: 'Raw Gold, Dirt, Recycled H2O',
  },
  ore_smelter: {
    type: 'ore_smelter',
    name: 'Ore Smelter',
    category: 'Processing',
    baseWidth: 2,
    baseHeight: 1,
    rotatable: true,
    cost: 95,
    unlockXp: 40,
    powerDelta: -35,
    pollutionPerTick: 0.9,
    canWire: true,
    maxWires: 1,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Back In' },
      { lx: 0, ly: 0, dir: 0, kind: 'input', label: 'Top In' },
      { lx: 0, ly: 0, dir: 2, kind: 'input', label: 'Bottom In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Liquid Out' },
    ],
    description: '2x1 furnace (3 inputs on left bay, 1 output, 35W power). Melts Raw Iron/Gold + Water + Coal.',
    placementRule: 'Place on open 2x1 grass.',
    inputSummary: 'Raw Ore + Water + Coal',
    outputSummary: 'Liquid Iron / Gold',
  },
  molder: {
    type: 'molder',
    name: 'Industrial Molder',
    category: 'Processing',
    baseWidth: 2,
    baseHeight: 1,
    rotatable: true,
    cost: 120,
    unlockXp: 120,
    powerDelta: -40,
    pollutionPerTick: 0.65,
    canWire: true,
    maxWires: 1,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Liquid In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Molded Out' },
    ],
    description: '2x1 caster (1 input, 1 output, 40W power). Molds Liquid Iron into Bolts/Bars/Plates, or Liquid Gold into Gold Bars.',
    placementRule: 'Place on open 2x1 grass.',
    inputSummary: 'Liquid Iron / Gold',
    outputSummary: 'Iron Bolt/Bar/Plate or Gold Bar',
  },
  scrubber: {
    type: 'scrubber',
    name: 'Air Scrubber',
    category: 'Processing',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: true,
    cost: 140,
    unlockXp: 120,
    powerDelta: -65,
    pollutionPerTick: -0.8,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Water In' }],
    description: '2x2 atmospheric filter (1 Water input, 65W power). Consumes lake water to scrub smog.',
    placementRule: 'Place on open 2x2 grass.',
    inputSummary: 'Water',
    outputSummary: '-0.80 Smog/s',
  },
  truck_depot: {
    type: 'truck_depot',
    name: 'Truck Depot',
    category: 'Logistics',
    baseWidth: 2,
    baseHeight: 1,
    rotatable: true,
    cost: 65,
    unlockXp: 0,
    powerDelta: -10,
    pollutionPerTick: 0.18,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Cargo In' }],
    description: '2x1 shipping bay (10W power). Sells Coal, Bolts, Plates, & Bars in batches of 10 for Coins + XP.',
    placementRule: 'Place on open 2x1 grass.',
    inputSummary: 'Coal / Bolts / Plates / Bars',
    outputSummary: 'Coins + XP (Batch 10)',
  },
};

export const MACHINE_ORDER: MachineType[] = [
  'solar_panel',
  'power_pole',
  'pipe',
  'pipe_junction',
  'pipe_intersection',
  'discharge_pipe',
  'coal_drill',
  'iron_drill',
  'truck_depot',
  'water_pump',
  'boiler',
  'steam_turbine',
  'ore_smelter',
  'molder',
  'scrubber',
  'dig_site',
  'trommel',
  'wind_turbine',
];

export const UNLOCK_MILESTONES: UnlockMilestone[] = [
  {
    xp: 0,
    title: 'Starter Operations',
    summary: 'Extract Coal & Iron with 1x1 Drills, route directional Pipes & Junctions, dump waste via Discharge Pipes, wire Poles, and ship via Depot.',
    unlocks: ['Solar Panel', 'Power Pole', 'Pipe', 'Junction Pipe', 'Intersection Pipe', 'Discharge Pipe', 'Coal Drill (30c)', 'Iron Drill (50c)', 'Truck Depot'],
  },
  {
    xp: 40,
    title: 'Hydro, Smelting & Steam Power',
    summary: 'Pump lake water, liquefy raw iron in Ore Smelters, and boil Coal + Water into 110W Steam Turbines.',
    unlocks: ['Water Pump (1x1)', 'Boiler (2x1)', 'Steam Turbine (2x2)', 'Ore Smelter (2x1)'],
  },
  {
    xp: 120,
    title: 'Industrial Molding & Air Scrubbing',
    summary: 'Cast Iron Bolts, Bars, or Plates in the Industrial Molder and deploy 2x2 Air Scrubbers to cleanse smog.',
    unlocks: ['Industrial Molder (2x1)', 'Air Scrubber (2x2)'],
  },
  {
    xp: 160,
    title: 'Alluvial Gold Washing',
    summary: 'Excavate Rich Soil with Dig Sites and wash it in 3x1 Trommels to recover Raw Gold (dump Dirt & Recycled Water!).',
    unlocks: ['Dig Site (2x2)', 'Trommel (3x1)'],
  },
  {
    xp: 240,
    title: 'Clean Wind Grid',
    summary: 'Deploy 2x2 Wind Turbines for 65W of zero-emission industrial power.',
    unlocks: ['Wind Turbine (2x2)'],
  },
];

export function getRotatedSize(
  type: MachineType,
  rotation: Direction
): { width: number; height: number } {
  const spec = MACHINE_CATALOG[type];
  if (rotation % 2 === 1) {
    return { width: spec.baseHeight, height: spec.baseWidth };
  }
  return { width: spec.baseWidth, height: spec.baseHeight };
}

const EMPTY_WORLD_PORTS: WorldPort[] = [];

interface RotatedPortTemplate {
  rx: number;
  ry: number;
  wdir: Direction;
  dx: number;
  dy: number;
  kind: 'input' | 'output';
  label: string;
  outputs?: WorldPort['outputs'];
}

const PORT_TEMPLATE_CACHE = new Map<string, RotatedPortTemplate[]>();

function getRotatedPortTemplates(
  type: MachineType,
  rotation: Direction
): RotatedPortTemplate[] {
  const key = `${type}:${rotation}`;
  let list = PORT_TEMPLATE_CACHE.get(key);
  if (list) return list;

  const spec = MACHINE_CATALOG[type];
  const bw = spec.baseWidth;
  const bh = spec.baseHeight;
  list = spec.ports.map((p) => {
    let rx = p.lx;
    let ry = p.ly;
    if (rotation === 1) {
      rx = bh - 1 - p.ly;
      ry = p.lx;
    } else if (rotation === 2) {
      rx = bw - 1 - p.lx;
      ry = bh - 1 - p.ly;
    } else if (rotation === 3) {
      rx = p.ly;
      ry = bw - 1 - p.lx;
    }
    const wdir = ((p.dir + rotation) % 4) as Direction;
    const vec = DIR_VEC[wdir];
    return {
      rx,
      ry,
      wdir,
      dx: vec.dx,
      dy: vec.dy,
      kind: p.kind,
      label: p.label,
      outputs: p.outputs,
    };
  });
  PORT_TEMPLATE_CACHE.set(key, list);
  return list;
}

export function getWorldPortsForPlacement(
  type: MachineType,
  x: number,
  y: number,
  rotation: Direction
): WorldPort[] {
  if (MACHINE_CATALOG[type].ports.length === 0) return EMPTY_WORLD_PORTS;
  const templates = getRotatedPortTemplates(type, rotation);
  const out: WorldPort[] = new Array(templates.length);
  for (let i = 0; i < templates.length; i++) {
    const t = templates[i];
    const wx = x + t.rx;
    const wy = y + t.ry;
    out[i] = {
      x: wx,
      y: wy,
      dir: t.wdir,
      nx: wx + t.dx,
      ny: wy + t.dy,
      kind: t.kind,
      label: t.label,
      outputs: t.outputs,
    };
  }
  return out;
}

export function getMachineWorldPorts(m: MachineEntity): WorldPort[] {
  return getWorldPortsForPlacement(m.type, m.x, m.y, m.rotation);
}

export function createEmptyBuffers(): MachineBuffers {
  return {
    water: 0,
    recycled_water: 0,
    high_pressure_steam: 0,
    rich_soil: 0,
    dirt: 0,
    raw_coal: 0,
    raw_iron: 0,
    raw_gold: 0,
    liquid_iron: 0,
    liquid_gold: 0,
    iron_bolt: 0,
    iron_plate: 0,
    iron_bar: 0,
    gold_bar: 0,
  };
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createInitialGrid(): GridCell[][] {
  const grid: GridCell[][] = [];

  for (let y = 0; y < GRID_ROWS; y++) {
    const row: GridCell[] = [];
    for (let x = 0; x < GRID_COLS; x++) {
      const isBorder =
        x <= 1 || x >= GRID_COLS - 2 || y <= 1 || y >= GRID_ROWS - 2;
      const isCornerTree =
        (x === 2 && (y === 2 || y === GRID_ROWS - 3)) ||
        (x === GRID_COLS - 3 && (y === 2 || y === GRID_ROWS - 3));
      const terrain: TerrainType = isBorder || isCornerTree ? 'forest' : 'grass';
      row.push({
        x,
        y,
        terrain,
        variant: Math.floor(hash2D(x, y) * 4),
      });
    }
    grid.push(row);
  }

  // Organic freshwater lake in southwest quadrant of 32x32 valley
  const lakeTiles: Array<[number, number]> = [
    [4, 20], [5, 20], [6, 20], [7, 20],
    [3, 21], [4, 21], [5, 21], [6, 21], [7, 21], [8, 21],
    [3, 22], [4, 22], [5, 22], [6, 22], [7, 22], [8, 22], [9, 22],
    [4, 23], [5, 23], [6, 23], [7, 23], [8, 23], [9, 23],
    [4, 24], [5, 24], [6, 24], [7, 24], [8, 24],
    [5, 25], [6, 25], [7, 25],
  ];
  for (const [lx, ly] of lakeTiles) {
    grid[ly][lx].terrain = 'lake';
  }

  // Mark shore tiles orthogonally adjacent to lake
  for (let y = 2; y < GRID_ROWS - 2; y++) {
    for (let x = 2; x < GRID_COLS - 2; x++) {
      if (grid[y][x].terrain !== 'grass') continue;
      const touchesLake = (
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const
      ).some(([dx, dy]) => grid[y + dy]?.[x + dx]?.terrain === 'lake');
      if (touchesLake) {
        grid[y][x].terrain = 'shore';
      }
    }
  }

  // Coal veins (northwest & south-east)
  const coalTiles: Array<[number, number]> = [
    [5, 5], [6, 5], [5, 6], [6, 6],
    [16, 25], [17, 25], [16, 26], [17, 26],
  ];
  for (const [ox, oy] of coalTiles) {
    grid[oy][ox].terrain = 'ore_coal';
  }

  // Iron veins (north-center, east-center & northeast ridge)
  const ironTiles: Array<[number, number]> = [
    [14, 5], [15, 5], [15, 6], [16, 6],
    [22, 16], [23, 16], [22, 17], [23, 17],
    [25, 6], [26, 6],
  ];
  for (const [ox, oy] of ironTiles) {
    grid[oy][ox].terrain = 'ore_iron';
  }

  // Note: Natural gold ore deposits removed — Raw Gold is now extracted from Rich Soil via Dig Site + Trommel.

  return grid;
}
