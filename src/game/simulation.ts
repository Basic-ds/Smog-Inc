import {
  createEmptyBuffers,
  createEmptyInventory,
  createInitialGrid,
  DIR_VEC,
  getJunctionOpenDirs,
  getMachineWorldPorts,
  getPipeOutDir,
  getRotatedSize,
  GRID_COLS,
  GRID_ROWS,
  INITIAL_COINS,
  INITIAL_XP,
  isJunctionArm,
  isPipeMachine,
  MACHINE_CATALOG,
  MAX_WIRE_RANGE,
  oppositeDir,
  PIPE_MAX_ITEMS,
  RESOURCE_META,
  TRUCK_MAX_CARGO,
  TRUCK_SELL_BATCH,
} from './constants';
import { soundFX } from './audio';
import {
  Direction,
  GameState,
  InventoryMachineType,
  MachineBuffers,
  MachineEntity,
  MachineInventory,
  MachineType,
  PowerNetworkSummary,
  PowerWire,
  ResourceType,
  WorldPort,
} from './types';

let uidSeq = 1;
export function nextId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq}`;
}

export function getTotalInventoryCount(inv: MachineInventory): number {
  return (
    inv.solar_panel +
    inv.wind_turbine +
    inv.steam_turbine +
    inv.boiler +
    inv.power_pole +
    inv.discharge_pipe +
    inv.coal_drill +
    inv.iron_drill +
    inv.water_pump +
    inv.dig_site +
    inv.trommel +
    inv.ore_smelter +
    inv.molder +
    inv.scrubber +
    inv.truck_depot
  );
}

export function createInitialGameState(): GameState {
  return {
    mode: 'TITLE_MENU',
    simSpeed: 1,
    coins: INITIAL_COINS,
    xp: INITIAL_XP,
    inventory: createEmptyInventory(),
    pollution: 0,
    ecoTier: 'Clean',
    efficiency: 1.0,
    totalSupplyW: 0,
    totalDemandW: 0,
    tickCount: 0,
    grid: createInitialGrid(),
    machines: {},
    wires: [],
    popups: [],
    smog: [],
    trucks: [],
    networks: {},
  };
}

export function getMachineAt(
  machines: Record<string, MachineEntity>,
  x: number,
  y: number
): MachineEntity | undefined {
  for (const m of Object.values(machines)) {
    if (x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) {
      return m;
    }
  }
  return undefined;
}

export function getMachineCenter(m: MachineEntity): { cx: number; cy: number } {
  return {
    cx: m.x + m.width / 2,
    cy: m.y + m.height / 2,
  };
}

export function canPlaceMachine(
  state: GameState,
  x: number,
  y: number,
  type: MachineType,
  rotation: Direction
): { valid: boolean; reason?: string } {
  const { width, height } = getRotatedSize(type, rotation);
  if (x < 0 || y < 0 || x + width > GRID_COLS || y + height > GRID_ROWS) {
    return { valid: false, reason: 'Out of bounds' };
  }

  const spec = MACHINE_CATALOG[type];
  if (state.xp < spec.unlockXp) {
    return { valid: false, reason: `Requires ${spec.unlockXp} XP` };
  }
  const hasStock =
    !isPipeMachine(type) && state.inventory[type as InventoryMachineType] > 0;
  if (!hasStock && state.coins < spec.cost) {
    return { valid: false, reason: `Need ${spec.cost} Coins` };
  }

  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (getMachineAt(state.machines, tx, ty)) {
        return { valid: false, reason: 'Space occupied' };
      }
      const cell = state.grid[ty][tx];
      if (cell.terrain === 'forest') {
        return { valid: false, reason: 'Protected forest border' };
      }
      if (cell.terrain === 'lake') {
        return { valid: false, reason: 'Cannot build in lake' };
      }

      if (type === 'coal_drill') {
        if (cell.terrain !== 'ore_coal') {
          return { valid: false, reason: 'Must place on Coal Vein' };
        }
      } else if (type === 'iron_drill') {
        if (cell.terrain !== 'ore_iron') {
          return { valid: false, reason: 'Must place on Iron Vein' };
        }
      } else if (type === 'water_pump') {
        if (cell.terrain !== 'shore') {
          return { valid: false, reason: 'Must place on Lake Shore' };
        }
      } else if (type === 'dig_site') {
        if (cell.terrain !== 'grass') {
          return { valid: false, reason: 'Dig Site must be on Grass only' };
        }
      } else if (
        !isPipeMachine(type) &&
        type !== 'power_pole' &&
        type !== 'discharge_pipe' &&
        (cell.terrain === 'ore_coal' ||
          cell.terrain === 'ore_iron' ||
          cell.terrain === 'ore_gold')
      ) {
        return { valid: false, reason: 'Reserve Ore Veins for Drills' };
      }
    }
  }

  return { valid: true };
}

export function countWiresForNode(wires: PowerWire[], nodeId: string): number {
  let count = 0;
  for (const w of wires) {
    if (w.fromId === nodeId || w.toId === nodeId) count++;
  }
  return count;
}

export function hasWireBetween(wires: PowerWire[], aId: string, bId: string): boolean {
  return wires.some(
    (w) =>
      (w.fromId === aId && w.toId === bId) ||
      (w.fromId === bId && w.toId === aId)
  );
}

export function canConnectWire(
  state: GameState,
  fromId: string,
  toId: string
): { valid: boolean; reason?: string } {
  if (fromId === toId) {
    return { valid: false, reason: 'Same unit' };
  }
  const a = state.machines[fromId];
  const b = state.machines[toId];
  if (!a || !b) {
    return { valid: false, reason: 'Invalid endpoint' };
  }
  const specA = MACHINE_CATALOG[a.type];
  const specB = MACHINE_CATALOG[b.type];
  if (!specA.canWire || !specB.canWire) {
    return { valid: false, reason: 'This unit takes no power wire' };
  }

  const ca = getMachineCenter(a);
  const cb = getMachineCenter(b);
  const dist = Math.hypot(ca.cx - cb.cx, ca.cy - cb.cy);
  if (dist > MAX_WIRE_RANGE) {
    return { valid: false, reason: `Out of range (${dist.toFixed(1)}/${MAX_WIRE_RANGE})` };
  }

  const exists = state.wires.some(
    (w) =>
      (w.fromId === fromId && w.toId === toId) ||
      (w.fromId === toId && w.toId === fromId)
  );
  if (exists) {
    return { valid: false, reason: 'Already wired' };
  }

  if (countWiresForNode(state.wires, fromId) >= specA.maxWires) {
    return {
      valid: false,
      reason: `${specA.name} power port full (${specA.maxWires}/${specA.maxWires})`,
    };
  }
  if (countWiresForNode(state.wires, toId) >= specB.maxWires) {
    return {
      valid: false,
      reason: `${specB.name} power port full (${specB.maxWires}/${specB.maxWires})`,
    };
  }

  return { valid: true };
}

function getGeneratorLiveOutputW(node: MachineEntity): number {
  const delta = MACHINE_CATALOG[node.type].powerDelta;
  if (delta <= 0) return 0;
  if (node.type === 'steam_turbine') {
    const canGenerate =
      node.buffers.recycled_water < 8 &&
      (node.steamTimer > 0 || node.buffers.high_pressure_steam >= 1);
    return canGenerate ? delta : 0;
  }
  return delta;
}

export function solvePowerGrid(
  machines: Record<string, MachineEntity>,
  wires: PowerWire[]
): {
  networks: Record<number, PowerNetworkSummary>;
  totalSupplyW: number;
  totalDemandW: number;
} {
  const adj = new Map<string, string[]>();
  for (const id of Object.keys(machines)) {
    adj.set(id, []);
  }
  for (const w of wires) {
    if (!machines[w.fromId] || !machines[w.toId]) continue;
    adj.get(w.fromId)!.push(w.toId);
    adj.get(w.toId)!.push(w.fromId);
  }

  const visited = new Set<string>();
  const networks: Record<number, PowerNetworkSummary> = {};
  let nextNetId = 1;
  let totalSupplyW = 0;
  let totalDemandW = 0;

  for (const id of Object.keys(machines)) {
    const m = machines[id];
    if (!MACHINE_CATALOG[m.type].canWire) {
      m.networkId = null;
      m.powerRatio = 1;
      m.powerReceivedW = 0;
      m.isPowered = true;
      continue;
    }
    if (visited.has(id)) continue;

    const queue = [id];
    let qHead = 0;
    visited.add(id);
    const component: MachineEntity[] = [];

    while (qHead < queue.length) {
      const curr = queue[qHead++];
      component.push(machines[curr]);
      const nbs = adj.get(curr);
      if (nbs) {
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }
    }

    let supplyW = 0;
    let demandW = 0;
    let consumerCount = 0;
    for (const node of component) {
      const delta = MACHINE_CATALOG[node.type].powerDelta;
      if (delta > 0) supplyW += getGeneratorLiveOutputW(node);
      if (delta < 0) {
        demandW += Math.abs(delta);
        consumerCount += 1;
      }
    }

    // Share power based on each machine's needed wattage; any extra power is shared equally
    const hasSupply = supplyW > 0;
    const extraW = consumerCount > 0 && supplyW > demandW ? supplyW - demandW : 0;
    const extraPerMachineW = consumerCount > 0 ? extraW / consumerCount : 0;
    const avgRatio =
      !hasSupply ? 0 : demandW === 0 ? 1 : Math.min(1, supplyW / demandW);
    const perMachineW = consumerCount > 0 ? supplyW / consumerCount : supplyW;

    const netId = nextNetId++;
    networks[netId] = {
      id: netId,
      supplyW,
      demandW,
      consumerCount,
      perMachineW,
      extraPerMachineW,
      ratio: avgRatio,
      nodeCount: component.length,
    };

    totalSupplyW += supplyW;
    totalDemandW += demandW;

    for (const node of component) {
      const delta = MACHINE_CATALOG[node.type].powerDelta;
      node.networkId = netId;
      if (delta < 0) {
        const reqW = Math.abs(delta);
        if (!hasSupply) {
          node.powerReceivedW = 0;
          node.powerRatio = 0;
          node.isPowered = false;
        } else if (supplyW >= demandW) {
          node.powerReceivedW = reqW + extraPerMachineW;
          node.powerRatio = 1;
          node.isPowered = true;
        } else {
          node.powerReceivedW = reqW * avgRatio;
          node.powerRatio = avgRatio;
          node.isPowered = true;
        }
      } else {
        node.powerReceivedW = delta > 0 ? getGeneratorLiveOutputW(node) : perMachineW;
        node.powerRatio = 1;
        node.isPowered = delta > 0 ? getGeneratorLiveOutputW(node) > 0 : supplyW > 0;
      }
    }
  }

  return { networks, totalSupplyW, totalDemandW };
}

function getInputCap(machine: MachineEntity, res: ResourceType): number {
  switch (machine.type) {
    case 'ore_smelter':
      if (res === 'raw_iron' || res === 'raw_gold') return 6;
      if (res === 'water') return 8;
      if (res === 'raw_coal') return 4;
      return 0;
    case 'molder':
      if (res === 'liquid_iron' || res === 'liquid_gold') return 8;
      return 0;
    case 'trommel':
      if (res === 'rich_soil' || res === 'water') return 8;
      return 0;
    case 'boiler':
      if (res === 'water' || res === 'raw_coal') return 8;
      return 0;
    case 'steam_turbine':
      if (res === 'high_pressure_steam') return 8;
      return 0;
    case 'scrubber':
      if (res === 'water') return 10;
      return 0;
    case 'discharge_pipe':
      if (res === 'water' || res === 'recycled_water' || res === 'dirt') return 10;
      return 0;
    case 'truck_depot':
      if (
        res === 'raw_coal' ||
        res === 'iron_bolt' ||
        res === 'iron_plate' ||
        res === 'iron_bar' ||
        res === 'gold_bar'
      ) {
        return TRUCK_MAX_CARGO;
      }
      return 0;
    default:
      return 0;
  }
}

function canMachineAcceptInput(machine: MachineEntity, res: ResourceType): boolean {
  const cap = getInputCap(machine, res);
  if (cap <= 0 || machine.buffers[res] >= cap) return false;
  if (machine.type === 'truck_depot') {
    const totalCargo =
      machine.buffers.raw_coal +
      machine.buffers.iron_bolt +
      machine.buffers.iron_plate +
      machine.buffers.iron_bar +
      machine.buffers.gold_bar;
    return totalCargo < TRUCK_MAX_CARGO;
  }
  return true;
}

function getOutputResources(machine: MachineEntity): ResourceType[] {
  switch (machine.type) {
    case 'coal_drill':
      return ['raw_coal'];
    case 'iron_drill':
      return ['raw_iron'];
    case 'water_pump':
      return ['water'];
    case 'dig_site':
      return ['rich_soil'];
    case 'trommel':
      return ['raw_gold', 'dirt', 'recycled_water'];
    case 'boiler':
      return ['high_pressure_steam'];
    case 'steam_turbine':
      return ['recycled_water'];
    case 'ore_smelter':
      return ['liquid_iron', 'liquid_gold'];
    case 'molder':
      return ['iron_bolt', 'iron_plate', 'iron_bar', 'gold_bar'];
    default:
      return [];
  }
}

const SIM_GRID_SIZE = GRID_COLS * GRID_ROWS;
const simGridLookup: (MachineEntity | undefined)[] = new Array(SIM_GRID_SIZE);

function inputPortKey(x: number, y: number, enterDir: Direction): number {
  return (y * GRID_COLS + x) * 4 + enterDir;
}

function buildInputPortLookup(machines: MachineEntity[]) {
  // Key: inputPortKey(port.nx, port.ny, oppositeDir(port.dir)) -> MachineEntity[]
  const map = new Map<number, MachineEntity[]>();
  const addEntry = (nx: number, ny: number, enterDir: Direction, m: MachineEntity) => {
    if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) return;
    const k = inputPortKey(nx, ny, enterDir);
    let list = map.get(k);
    if (!list) {
      list = [];
      map.set(k, list);
    }
    if (!list.includes(m)) {
      list.push(m);
    }
  };

  for (let i = 0; i < machines.length; i++) {
    const m = machines[i];
    const ports: WorldPort[] = getMachineWorldPorts(m);
    for (let j = 0; j < ports.length; j++) {
      const p = ports[j];
      if (p.kind !== 'input') continue;
      addEntry(p.nx, p.ny, oppositeDir(p.dir), m);
    }

    // Truck Depot accepts valid inputs from any adjacent perimeter edge (Discharge Pipe uses its 1 port)
    if (m.type === 'truck_depot') {
      for (let dy = 0; dy < m.height; dy++) {
        for (let dx = 0; dx < m.width; dx++) {
          const tx = m.x + dx;
          const ty = m.y + dy;
          for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
            const vec = DIR_VEC[d];
            const nx = tx + vec.dx;
            const ny = ty + vec.dy;
            const insideFootprint =
              nx >= m.x && nx < m.x + m.width && ny >= m.y && ny < m.y + m.height;
            if (!insideFootprint) {
              addEntry(nx, ny, oppositeDir(d), m);
            }
          }
        }
      }
    }
  }
  return map;
}

function isVerticalDir(d: Direction): boolean {
  return d === 0 || d === 2;
}

export interface NormalPipeConnection {
  arms: Direction[];
  inDir: Direction | null;
  outDir: Direction | null;
  isMachineInput: boolean;
  isMachineOutput: boolean;
  isCorner: boolean;
}

export function resolveNormalPipeConnection(
  pipe: MachineEntity,
  getNeighborAt: (x: number, y: number) => MachineEntity | undefined
): NormalPipeConnection {
  type Role = 'machine_out' | 'machine_in' | 'pipe_feed' | 'pipe_recv' | 'pipe_any';
  const candByDir: (Role | undefined)[] = [undefined, undefined, undefined, undefined];
  const candidates: Array<{ dir: Direction; role: Role }> = [];

  for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
    const vec = DIR_VEC[d];
    const nb = getNeighborAt(pipe.x + vec.dx, pipe.y + vec.dy);
    if (!nb) continue;

    let role: Role | undefined;
    if (!isPipeMachine(nb.type)) {
      if (nb.type === 'truck_depot') {
        role = 'machine_in';
      } else {
        const ports = getMachineWorldPorts(nb);
        for (let i = 0; i < ports.length; i++) {
          const pt = ports[i];
          if (pt.nx === pipe.x && pt.ny === pipe.y) {
            role = pt.kind === 'output' ? 'machine_out' : 'machine_in';
            break;
          }
        }
      }
    } else if (nb.type === 'pipe') {
      const diffItems =
        pipe.pipeItem !== null &&
        pipe.pipeCount > 0 &&
        nb.pipeItem !== null &&
        nb.pipeCount > 0 &&
        pipe.pipeItem !== nb.pipeItem;
      if (!diffItems) {
        if (nb.pipeRedirectDir === oppositeDir(d) || nb.pipeLastOutDir === oppositeDir(d)) {
          role = 'pipe_feed';
        } else if (nb.pipeFromDir === oppositeDir(d) || nb.pipeRedirectDir !== null) {
          role = 'pipe_recv';
        } else {
          role = 'pipe_any';
        }
      }
    } else if (nb.type === 'pipe_junction') {
      if (isJunctionArm(nb.rotation, oppositeDir(d))) {
        const diffItems =
          pipe.pipeItem !== null &&
          pipe.pipeCount > 0 &&
          nb.pipeItem !== null &&
          nb.pipeCount > 0 &&
          pipe.pipeItem !== nb.pipeItem;
        if (!diffItems) {
          role = nb.pipeLastOutDir === oppositeDir(d) ? 'pipe_feed' : 'pipe_any';
        }
      }
    } else {
      role = 'pipe_any';
    }

    if (role !== undefined) {
      candByDir[d] = role;
      candidates.push({ dir: d, role });
    }
  }

  // Choose at most 1 output direction and at most 1 input direction (= 1 connection path)
  let outDir: Direction | null = null;
  let inDir: Direction | null = null;

  const canBeOut = (r: Role | undefined) => r !== undefined && r !== 'machine_out';
  const canBeIn = (r: Role | undefined) => r !== undefined && r !== 'machine_in';

  // 1. Forced redirect locks outDir
  if (pipe.pipeRedirectDir !== null) {
    outDir = pipe.pipeRedirectDir;
  } else {
    if (
      pipe.pipeLastOutDir !== null &&
      pipe.pipeLastOutDir !== pipe.pipeFromDir &&
      canBeOut(candByDir[pipe.pipeLastOutDir])
    ) {
      outDir = pipe.pipeLastOutDir;
    } else {
      const mIn = candidates.find((c) => c.role === 'machine_in' && c.dir !== pipe.pipeFromDir);
      if (mIn) {
        outDir = mIn.dir;
      } else if (pipe.pipeFromDir !== null && canBeOut(candByDir[oppositeDir(pipe.pipeFromDir)])) {
        outDir = oppositeDir(pipe.pipeFromDir);
      }
    }
  }

  // 2. Pick at most 1 input direction (!== outDir)
  const straightIn = outDir !== null ? oppositeDir(outDir) : null;
  if (
    pipe.pipeFromDir !== null &&
    pipe.pipeFromDir !== outDir &&
    canBeIn(candByDir[pipe.pipeFromDir])
  ) {
    inDir = pipe.pipeFromDir;
  } else if (straightIn !== null && candByDir[straightIn] === 'machine_out') {
    inDir = straightIn;
  } else {
    const mOut = candidates.find((c) => c.role === 'machine_out' && c.dir !== outDir);
    if (mOut) {
      inDir = mOut.dir;
    } else if (straightIn !== null && candByDir[straightIn] === 'pipe_feed') {
      inDir = straightIn;
    } else {
      const pFeed = candidates.find((c) => c.role === 'pipe_feed' && c.dir !== outDir);
      if (pFeed) {
        inDir = pFeed.dir;
      } else if (straightIn !== null && canBeIn(candByDir[straightIn])) {
        inDir = straightIn;
      } else {
        const straightAny = candidates.find(
          (c) =>
            c.dir !== outDir &&
            c.role === 'pipe_any' &&
            canBeOut(candByDir[oppositeDir(c.dir)])
        );
        if (straightAny) {
          inDir = straightAny.dir;
        } else {
          const anyNonRecv = candidates.find(
            (c) => c.role === 'pipe_any' && c.dir !== outDir
          );
          if (anyNonRecv) {
            inDir = anyNonRecv.dir;
          } else {
            const anyIn = candidates.find((c) => canBeIn(c.role) && c.dir !== outDir);
            if (anyIn) inDir = anyIn.dir;
          }
        }
      }
    }
  }

  // 3. If outDir wasn't picked yet, pick at most 1 outDir (!== inDir)
  if (outDir === null) {
    if (inDir !== null && canBeOut(candByDir[oppositeDir(inDir)])) {
      outDir = oppositeDir(inDir);
    } else {
      const pRecv = candidates.find((c) => c.dir !== inDir && c.role === 'pipe_recv');
      if (pRecv) {
        outDir = pRecv.dir;
      } else {
        const anyOut = candidates.find((c) => c.dir !== inDir && canBeOut(c.role));
        if (anyOut) outDir = anyOut.dir;
      }
    }
  }

  const arms: Direction[] = [];
  if (inDir !== null) arms.push(inDir);
  if (outDir !== null && outDir !== inDir && candByDir[outDir] !== undefined) arms.push(outDir);

  const isMachineOutput = inDir !== null && candByDir[inDir] === 'machine_out';
  const isMachineInput = outDir !== null && candByDir[outDir] === 'machine_in';
  const isCorner =
    inDir !== null &&
    outDir !== null &&
    inDir !== outDir &&
    inDir !== oppositeDir(outDir);

  return {
    arms,
    inDir,
    outDir,
    isMachineInput,
    isMachineOutput,
    isCorner,
  };
}

export function resolvePipeCarriedResource(
  pipe: MachineEntity,
  getNeighborAt: (x: number, y: number) => MachineEntity | undefined,
  visited: Set<string> = new Set()
): ResourceType | null {
  if (pipe.pipeItem && pipe.pipeCount > 0) return pipe.pipeItem;
  if (pipe.pipeLastItem) return pipe.pipeLastItem;

  if (visited.has(pipe.id)) return null;
  visited.add(pipe.id);

  const conn = resolveNormalPipeConnection(pipe, getNeighborAt);
  const checkDirs: Direction[] = [];
  if (conn.inDir !== null) checkDirs.push(conn.inDir);
  for (let i = 0; i < conn.arms.length; i++) {
    const arm = conn.arms[i];
    if (!checkDirs.includes(arm) && arm !== conn.outDir) {
      checkDirs.push(arm);
    }
  }

  for (let i = 0; i < checkDirs.length; i++) {
    const d = checkDirs[i];
    const vec = DIR_VEC[d];
    const nb = getNeighborAt(pipe.x + vec.dx, pipe.y + vec.dy);
    if (!nb) continue;

    if (!isPipeMachine(nb.type)) {
      const ports = getMachineWorldPorts(nb);
      for (let pi = 0; pi < ports.length; pi++) {
        const pt = ports[pi];
        if (pt.kind === 'output' && pt.nx === pipe.x && pt.ny === pipe.y) {
          if (pt.outputs && pt.outputs.length > 0) return pt.outputs[0];
          const outs = getOutputResources(nb);
          if (outs.length === 1) return outs[0];
          if (outs.length > 1) {
            if (nb.type === 'molder') {
              return nb.molderRecipe === 'bolt'
                ? 'iron_bolt'
                : nb.molderRecipe === 'plate'
                ? 'iron_plate'
                : 'iron_bar';
            }
            return outs[0];
          }
        }
      }
    } else if (nb.type === 'pipe' || nb.type === 'pipe_junction') {
      const upstreamRes = resolvePipeCarriedResource(nb, getNeighborAt, visited);
      if (upstreamRes) return upstreamRes;
    } else if (nb.type === 'pipe_intersection') {
      const axis = isVerticalDir(d) ? 'vert' : 'horz';
      const laneItem = axis === 'vert' ? nb.pipeVertItem : nb.pipeHorzItem;
      if (laneItem) return laneItem;
    }
  }

  // Also check all 4 neighbors for any machine output port pointing directly into this pipe
  for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
    if (checkDirs.includes(d)) continue;
    const vec = DIR_VEC[d];
    const nb = getNeighborAt(pipe.x + vec.dx, pipe.y + vec.dy);
    if (!nb || isPipeMachine(nb.type)) continue;
    const ports = getMachineWorldPorts(nb);
    for (let pi = 0; pi < ports.length; pi++) {
      const pt = ports[pi];
      if (pt.kind === 'output' && pt.nx === pipe.x && pt.ny === pipe.y) {
        if (pt.outputs && pt.outputs.length > 0) return pt.outputs[0];
        const outs = getOutputResources(nb);
        if (outs.length === 1) return outs[0];
        if (outs.length > 1) {
          if (nb.type === 'molder') {
            return nb.molderRecipe === 'bolt'
              ? 'iron_bolt'
              : nb.molderRecipe === 'plate'
              ? 'iron_plate'
              : 'iron_bar';
          }
          return outs[0];
        }
      }
    }
  }

  return null;
}

function isArmIncomingSource(
  junction: MachineEntity,
  d: Direction,
  getNeighborAt: (x: number, y: number) => MachineEntity | undefined
): boolean {
  const vec = DIR_VEC[d];
  const nb = getNeighborAt(junction.x + vec.dx, junction.y + vec.dy);
  if (!nb) return false;
  if (nb.type === 'pipe') {
    const conn = resolveNormalPipeConnection(nb, getNeighborAt);
    return conn.outDir === oppositeDir(d);
  }
  if (nb.type === 'pipe_intersection') {
    const isVert = d === 0 || d === 2;
    const laneFrom = isVert ? nb.pipeVertFromDir : nb.pipeHorzFromDir;
    const laneCount = isVert ? nb.pipeVertCount : nb.pipeHorzCount;
    return laneCount > 0 && laneFrom === d;
  }
  if (!isPipeMachine(nb.type)) {
    return getMachineWorldPorts(nb).some(
      (pt) => pt.kind === 'output' && pt.nx === junction.x && pt.ny === junction.y
    );
  }
  return false;
}

export function canPipeAccept(
  pipe: MachineEntity,
  res: ResourceType,
  fromDir?: Direction | null,
  getNeighborAt?: (x: number, y: number) => MachineEntity | undefined
): boolean {
  if (!isPipeMachine(pipe.type)) return false;
  if (pipe.type === 'pipe_intersection') {
    if (fromDir === undefined || fromDir === null) return false;
    if (isVerticalDir(fromDir)) {
      if (pipe.pipeVertCount <= 0 || pipe.pipeVertItem === null) return true;
      return (
        pipe.pipeVertItem === res &&
        pipe.pipeVertCount < PIPE_MAX_ITEMS &&
        (pipe.pipeVertFromDir === null || pipe.pipeVertFromDir === fromDir)
      );
    }
    if (pipe.pipeHorzCount <= 0 || pipe.pipeHorzItem === null) return true;
    return (
      pipe.pipeHorzItem === res &&
      pipe.pipeHorzCount < PIPE_MAX_ITEMS &&
      (pipe.pipeHorzFromDir === null || pipe.pipeHorzFromDir === fromDir)
    );
  }
  if (pipe.type === 'pipe_junction') {
    if (fromDir === undefined || fromDir === null) return false;
    if (!isJunctionArm(pipe.rotation, fromDir)) return false;
    if (pipe.pipeCount <= 0 || pipe.pipeItem === null) return true;
    return pipe.pipeItem === res && pipe.pipeCount < PIPE_MAX_ITEMS;
  }
  // Normal Pipe: functions like pre-v1.8.4 (auto-routed / optional pipeRedirectDir),
  // but strictly 1 connection (max 1 input & 1 output arm)
  if (fromDir !== undefined && fromDir !== null) {
    if (pipe.pipeRedirectDir === fromDir) return false;
    if (pipe.pipeCount > 0 && pipe.pipeFromDir !== null && pipe.pipeFromDir !== fromDir) {
      return false;
    }
    if (getNeighborAt) {
      const conn = resolveNormalPipeConnection(pipe, getNeighborAt);
      if (conn.arms.length >= 2 && !conn.arms.includes(fromDir)) {
        return false;
      }
      if (
        conn.inDir !== null &&
        conn.outDir !== null &&
        conn.inDir !== conn.outDir &&
        fromDir === conn.outDir &&
        (pipe.pipeLastOutDir === conn.outDir || pipe.pipeRedirectDir === conn.outDir)
      ) {
        return false;
      }
    }
  }
  if (pipe.pipeCount <= 0 || pipe.pipeItem === null) return true;
  return pipe.pipeItem === res && pipe.pipeCount < PIPE_MAX_ITEMS;
}

function addItemToPipe(
  pipe: MachineEntity,
  res: ResourceType,
  fromDir: Direction | null
): void {
  pipe.pipeLastItem = res;
  if (pipe.type === 'pipe_intersection' && fromDir !== null) {
    if (isVerticalDir(fromDir)) {
      if (pipe.pipeVertCount <= 0 || pipe.pipeVertItem === null) {
        pipe.pipeVertItem = res;
        pipe.pipeVertCount = 1;
        pipe.pipeVertProgress = 0;
        pipe.pipeVertFromDir = fromDir;
      } else {
        pipe.pipeVertCount += 1;
      }
      pipe.pipeVertStepCooldown = 1;
    } else {
      if (pipe.pipeHorzCount <= 0 || pipe.pipeHorzItem === null) {
        pipe.pipeHorzItem = res;
        pipe.pipeHorzCount = 1;
        pipe.pipeHorzProgress = 0;
        pipe.pipeHorzFromDir = fromDir;
      } else {
        pipe.pipeHorzCount += 1;
      }
      pipe.pipeHorzStepCooldown = 1;
    }
    return;
  }

  if (pipe.pipeCount <= 0 || pipe.pipeItem === null) {
    pipe.pipeItem = res;
    pipe.pipeCount = 1;
    pipe.pipeProgress = 0;
    pipe.pipeFromDir = fromDir;
  } else {
    pipe.pipeCount += 1;
  }
  pipe.pipeStepCooldown = 1;
}

function removeOneFromPipe(pipe: MachineEntity, outDir: Direction): void {
  pipe.pipeLastOutDir = outDir;
  pipe.pipeCount = Math.max(0, pipe.pipeCount - 1);
  if (pipe.pipeCount === 0) {
    pipe.pipeItem = null;
    pipe.pipeProgress = 0;
    pipe.pipeFromDir = null;
  } else {
    pipe.pipeProgress = 0.45;
  }
}

function removeOneFromIntersectionLane(
  pipe: MachineEntity,
  axis: 'vert' | 'horz'
): void {
  if (axis === 'vert') {
    pipe.pipeVertCount = Math.max(0, pipe.pipeVertCount - 1);
    if (pipe.pipeVertCount === 0) {
      pipe.pipeVertItem = null;
      pipe.pipeVertProgress = 0;
      pipe.pipeVertFromDir = null;
    } else {
      pipe.pipeVertProgress = 0.45;
    }
  } else {
    pipe.pipeHorzCount = Math.max(0, pipe.pipeHorzCount - 1);
    if (pipe.pipeHorzCount === 0) {
      pipe.pipeHorzItem = null;
      pipe.pipeHorzProgress = 0;
      pipe.pipeHorzFromDir = null;
    } else {
      pipe.pipeHorzProgress = 0.45;
    }
  }
}

function canReachValidConsumerFromPipe(
  startPipe: MachineEntity,
  res: ResourceType,
  getNb: (x: number, y: number) => MachineEntity | undefined,
  inputLookup: Map<number, MachineEntity[]>,
  forbiddenCoordKey: number,
  startFromDir: Direction
): boolean {
  const startCell = startPipe.y * GRID_COLS + startPipe.x;
  const startAxisKey =
    startPipe.type === 'pipe_intersection'
      ? startCell * 2 + (isVerticalDir(startFromDir) ? 0 : 1)
      : startCell * 2;
  const visited = new Set<number>([startAxisKey, forbiddenCoordKey * 2, forbiddenCoordKey * 2 + 1]);
  const queue: Array<{ pipe: MachineEntity; fromDir: Direction }> = [
    { pipe: startPipe, fromDir: startFromDir },
  ];
  let qHead = 0;

  while (qHead < queue.length) {
    const { pipe: curr, fromDir } = queue[qHead++];
    let outDirs: Direction[];
    if (curr.type === 'pipe_intersection') {
      outDirs = [oppositeDir(fromDir)];
    } else if (curr.type === 'pipe_junction') {
      outDirs = getJunctionOpenDirs(curr.rotation).filter(
        (d) => d !== fromDir && !isArmIncomingSource(curr, d, getNb)
      );
    } else if (curr.pipeRedirectDir !== null) {
      outDirs = [curr.pipeRedirectDir];
    } else {
      const conn = resolveNormalPipeConnection(curr, getNb);
      const filtered = conn.arms.filter((d) => d !== fromDir);
      outDirs =
        conn.outDir !== null && conn.outDir !== fromDir
          ? [conn.outDir]
          : filtered.length > 0
          ? [filtered[0]]
          : [];
    }

    for (let i = 0; i < outDirs.length; i++) {
      const d = outDirs[i];
      const vec = DIR_VEC[d];
      const nx = curr.x + vec.dx;
      const ny = curr.y + vec.dy;

      const consumers = inputLookup.get(inputPortKey(curr.x, curr.y, d));
      if (consumers) {
        for (let ci = 0; ci < consumers.length; ci++) {
          if (canMachineAcceptInput(consumers[ci], res)) return true;
        }
      }

      const nb = getNb(nx, ny);
      if (!nb || !isPipeMachine(nb.type)) continue;
      const enterDir = oppositeDir(d);
      const nbCell = ny * GRID_COLS + nx;
      const nbAxisKey =
        nb.type === 'pipe_intersection'
          ? nbCell * 2 + (isVerticalDir(enterDir) ? 0 : 1)
          : nbCell * 2;
      if (visited.has(nbAxisKey)) continue;
      if (canPipeAccept(nb, res, enterDir, getNb)) {
        visited.add(nbAxisKey);
        queue.push({ pipe: nb, fromDir: enterDir });
      }
    }
  }

  return false;
}

export function stepSimulation(state: GameState, dt: number): void {
  if (state.mode !== 'PLAYING') return;

  const effDt = dt * state.simSpeed;
  state.tickCount += 1;

  // 1. Solve Power Grid (equal output split per connected machine)
  const power = solvePowerGrid(state.machines, state.wires);
  state.networks = power.networks;
  state.totalSupplyW = power.totalSupplyW;
  state.totalDemandW = power.totalDemandW;

  // 2. Single-pass machine partition + O(1) flat spatial index & input port map
  simGridLookup.fill(undefined);
  const allMachines: MachineEntity[] = [];
  const pipes: MachineEntity[] = [];
  for (const id in state.machines) {
    const m = state.machines[id];
    allMachines.push(m);
    if (isPipeMachine(m.type)) {
      pipes.push(m);
    }
    for (let dy = 0; dy < m.height; dy++) {
      const rowOffset = (m.y + dy) * GRID_COLS + m.x;
      for (let dx = 0; dx < m.width; dx++) {
        simGridLookup[rowOffset + dx] = m;
      }
    }
  }
  const getNb = (x: number, y: number): MachineEntity | undefined =>
    x >= 0 && x < GRID_COLS && y >= 0 && y < GRID_ROWS
      ? simGridLookup[y * GRID_COLS + x]
      : undefined;
  const inputLookup = buildInputPortLookup(allMachines);

  // 3. Machine production
  let tickEmission = 0;
  const eff = state.efficiency;

  for (let mi = 0; mi < allMachines.length; mi++) {
    const m = allMachines[mi];
    if (isPipeMachine(m.type) || m.type === 'power_pole') continue;
    if (m.type === 'solar_panel' || m.type === 'wind_turbine') {
      m.status = 'Active';
      continue;
    }

    // Discharge Pipe safely dumps Water, Recycled Water, and Dirt to ground with 0 pollution
    if (m.type === 'discharge_pipe') {
      const dumped =
        m.buffers.water + m.buffers.recycled_water + m.buffers.dirt;
      if (dumped > 0) {
        m.totalShipped += dumped;
        m.buffers.water = 0;
        m.buffers.recycled_water = 0;
        m.buffers.dirt = 0;
        m.status = 'Active';
        m.progress = 1;
      } else {
        m.status = 'Idle';
        m.progress = 0;
      }
      continue;
    }

    // Steam Turbine converts High-Pressure Steam -> Electricity + Recycled Water
    if (m.type === 'steam_turbine') {
      if (m.buffers.recycled_water >= 8) {
        m.status = 'Waste Full';
        m.steamTimer = 0;
        m.progress = 0;
        continue;
      }
      if (m.steamTimer > 0) {
        m.steamTimer = Math.max(0, m.steamTimer - effDt * 1.5);
        m.status = 'Active';
        m.progress = 1 - m.steamTimer / 3.2;
      } else if (m.buffers.high_pressure_steam >= 1) {
        m.buffers.high_pressure_steam -= 1;
        m.buffers.recycled_water += 1;
        m.steamTimer = 3.2;
        m.status = 'Active';
        m.progress = 0.05;
      } else {
        m.status = 'Needs Steam';
        m.progress = 0;
      }
      continue;
    }

    // Machines that do NOT require power: Dig Site & Boiler
    const needsPower = MACHINE_CATALOG[m.type].powerDelta < 0;
    if (needsPower && !m.isPowered) {
      m.status = 'Unpowered';
      continue;
    }

    const powerFactor = needsPower ? m.powerRatio : 1;
    const rate = effDt * powerFactor * 1.5;
    const isLowPower = needsPower && m.powerRatio < 0.99;

    if (m.type === 'coal_drill' || m.type === 'iron_drill') {
      const outRes: ResourceType = m.type === 'coal_drill' ? 'raw_coal' : 'raw_iron';
      if (m.buffers[outRes] >= 6) {
        m.status = 'Output Full';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      const cycle = m.type === 'iron_drill' ? 3.2 : 2.8;
      m.progress += rate / cycle;
      tickEmission += MACHINE_CATALOG[m.type].pollutionPerTick * powerFactor * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers[outRes] += 1;
      }
    } else if (m.type === 'water_pump') {
      if (m.buffers.water >= 8) {
        m.status = 'Output Full';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 2.2;
      tickEmission += MACHINE_CATALOG.water_pump.pollutionPerTick * powerFactor * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.water += 1;
      }
    } else if (m.type === 'dig_site') {
      if (m.buffers.rich_soil >= 8) {
        m.status = 'Output Full';
        continue;
      }
      m.status = 'Active';
      m.progress += rate / 3.2;
      tickEmission += MACHINE_CATALOG.dig_site.pollutionPerTick * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.rich_soil += 1;
      }
    } else if (m.type === 'boiler') {
      if (m.buffers.high_pressure_steam >= 8) {
        m.status = 'Output Full';
        continue;
      }
      if (m.buffers.raw_coal < 1) {
        m.status = 'Needs Coal';
        continue;
      }
      if (m.buffers.water < 1) {
        m.status = 'Needs Water';
        continue;
      }
      m.status = 'Active';
      m.progress += rate / 2.9;
      tickEmission += MACHINE_CATALOG.boiler.pollutionPerTick * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.raw_coal -= 1;
        m.buffers.water -= 1;
        m.buffers.high_pressure_steam += 1;
      }
    } else if (m.type === 'trommel') {
      // If waste products (dirt or recycled_water) build up, Trommel stops production!
      if (m.buffers.dirt >= 6 || m.buffers.recycled_water >= 6) {
        m.status = 'Waste Full';
        continue;
      }
      if (m.buffers.raw_gold >= 6) {
        m.status = 'Output Full';
        continue;
      }
      if (m.buffers.rich_soil < 1) {
        m.status = 'Needs Soil';
        continue;
      }
      if (m.buffers.water < 1) {
        m.status = 'Needs Water';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 3.8;
      tickEmission += MACHINE_CATALOG.trommel.pollutionPerTick * powerFactor * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.rich_soil -= 1;
        m.buffers.water -= 1;
        m.buffers.raw_gold += 1;
        m.buffers.dirt += 1;
        m.buffers.recycled_water += 1;
      }
    } else if (m.type === 'ore_smelter') {
      const canSmeltIron =
        m.buffers.raw_iron >= 1 && m.buffers.water >= 1 && m.buffers.liquid_iron < 6;
      const canSmeltGold =
        m.buffers.raw_gold >= 1 && m.buffers.water >= 1 && m.buffers.liquid_gold < 6;

      if (!canSmeltIron && !canSmeltGold) {
        if (m.buffers.liquid_iron >= 6 || m.buffers.liquid_gold >= 6) {
          m.status = 'Output Full';
        } else if (m.buffers.raw_iron === 0 && m.buffers.raw_gold === 0) {
          m.status = 'Needs Ore';
        } else {
          m.status = 'Needs Water';
        }
        continue;
      }

      if (m.smeltBoostTicks <= 0 && m.buffers.raw_coal >= 1) {
        m.buffers.raw_coal -= 1;
        m.smeltBoostTicks = 3;
      }

      const boostMult = m.smeltBoostTicks > 0 ? 1.5 : 1.0;
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += (rate * boostMult) / 3.4;
      tickEmission += MACHINE_CATALOG.ore_smelter.pollutionPerTick * powerFactor * effDt;

      if (m.progress >= 1) {
        m.progress -= 1;
        if (canSmeltGold) {
          m.buffers.raw_gold -= 1;
          m.buffers.water -= 1;
          m.buffers.liquid_gold += 1;
        } else if (canSmeltIron) {
          m.buffers.raw_iron -= 1;
          m.buffers.water -= 1;
          m.buffers.liquid_iron += 1;
        }
        if (m.smeltBoostTicks > 0) m.smeltBoostTicks -= 1;
      }
    } else if (m.type === 'molder') {
      const canMoldGold = m.buffers.liquid_gold >= 1 && m.buffers.gold_bar < 8;
      const ironReq = m.molderRecipe === 'plate' ? 2 : 1;
      const ironTargetRes: ResourceType =
        m.molderRecipe === 'bolt'
          ? 'iron_bolt'
          : m.molderRecipe === 'plate'
          ? 'iron_plate'
          : 'iron_bar';
      const ironOutCap = m.molderRecipe === 'bolt' ? 12 : 8;
      const canMoldIron =
        m.buffers.liquid_iron >= ironReq && m.buffers[ironTargetRes] < ironOutCap;

      if (!canMoldGold && !canMoldIron) {
        m.status =
          m.buffers.gold_bar >= 8 || m.buffers[ironTargetRes] >= ironOutCap
            ? 'Output Full'
            : 'Needs Liquid';
        continue;
      }

      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 3.2;
      tickEmission += MACHINE_CATALOG.molder.pollutionPerTick * powerFactor * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        if (canMoldGold) {
          m.buffers.liquid_gold -= 1;
          m.buffers.gold_bar += 1;
        } else if (canMoldIron) {
          m.buffers.liquid_iron -= ironReq;
          m.buffers[ironTargetRes] += m.molderRecipe === 'bolt' ? 2 : 1;
        }
      }
    } else if (m.type === 'scrubber') {
      if (m.buffers.water < 1) {
        m.status = 'Needs Water';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 2.9;
      tickEmission += MACHINE_CATALOG.scrubber.pollutionPerTick * powerFactor * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.water -= 1;
      }
    } else if (m.type === 'truck_depot') {
      const totalCargo =
        m.buffers.raw_coal +
        m.buffers.iron_bolt +
        m.buffers.iron_plate +
        m.buffers.iron_bar +
        m.buffers.gold_bar;
      if (totalCargo < TRUCK_SELL_BATCH) {
        m.status = 'Waiting Cargo';
        m.progress = 0;
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 3.4;
      tickEmission += MACHINE_CATALOG.truck_depot.pollutionPerTick * powerFactor * effDt;

      if (m.progress >= 1) {
        m.progress = 0;
        let earnedCoins = 0;
        let earnedXp = 0;
        const sellKinds: ResourceType[] = [
          'gold_bar',
          'iron_bar',
          'iron_plate',
          'iron_bolt',
          'raw_coal',
        ];
        let remainingCapacity = TRUCK_SELL_BATCH;
        for (const rk of sellKinds) {
          if (remainingCapacity <= 0) break;
          const take = Math.min(m.buffers[rk], remainingCapacity);
          if (take > 0) {
            m.buffers[rk] -= take;
            remainingCapacity -= take;
            m.totalShipped += take;
            earnedCoins += take * RESOURCE_META[rk].coinValue;
            earnedXp += take * RESOURCE_META[rk].xpValue;
          }
        }
        if (earnedCoins > 0) {
          const finalCoins = Math.round(earnedCoins * state.efficiency);
          const finalXp = Math.round(earnedXp * state.efficiency);
          const prevXp = state.xp;
          state.coins += finalCoins;
          state.xp += finalXp;

          state.popups.push({
            id: nextId('pop'),
            x: m.x + m.width / 2,
            y: m.y - 0.1,
            text: `+${finalCoins}c`,
            tone: 'coin',
            age: 0,
          });
          state.popups.push({
            id: nextId('pop'),
            x: m.x + m.width / 2 + 0.5,
            y: m.y - 0.45,
            text: `+${finalXp} XP`,
            tone: 'xp',
            age: 0,
          });
          state.trucks.push({
            depotId: m.id,
            x: m.x,
            y: m.y,
            width: m.width,
            height: m.height,
            offsetX: -1.1,
            phase: 'arriving',
            timer: 0,
          });

          const milestones = [40, 120, 160, 240];
          if (milestones.some((t) => prevXp < t && state.xp >= t)) {
            soundFX.playUnlock();
          } else {
            soundFX.playCoin();
          }
        }
      }
    }
  }

  // 4. Advance pipes, junctions & intersections (instant transfer when connected with input and output)
  for (let pipeIter = 0; pipeIter < 15; pipeIter++) {
    for (let pi = 0; pi < pipes.length; pi++) {
      const p = pipes[pi];
      if (p.type === 'pipe_intersection') {
        if (p.pipeVertStepCooldown > 0) p.pipeVertStepCooldown -= 1;
        if (p.pipeVertItem && p.pipeVertCount > 0 && p.pipeVertProgress < 1) {
          const reaches = canReachValidConsumerFromPipe(
            p,
            p.pipeVertItem,
            getNb,
            inputLookup,
            -1,
            p.pipeVertFromDir ?? 0
          );
          if (reaches) p.pipeVertProgress = 1;
          else p.pipeVertProgress = Math.min(1, p.pipeVertProgress + effDt * 3.8);
        }
        if (p.pipeHorzStepCooldown > 0) p.pipeHorzStepCooldown -= 1;
        if (p.pipeHorzItem && p.pipeHorzCount > 0 && p.pipeHorzProgress < 1) {
          const reaches = canReachValidConsumerFromPipe(
            p,
            p.pipeHorzItem,
            getNb,
            inputLookup,
            -1,
            p.pipeHorzFromDir ?? 0
          );
          if (reaches) p.pipeHorzProgress = 1;
          else p.pipeHorzProgress = Math.min(1, p.pipeHorzProgress + effDt * 3.8);
        }
      } else {
        if (p.pipeStepCooldown > 0) p.pipeStepCooldown -= 1;
        if (p.pipeItem && p.pipeCount > 0 && p.pipeProgress < 1) {
          const reaches = canReachValidConsumerFromPipe(
            p,
            p.pipeItem,
            getNb,
            inputLookup,
            -1,
            p.pipeFromDir ?? 0
          );
          if (reaches) {
            p.pipeProgress = 1;
          } else {
            p.pipeProgress = Math.min(1, p.pipeProgress + effDt * 3.8);
          }
        }
      }
    }

    // Move ready items out of pipes, junctions & intersections (1 item per step)
    for (let pi = 0; pi < pipes.length; pi++) {
      const p = pipes[pi];
      if (p.type === 'pipe_intersection') {
        // Vertical lane (N <-> S only)
        if (
          p.pipeVertItem &&
          p.pipeVertCount > 0 &&
          p.pipeVertProgress >= 1 &&
          p.pipeVertStepCooldown <= 0 &&
          p.pipeVertFromDir !== null
        ) {
          const res = p.pipeVertItem;
          const outDir = oppositeDir(p.pipeVertFromDir);
          let moved = false;
          const consumers = inputLookup.get(inputPortKey(p.x, p.y, outDir));
          if (consumers) {
            for (let ci = 0; ci < consumers.length; ci++) {
              const target = consumers[ci];
              if (canMachineAcceptInput(target, res)) {
                target.buffers[res] += 1;
                removeOneFromIntersectionLane(p, 'vert');
                moved = true;
                break;
              }
            }
          }
          if (!moved) {
            const vec = DIR_VEC[outDir];
            const nb = getNb(p.x + vec.dx, p.y + vec.dy);
            const enterDir = oppositeDir(outDir);
            if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res, enterDir, getNb)) {
              addItemToPipe(nb, res, enterDir);
              removeOneFromIntersectionLane(p, 'vert');
            }
          }
        }

        // Horizontal lane (E <-> W only)
        if (
          p.pipeHorzItem &&
          p.pipeHorzCount > 0 &&
          p.pipeHorzProgress >= 1 &&
          p.pipeHorzStepCooldown <= 0 &&
          p.pipeHorzFromDir !== null
        ) {
          const res = p.pipeHorzItem;
          const outDir = oppositeDir(p.pipeHorzFromDir);
          let moved = false;
          const consumers = inputLookup.get(inputPortKey(p.x, p.y, outDir));
          if (consumers) {
            for (let ci = 0; ci < consumers.length; ci++) {
              const target = consumers[ci];
              if (canMachineAcceptInput(target, res)) {
                target.buffers[res] += 1;
                removeOneFromIntersectionLane(p, 'horz');
                moved = true;
                break;
              }
            }
          }
          if (!moved) {
            const vec = DIR_VEC[outDir];
            const nb = getNb(p.x + vec.dx, p.y + vec.dy);
            const enterDir = oppositeDir(outDir);
            if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res, enterDir, getNb)) {
              addItemToPipe(nb, res, enterDir);
              removeOneFromIntersectionLane(p, 'horz');
            }
          }
        }
        continue;
      }

      if (!p.pipeItem || p.pipeCount <= 0 || p.pipeProgress < 1 || p.pipeStepCooldown > 0) continue;
      const res = p.pipeItem;

      // 3-way Junction Pipe: merges 2 inputs into 1, or splits 1 input into 2 equally
      if (p.type === 'pipe_junction') {
        const openDirs = getJunctionOpenDirs(p.rotation);
        const lastIdx = p.pipeLastOutDir !== null ? openDirs.indexOf(p.pipeLastOutDir) : -1;
        const startIdx = (lastIdx + 1) % openDirs.length;
        const orderedDirs: Direction[] = [];
        for (let i = 0; i < openDirs.length; i++) {
          orderedDirs.push(openDirs[(startIdx + i) % openDirs.length]);
        }

        const candidates: Array<
          | { dir: Direction; kind: 'consumer'; target: MachineEntity; reaches: boolean }
          | { dir: Direction; kind: 'pipe'; pipe: MachineEntity; reaches: boolean }
        > = [];

        for (let di = 0; di < orderedDirs.length; di++) {
          const d = orderedDirs[di];
          if (isArmIncomingSource(p, d, getNb)) continue;

          const consumers = inputLookup.get(inputPortKey(p.x, p.y, d));
          if (consumers) {
            const validTarget = consumers.find((t) => canMachineAcceptInput(t, res));
            if (validTarget) {
              candidates.push({ dir: d, kind: 'consumer', target: validTarget, reaches: true });
              continue;
            }
          }

          const vec = DIR_VEC[d];
          const nb = getNb(p.x + vec.dx, p.y + vec.dy);
          const enterDir = oppositeDir(d);
          if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res, enterDir, getNb)) {
            const reaches = canReachValidConsumerFromPipe(
              nb,
              res,
              getNb,
              inputLookup,
              p.y * GRID_COLS + p.x,
              enterDir
            );
            candidates.push({ dir: d, kind: 'pipe', pipe: nb, reaches });
          }
        }

        const chosen =
          candidates.find((c) => c.reaches && c.dir !== p.pipeFromDir) ??
          candidates.find((c) => c.reaches) ??
          candidates.find((c) => c.dir !== p.pipeFromDir);

        if (chosen) {
          if (chosen.kind === 'consumer') {
            chosen.target.buffers[res] += 1;
          } else {
            addItemToPipe(chosen.pipe, res, oppositeDir(chosen.dir));
          }
          removeOneFromPipe(p, chosen.dir);
        }
        continue;
      }

      // Normal Pipe: auto-routes like pre-v1.8.4, strictly 1 connection (1 input, 1 output)
      const conn = resolveNormalPipeConnection(p, getNb);
      let candidateDirs: Direction[];
      if (p.pipeRedirectDir !== null) {
        candidateDirs = [p.pipeRedirectDir];
      } else if (conn.outDir !== null && conn.outDir !== p.pipeFromDir) {
        candidateDirs = [conn.outDir];
      } else {
        candidateDirs = conn.arms.filter((d) => d !== p.pipeFromDir);
      }

      for (let di = 0; di < candidateDirs.length; di++) {
        const outDir = candidateDirs[di];
        const consumers = inputLookup.get(inputPortKey(p.x, p.y, outDir));
        let delivered = false;
        if (consumers) {
          for (let ci = 0; ci < consumers.length; ci++) {
            const target = consumers[ci];
            if (canMachineAcceptInput(target, res)) {
              target.buffers[res] += 1;
              removeOneFromPipe(p, outDir);
              delivered = true;
              break;
            }
          }
        }
        if (delivered) break;

        const vec = DIR_VEC[outDir];
        const nb = getNb(p.x + vec.dx, p.y + vec.dy);
        const enterDir = oppositeDir(outDir);
        if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res, enterDir, getNb)) {
          const reaches = canReachValidConsumerFromPipe(
            nb,
            res,
            getNb,
            inputLookup,
            p.y * GRID_COLS + p.x,
            enterDir
          );
          if (reaches || candidateDirs.length === 1) {
            addItemToPipe(nb, res, enterDir);
            removeOneFromPipe(p, outDir);
            break;
          }
        }
      }
    }
  }

  // 5. Machine Output Ports -> Adjacent Machine Input OR Pipe (respects port resource filters)
  for (let mi = 0; mi < allMachines.length; mi++) {
    const src = allMachines[mi];
    if (isPipeMachine(src.type) || src.type === 'power_pole' || src.type === 'discharge_pipe') continue;
    const outs = getOutputResources(src);
    if (outs.length === 0) continue;

    const outPorts = getMachineWorldPorts(src);
    if (outPorts.length === 0) continue;

    for (let ri = 0; ri < outs.length; ri++) {
      const res = outs[ri];
      if (src.buffers[res] <= 0) continue;
      for (let pi = 0; pi < outPorts.length; pi++) {
        const port = outPorts[pi];
        if (port.kind !== 'output') continue;
        if (port.outputs && !port.outputs.includes(res)) continue;
        const directTarget = getNb(port.nx, port.ny);
        if (!directTarget) continue;

        if (isPipeMachine(directTarget.type)) {
          const enterDir = oppositeDir(port.dir);
          if (canPipeAccept(directTarget, res, enterDir, getNb)) {
            src.buffers[res] -= 1;
            addItemToPipe(directTarget, res, enterDir);
            break;
          }
        } else if (directTarget.id !== src.id) {
          const directConsumers = inputLookup.get(inputPortKey(port.x, port.y, port.dir));
          const validMatch = directConsumers?.find(
            (c) => c.id === directTarget.id && canMachineAcceptInput(c, res)
          );
          if (validMatch) {
            src.buffers[res] -= 1;
            validMatch.buffers[res] += 1;
            break;
          }
        }
      }
    }
  }

  // 6. Update Pollution & Eco Efficiency (0%, 25%, 50%, 75%, 100%)
  const forestAbsorption = 0.85 * effDt;
  const targetDelta = tickEmission * 2.2 - forestAbsorption;
  state.pollution = Math.max(0, Math.min(100, state.pollution + targetDelta * 0.45));

  if (state.pollution < 25) {
    state.ecoTier = 'Clean';
    state.efficiency = 1.0;
  } else if (state.pollution < 50) {
    state.ecoTier = 'Hazy';
    state.efficiency = 0.85;
  } else if (state.pollution < 75) {
    state.ecoTier = 'Polluted';
    state.efficiency = 0.7;
  } else if (state.pollution < 100) {
    state.ecoTier = 'Severe';
    state.efficiency = 0.55;
  } else {
    state.ecoTier = 'Toxic';
    state.efficiency = 0.4;
  }

  // 7. Animate Popups, Smog, Trucks
  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].age += dt;
    if (state.popups[i].age >= 1.25) {
      state.popups.splice(i, 1);
    }
  }

  const maxSmog = state.pollution >= 75 ? 90 : state.pollution >= 50 ? 60 : 40;
  if (
    state.pollution >= 25 &&
    state.smog.length < maxSmog &&
    Math.random() < effDt * (2 + state.pollution / 25)
  ) {
    const polluters = allMachines.filter(
      (m) => MACHINE_CATALOG[m.type].pollutionPerTick > 0 && m.status === 'Active'
    );
    if (polluters.length > 0) {
      const pick = polluters[Math.floor(Math.random() * polluters.length)];
      state.smog.push({
        id: nextId('smog'),
        x: pick.x + pick.width * 0.5 + (Math.random() - 0.5) * 0.3,
        y: pick.y + 0.25,
        vx: (Math.random() - 0.3) * 0.35,
        vy: -0.45 - Math.random() * 0.25,
        radius: 0.22 + (state.pollution / 100) * 0.25,
        alpha: 0.22 + (state.pollution / 100) * 0.35,
        age: 0,
        maxAge: 2.2,
      });
    }
  }

  for (let i = state.smog.length - 1; i >= 0; i--) {
    const s = state.smog[i];
    s.age += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.age >= s.maxAge) {
      state.smog.splice(i, 1);
    }
  }

  for (let i = state.trucks.length - 1; i >= 0; i--) {
    const tr = state.trucks[i];
    tr.timer += dt;
    if (tr.phase === 'arriving') {
      tr.offsetX += dt * 1.8;
      if (tr.offsetX >= 0) {
        tr.offsetX = 0;
        tr.phase = 'loading';
        tr.timer = 0;
      }
    } else if (tr.phase === 'loading') {
      if (tr.timer >= 0.45) {
        tr.phase = 'departing';
        tr.timer = 0;
      }
    } else {
      tr.offsetX += dt * 2.2;
      if (tr.offsetX >= 1.6) {
        state.trucks.splice(i, 1);
      }
    }
  }
}

export function createMachineEntity(
  type: MachineType,
  x: number,
  y: number,
  rotation: Direction,
  _terrain: string
): MachineEntity {
  const { width, height } = getRotatedSize(type, rotation);
  const oreKind =
    type === 'coal_drill' ? 'coal' : type === 'iron_drill' ? 'iron' : undefined;

  const passiveDefault =
    isPipeMachine(type) ||
    type === 'power_pole' ||
    type === 'discharge_pipe' ||
    type === 'dig_site' ||
    type === 'boiler';

  return {
    id: nextId(type),
    type,
    x,
    y,
    width,
    height,
    rotation,
    oreKind,
    buffers: createEmptyBuffers(),
    progress: 0,
    powerRatio: passiveDefault ? 1 : 0,
    powerReceivedW: 0,
    isPowered: passiveDefault,
    networkId: null,
    status: passiveDefault ? 'Active' : 'Unpowered',
    smeltBoostTicks: 0,
    steamTimer: 0,
    molderRecipe: 'bar',
    totalShipped: 0,
    pipeItem: null,
    pipeLastItem: null,
    pipeCount: 0,
    pipeProgress: 0,
    pipeFromDir: null,
    pipeLastOutDir: null,
    pipeStepCooldown: 0,
    pipeRedirectDir: null,
    pipeVertItem: null,
    pipeVertCount: 0,
    pipeVertProgress: 0,
    pipeVertFromDir: null,
    pipeVertStepCooldown: 0,
    pipeHorzItem: null,
    pipeHorzCount: 0,
    pipeHorzProgress: 0,
    pipeHorzFromDir: null,
    pipeHorzStepCooldown: 0,
  };
}

export function getTotalBufferCount(buffers: MachineBuffers): number {
  return (
    buffers.water +
    buffers.recycled_water +
    buffers.high_pressure_steam +
    buffers.rich_soil +
    buffers.dirt +
    buffers.raw_coal +
    buffers.raw_iron +
    buffers.raw_gold +
    buffers.liquid_iron +
    buffers.liquid_gold +
    buffers.iron_bolt +
    buffers.iron_plate +
    buffers.iron_bar +
    buffers.gold_bar
  );
}
