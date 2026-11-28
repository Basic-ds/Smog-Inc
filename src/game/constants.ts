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

export const GRID_COLS = 32;
export const GRID_ROWS = 32;
export const BASE_TILE_PX = 16;
export const RENDER_TILE_PX = 36;
export const MAX_WIRE_RANGE = 6.5; // tiles between machine centers
export const MAX_MACHINE_INVENTORY = 20;
export const PIPE_MAX_ITEMS = 5;
export const TRUCK_SELL_BATCH = 10;
export const TRUCK_MAX_CARGO = 20;
export const GOLD_UNLOCK_XP = 400;
export const STORAGE_KEY = 'verdant_foundry_save_v2';

export function isPipeMachine(type: MachineType): boolean {
  return type === 'pipe' || type === 'pipe_intersection';
}

export const INITIAL_COINS = 260;
export const INITIAL_XP = 0;

export function createEmptyInventory(): MachineInventory {
  return {
    solar_panel: 0,
    wind_turbine: 0,
    power_pole: 0,
    drill: 0,
    water_pump: 0,
    ore_smelter: 0,
    press_bar: 0,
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

export const RESOURCE_META: Record<
  ResourceType,
  { label: string; short: string; color: string; coinValue: number; xpValue: number }
> = {
  water: { label: 'Water', short: 'H2O', color: '#38bdf8', coinValue: 0, xpValue: 0 },
  raw_coal: { label: 'Raw Coal', short: 'COAL', color: '#334155', coinValue: 10, xpValue: 4 },
  raw_iron: { label: 'Raw Iron', short: 'FE', color: '#c2410c', coinValue: 0, xpValue: 0 },
  raw_gold: { label: 'Raw Gold', short: 'AU', color: '#eab308', coinValue: 0, xpValue: 0 },
  liquid_iron: { label: 'Liquid Iron', short: 'L-FE', color: '#f97316', coinValue: 0, xpValue: 0 },
  liquid_gold: { label: 'Liquid Gold', short: 'L-AU', color: '#facc15', coinValue: 0, xpValue: 0 },
  iron_bar: { label: 'Iron Bar', short: 'FE-BAR', color: '#e2e8f0', coinValue: 38, xpValue: 14 },
  gold_bar: { label: 'Gold Bar', short: 'AU-BAR', color: '#fde047', coinValue: 95, xpValue: 32 },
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
    description: '2x2 clean solar array generating 30W with zero emissions.',
    placementRule: 'Place on open 2x2 grass.',
  },
  wind_turbine: {
    type: 'wind_turbine',
    name: 'Wind Turbine',
    category: 'Power',
    baseWidth: 2,
    baseHeight: 2,
    rotatable: false,
    cost: 115,
    unlockXp: 240,
    powerDelta: 65,
    pollutionPerTick: 0,
    canWire: true,
    maxWires: 3,
    ports: [],
    description: '2x2 high-output clean wind generator supplying 65W.',
    placementRule: 'Place on open 2x2 grass.',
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
    description: '1x1 relay tower (up to 6 cable links) to distribute power to machines.',
    placementRule: 'Place on grass or shore.',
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
    description: '1x1 conduit holding up to 5 items of 1 item type for straight, corner, or tee lines.',
    placementRule: 'Place on grass or shore.',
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
    description: '1x1 4-way cross junction (same cost as Pipe) that splits and routes items across all 4 arms.',
    placementRule: 'Place on grass or shore.',
  },
  drill: {
    type: 'drill',
    name: 'Ore Drill',
    category: 'Extraction',
    baseWidth: 1,
    baseHeight: 1,
    rotatable: true,
    cost: 50,
    unlockXp: 0,
    powerDelta: -15,
    pollutionPerTick: 0.42,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 1, kind: 'output', label: 'Ore Out' }],
    description: '1x1 extractor (1 output, 1 power input). Mines Coal, Iron, or Gold.',
    placementRule: 'Place directly on an Ore Vein.',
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
    powerDelta: -15,
    pollutionPerTick: 0.1,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 1, kind: 'output', label: 'Water Out' }],
    description: '1x1 shore pump (1 output, 1 power input) supplying lake water.',
    placementRule: 'Place on Lake Shore tiles.',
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
    powerDelta: -25,
    pollutionPerTick: 0.9,
    canWire: true,
    maxWires: 1,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Back In' },
      { lx: 0, ly: 0, dir: 0, kind: 'input', label: 'Top In' },
      { lx: 0, ly: 0, dir: 2, kind: 'input', label: 'Bottom In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Liquid Out' },
    ],
    description: '2x1 furnace (3 inputs on left bay: Top/Back/Bottom, 1 output on right, 1 power input). Melts Raw Ore + Water.',
    placementRule: 'Place on open 2x1 grass.',
  },
  press_bar: {
    type: 'press_bar',
    name: 'Press Bar',
    category: 'Processing',
    baseWidth: 2,
    baseHeight: 1,
    rotatable: true,
    cost: 120,
    unlockXp: 120,
    powerDelta: -30,
    pollutionPerTick: 0.65,
    canWire: true,
    maxWires: 1,
    ports: [
      { lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Liquid In' },
      { lx: 1, ly: 0, dir: 1, kind: 'output', label: 'Bar Out' },
    ],
    description: '2x1 hydraulic press (1 input, 1 output, 1 power input). Casts Metal Bars.',
    placementRule: 'Place on open 2x1 grass.',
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
    powerDelta: -55,
    pollutionPerTick: -1.6,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Water In' }],
    description: '2x2 atmospheric filter (1 Water input, 55W power). Consumes lake water to scrub smog.',
    placementRule: 'Place on open 2x2 grass.',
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
    powerDelta: -5,
    pollutionPerTick: 0.18,
    canWire: true,
    maxWires: 1,
    ports: [{ lx: 0, ly: 0, dir: 3, kind: 'input', label: 'Cargo In' }],
    description: '2x1 shipping bay (1 input, 1 power input). Sells Coal & Bars in batches of 10 for Coins + XP.',
    placementRule: 'Place on open 2x1 grass.',
  },
};

export const MACHINE_ORDER: MachineType[] = [
  'solar_panel',
  'power_pole',
  'pipe',
  'pipe_intersection',
  'drill',
  'truck_depot',
  'water_pump',
  'ore_smelter',
  'press_bar',
  'scrubber',
  'wind_turbine',
];

export const UNLOCK_MILESTONES: UnlockMilestone[] = [
  {
    xp: 0,
    title: 'Starter Operations',
    summary: 'Extract Coal with 1x1 Drills, route via Pipes & Intersection Pipes, wire Power Poles, and ship via 2x1 Depot.',
    unlocks: ['Solar Panel (2x2)', 'Power Pole (1x1)', 'Pipe (1x1)', 'Intersection Pipe (1x1)', 'Ore Drill (1x1)', 'Truck Depot (2x1)'],
  },
  {
    xp: 40,
    title: 'Hydro & Smelting',
    summary: 'Pump lake water and liquefy raw iron in 2x1 Ore Smelters (3 inputs, 1 output).',
    unlocks: ['Water Pump (1x1)', 'Ore Smelter (2x1)'],
  },
  {
    xp: 120,
    title: 'Ingot Casting & Air Scrubbing',
    summary: 'Press molten metal into Iron Bars and deploy 2x2 Air Scrubbers to cleanse factory smog.',
    unlocks: ['Press Bar (2x1)', 'Air Scrubber (2x2)'],
  },
  {
    xp: 240,
    title: 'Clean Wind Grid',
    summary: 'Deploy 2x2 Wind Turbines for 65W of zero-emission industrial power.',
    unlocks: ['Wind Turbine (2x2)'],
  },
  {
    xp: 400,
    title: 'Deep Gold Refining',
    summary: 'Authorize Ore Drills on rich Gold veins for premium bullion exports.',
    unlocks: ['Gold Ore Extraction'],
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

export function getWorldPortsForPlacement(
  type: MachineType,
  x: number,
  y: number,
  rotation: Direction
): WorldPort[] {
  const spec = MACHINE_CATALOG[type];
  const bw = spec.baseWidth;
  const bh = spec.baseHeight;

  return spec.ports.map((p) => {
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
    const wx = x + rx;
    const wy = y + ry;
    const wdir = ((p.dir + rotation) % 4) as Direction;
    const vec = DIR_VEC[wdir];
    return {
      x: wx,
      y: wy,
      dir: wdir,
      nx: wx + vec.dx,
      ny: wy + vec.dy,
      kind: p.kind,
      label: p.label,
    };
  });
}

export function getMachineWorldPorts(m: MachineEntity): WorldPort[] {
  return getWorldPortsForPlacement(m.type, m.x, m.y, m.rotation);
}

export function createEmptyBuffers(): MachineBuffers {
  return {
    water: 0,
    raw_coal: 0,
    raw_iron: 0,
    raw_gold: 0,
    liquid_iron: 0,
    liquid_gold: 0,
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

  // Iron veins (north-center & east-center)
  const ironTiles: Array<[number, number]> = [
    [14, 5], [15, 5], [15, 6], [16, 6],
    [22, 16], [23, 16], [22, 17], [23, 17],
  ];
  for (const [ox, oy] of ironTiles) {
    grid[oy][ox].terrain = 'ore_iron';
  }

  // Gold veins (northeast & southeast ridge)
  const goldTiles: Array<[number, number]> = [
    [25, 5], [26, 5], [25, 6], [26, 6],
    [25, 24], [26, 24], [26, 25],
  ];
  for (const [ox, oy] of goldTiles) {
    grid[oy][ox].terrain = 'ore_gold';
  }

  return grid;
}
