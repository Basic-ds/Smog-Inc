import {
  createEmptyBuffers,
  createEmptyInventory,
  createInitialGrid,
  DIR_VEC,
  getMachineWorldPorts,
  getRotatedSize,
  GOLD_UNLOCK_XP,
  GRID_COLS,
  GRID_ROWS,
  INITIAL_COINS,
  INITIAL_XP,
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
    inv.power_pole +
    inv.drill +
    inv.water_pump +
    inv.ore_smelter +
    inv.press_bar +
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
  const hasStock = !isPipeMachine(type) && state.inventory[type as Exclude<MachineType, 'pipe' | 'pipe_intersection'>] > 0;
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

      if (type === 'drill') {
        if (
          cell.terrain !== 'ore_coal' &&
          cell.terrain !== 'ore_iron' &&
          cell.terrain !== 'ore_gold'
        ) {
          return { valid: false, reason: 'Must place on Ore Vein' };
        }
        if (cell.terrain === 'ore_gold' && state.xp < GOLD_UNLOCK_XP) {
          return { valid: false, reason: `Gold unlocks at ${GOLD_UNLOCK_XP} XP` };
        }
      } else if (type === 'water_pump') {
        if (cell.terrain !== 'shore') {
          return { valid: false, reason: 'Must place on Lake Shore' };
        }
      } else if (
        !isPipeMachine(type) &&
        type !== 'power_pole' &&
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
    return { valid: false, reason: 'Pipes carry no power' };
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
      m.isPowered = true;
      continue;
    }
    if (visited.has(id)) continue;

    const queue = [id];
    visited.add(id);
    const component: MachineEntity[] = [];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      component.push(machines[curr]);
      for (const nb of adj.get(curr) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }

    let supplyW = 0;
    let demandW = 0;
    for (const node of component) {
      const delta = MACHINE_CATALOG[node.type].powerDelta;
      if (delta > 0) supplyW += delta;
      if (delta < 0) demandW += Math.abs(delta);
    }

    const ratio =
      supplyW === 0 ? 0 : demandW === 0 ? 1 : Math.min(1, supplyW / demandW);

    const netId = nextNetId++;
    networks[netId] = {
      id: netId,
      supplyW,
      demandW,
      ratio,
      nodeCount: component.length,
    };

    totalSupplyW += supplyW;
    totalDemandW += demandW;

    for (const node of component) {
      node.networkId = netId;
      node.powerRatio = ratio;
      node.isPowered = supplyW > 0 && ratio > 0;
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
    case 'press_bar':
      if (res === 'liquid_iron' || res === 'liquid_gold') return 6;
      return 0;
    case 'scrubber':
      if (res === 'water') return 10;
      return 0;
    case 'truck_depot':
      if (res === 'raw_coal' || res === 'iron_bar' || res === 'gold_bar') {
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
      machine.buffers.raw_coal + machine.buffers.iron_bar + machine.buffers.gold_bar;
    return totalCargo < TRUCK_MAX_CARGO;
  }
  return true;
}

function getOutputResources(machine: MachineEntity): ResourceType[] {
  switch (machine.type) {
    case 'drill':
      if (machine.oreKind === 'gold') return ['raw_gold'];
      if (machine.oreKind === 'iron') return ['raw_iron'];
      if (machine.oreKind === 'coal') return ['raw_coal'];
      return [];
    case 'water_pump':
      return ['water'];
    case 'ore_smelter':
      return ['liquid_iron', 'liquid_gold'];
    case 'press_bar':
      return ['iron_bar', 'gold_bar'];
    default:
      return [];
  }
}

function buildInputPortLookup(machines: Record<string, MachineEntity>) {
  // Key: `${port.nx},${port.ny},${oppositeDir(port.dir)}` -> MachineEntity[]
  // meaning a pipe or machine at (port.nx, port.ny) pushing toward `oppositeDir(port.dir)` enters this input port!
  const map = new Map<string, MachineEntity[]>();
  const addEntry = (nx: number, ny: number, enterDir: Direction, m: MachineEntity) => {
    const k = `${nx},${ny},${enterDir}`;
    let list = map.get(k);
    if (!list) {
      list = [];
      map.set(k, list);
    }
    if (!list.includes(m)) {
      list.push(m);
    }
  };

  for (const m of Object.values(machines)) {
    const ports: WorldPort[] = getMachineWorldPorts(m);
    for (const p of ports) {
      if (p.kind !== 'input') continue;
      addEntry(p.nx, p.ny, oppositeDir(p.dir), m);
    }

    // Truck Depot cargo bay accepts valid cargo from any adjacent perimeter edge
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

export function canPipeAccept(pipe: MachineEntity, res: ResourceType): boolean {
  if (!isPipeMachine(pipe.type)) return false;
  if (pipe.pipeCount <= 0 || pipe.pipeItem === null) return true;
  return pipe.pipeItem === res && pipe.pipeCount < PIPE_MAX_ITEMS;
}

function addItemToPipe(
  pipe: MachineEntity,
  res: ResourceType,
  fromDir: Direction | null
): void {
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

function canReachValidConsumerFromPipe(
  startPipe: MachineEntity,
  res: ResourceType,
  coordMap: Map<string, MachineEntity>,
  inputLookup: Map<string, MachineEntity[]>,
  forbiddenCoordKey: string
): boolean {
  const visited = new Set<string>([`${startPipe.x},${startPipe.y}`, forbiddenCoordKey]);
  const queue: MachineEntity[] = [startPipe];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
      const vec = DIR_VEC[d];
      const nx = curr.x + vec.dx;
      const ny = curr.y + vec.dy;
      const key = `${nx},${ny}`;

      const consumers = inputLookup.get(`${curr.x},${curr.y},${d}`);
      if (consumers) {
        for (const c of consumers) {
          if (canMachineAcceptInput(c, res)) return true;
        }
      }

      if (visited.has(key)) continue;
      const nb = coordMap.get(key);
      if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res)) {
        visited.add(key);
        queue.push(nb);
      }
    }
  }

  return false;
}

export function stepSimulation(state: GameState, dt: number): void {
  if (state.mode !== 'PLAYING') return;

  const effDt = dt * state.simSpeed;
  state.tickCount += 1;

  // 1. Solve Power Grid
  const power = solvePowerGrid(state.machines, state.wires);
  state.networks = power.networks;
  state.totalSupplyW = power.totalSupplyW;
  state.totalDemandW = power.totalDemandW;

  // 2. Spatial index & input port map
  const coordMap = new Map<string, MachineEntity>();
  for (const m of Object.values(state.machines)) {
    for (let dy = 0; dy < m.height; dy++) {
      for (let dx = 0; dx < m.width; dx++) {
        coordMap.set(`${m.x + dx},${m.y + dy}`, m);
      }
    }
  }
  const inputLookup = buildInputPortLookup(state.machines);

  // 3. Machine production
  let tickEmission = 0;
  const eff = state.efficiency;

  for (const m of Object.values(state.machines)) {
    if (isPipeMachine(m.type) || m.type === 'power_pole') continue;
    if (m.type === 'solar_panel' || m.type === 'wind_turbine') {
      m.status = 'Active';
      continue;
    }

    if (!m.isPowered) {
      m.status = 'Unpowered';
      continue;
    }

    const rate = effDt * m.powerRatio * eff;
    const isLowPower = m.powerRatio < 0.99;

    if (m.type === 'drill') {
      const outRes: ResourceType =
        m.oreKind === 'gold'
          ? 'raw_gold'
          : m.oreKind === 'iron'
          ? 'raw_iron'
          : 'raw_coal';
      if (m.buffers[outRes] >= 6) {
        m.status = 'Output Full';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      const cycle = m.oreKind === 'gold' ? 2.6 : m.oreKind === 'iron' ? 2.2 : 1.9;
      m.progress += rate / cycle;
      tickEmission += MACHINE_CATALOG.drill.pollutionPerTick * m.powerRatio * effDt;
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
      m.progress += rate / 1.4;
      tickEmission += MACHINE_CATALOG.water_pump.pollutionPerTick * m.powerRatio * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.water += 1;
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
      m.progress += (rate * boostMult) / 2.4;
      tickEmission += MACHINE_CATALOG.ore_smelter.pollutionPerTick * m.powerRatio * effDt;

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
    } else if (m.type === 'press_bar') {
      const canPressGold = m.buffers.liquid_gold >= 1 && m.buffers.gold_bar < 6;
      const canPressIron = m.buffers.liquid_iron >= 1 && m.buffers.iron_bar < 6;
      if (!canPressGold && !canPressIron) {
        m.status =
          m.buffers.iron_bar >= 6 || m.buffers.gold_bar >= 6
            ? 'Output Full'
            : 'Needs Liquid';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 2.2;
      tickEmission += MACHINE_CATALOG.press_bar.pollutionPerTick * m.powerRatio * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        if (canPressGold) {
          m.buffers.liquid_gold -= 1;
          m.buffers.gold_bar += 1;
        } else if (canPressIron) {
          m.buffers.liquid_iron -= 1;
          m.buffers.iron_bar += 1;
        }
      }
    } else if (m.type === 'scrubber') {
      if (m.buffers.water < 1) {
        m.status = 'Needs Water';
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 2.0;
      tickEmission += MACHINE_CATALOG.scrubber.pollutionPerTick * m.powerRatio * effDt;
      if (m.progress >= 1) {
        m.progress -= 1;
        m.buffers.water -= 1;
      }
    } else if (m.type === 'truck_depot') {
      const totalCargo =
        m.buffers.raw_coal + m.buffers.iron_bar + m.buffers.gold_bar;
      if (totalCargo < TRUCK_SELL_BATCH) {
        m.status = 'Waiting Cargo';
        m.progress = 0;
        continue;
      }
      m.status = isLowPower ? 'Low Power' : 'Active';
      m.progress += rate / 2.5;
      tickEmission += MACHINE_CATALOG.truck_depot.pollutionPerTick * m.powerRatio * effDt;

      if (m.progress >= 1) {
        m.progress = 0;
        let earnedCoins = 0;
        let earnedXp = 0;
        const sellKinds: ResourceType[] = ['gold_bar', 'iron_bar', 'raw_coal'];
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
          const prevXp = state.xp;
          state.coins += earnedCoins;
          state.xp += earnedXp;

          state.popups.push({
            id: nextId('pop'),
            x: m.x + m.width / 2,
            y: m.y - 0.1,
            text: `+${earnedCoins}c`,
            tone: 'coin',
            age: 0,
          });
          state.popups.push({
            id: nextId('pop'),
            x: m.x + m.width / 2 + 0.5,
            y: m.y - 0.45,
            text: `+${earnedXp} XP`,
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

          const milestones = [40, 120, 240, 400];
          if (milestones.some((t) => prevXp < t && state.xp >= t)) {
            soundFX.playUnlock();
          } else {
            soundFX.playCoin();
          }
        }
      }
    }
  }

  // 4. Advance pipes & intersection pipes (max 5 items of 1 item type per pipe)
  const pipes = Object.values(state.machines).filter((m) => isPipeMachine(m.type));
  for (const p of pipes) {
    if (p.pipeStepCooldown > 0) p.pipeStepCooldown -= 1;
    if (p.pipeItem && p.pipeCount > 0 && p.pipeProgress < 1) {
      p.pipeProgress = Math.min(1, p.pipeProgress + effDt * 3.8);
    }
  }

  // Move ready items out of pipes (1 item per step)
  for (const p of pipes) {
    if (!p.pipeItem || p.pipeCount <= 0 || p.pipeProgress < 1 || p.pipeStepCooldown > 0) continue;
    const res = p.pipeItem;

    // If pipe is explicitly redirected via Pipe Tool, follow strictly that direction
    if (p.pipeRedirectDir !== null) {
      const rd = p.pipeRedirectDir;
      const consumers = inputLookup.get(`${p.x},${p.y},${rd}`);
      let redirectedDelivered = false;
      if (consumers) {
        for (const target of consumers) {
          if (canMachineAcceptInput(target, res)) {
            target.buffers[res] += 1;
            removeOneFromPipe(p, rd);
            redirectedDelivered = true;
            break;
          }
        }
      }
      if (redirectedDelivered) continue;

      const vec = DIR_VEC[rd];
      const nb = coordMap.get(`${p.x + vec.dx},${p.y + vec.dy}`);
      if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res)) {
        addItemToPipe(nb, res, oppositeDir(rd));
        removeOneFromPipe(p, rd);
      }
      continue;
    }

    // Priority A: deliver directly to a machine input port adjacent to this pipe
    let delivered = false;
    for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
      const consumers = inputLookup.get(`${p.x},${p.y},${d}`);
      if (!consumers) continue;
      for (const target of consumers) {
        if (canMachineAcceptInput(target, res)) {
          target.buffers[res] += 1;
          removeOneFromPipe(p, d);
          delivered = true;
          break;
        }
      }
      if (delivered) break;
    }
    if (delivered) continue;

    // Priority B: move 1 item into an accepting downstream pipe
    const straightDir = p.pipeFromDir !== null ? oppositeDir(p.pipeFromDir) : null;
    const dirOrder: Direction[] = [];
    if (p.type === 'pipe_intersection') {
      // Round-robin split starting after the last output direction for balanced 4-way distribution
      const start = p.pipeLastOutDir !== null ? ((p.pipeLastOutDir + 1) % 4) : 0;
      for (let i = 0; i < 4; i++) {
        const d = ((start + i) % 4) as Direction;
        if (d !== p.pipeFromDir) dirOrder.push(d);
      }
      if (p.pipeFromDir !== null) dirOrder.push(p.pipeFromDir);
    } else {
      if (straightDir !== null) dirOrder.push(straightDir);
      for (let d = 0 as Direction; d < 4; d = (d + 1) as Direction) {
        if (d !== straightDir && d !== p.pipeFromDir) dirOrder.push(d);
      }
      if (p.pipeFromDir !== null) dirOrder.push(p.pipeFromDir);
    }

    const candidates: Array<{ dir: Direction; pipe: MachineEntity; reaches: boolean }> = [];
    for (const d of dirOrder) {
      const vec = DIR_VEC[d];
      const nb = coordMap.get(`${p.x + vec.dx},${p.y + vec.dy}`);
      if (nb && isPipeMachine(nb.type) && canPipeAccept(nb, res)) {
        const reaches = canReachValidConsumerFromPipe(
          nb,
          res,
          coordMap,
          inputLookup,
          `${p.x},${p.y}`
        );
        candidates.push({ dir: d, pipe: nb, reaches });
      }
    }

    const chosen =
      candidates.find((c) => c.reaches && c.dir !== p.pipeFromDir) ??
      candidates.find((c) => c.reaches) ??
      candidates.find((c) => c.dir !== p.pipeFromDir);

    if (chosen) {
      addItemToPipe(chosen.pipe, res, oppositeDir(chosen.dir));
      removeOneFromPipe(p, chosen.dir);
    }
  }

  // 5. Machine Output Ports -> Adjacent Machine Input OR Pipe (max 5 items of 1 type)
  for (const src of Object.values(state.machines)) {
    if (isPipeMachine(src.type) || src.type === 'power_pole') continue;
    const outs = getOutputResources(src);
    if (outs.length === 0) continue;

    const outPorts = getMachineWorldPorts(src).filter((pt) => pt.kind === 'output');
    if (outPorts.length === 0) continue;

    for (const res of outs) {
      if (src.buffers[res] <= 0) continue;
      for (const port of outPorts) {
        const directTarget = coordMap.get(`${port.nx},${port.ny}`);
        if (!directTarget) continue;

        if (isPipeMachine(directTarget.type)) {
          if (canPipeAccept(directTarget, res)) {
            src.buffers[res] -= 1;
            addItemToPipe(directTarget, res, oppositeDir(port.dir));
            break;
          }
        } else if (directTarget.id !== src.id) {
          // Adjacent machine check: must have an input port on that shared edge (or direct adjacent face)
          const directConsumers = inputLookup.get(`${port.x},${port.y},${port.dir}`);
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
  if (state.pollution >= 25 && state.smog.length < maxSmog && Math.random() < effDt * (2 + state.pollution / 25)) {
    const polluters = Object.values(state.machines).filter(
      (m) =>
        (m.type === 'ore_smelter' || m.type === 'press_bar' || m.type === 'drill') &&
        m.status === 'Active'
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
  terrain: string
): MachineEntity {
  const { width, height } = getRotatedSize(type, rotation);
  const oreKind =
    type === 'drill'
      ? terrain === 'ore_gold'
        ? 'gold'
        : terrain === 'ore_iron'
        ? 'iron'
        : 'coal'
      : undefined;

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
    powerRatio: 0,
    isPowered: false,
    networkId: null,
    status: isPipeMachine(type) || type === 'power_pole' ? 'Active' : 'Unpowered',
    smeltBoostTicks: 0,
    totalShipped: 0,
    pipeItem: null,
    pipeCount: 0,
    pipeProgress: 0,
    pipeFromDir: null,
    pipeLastOutDir: null,
    pipeStepCooldown: 0,
    pipeRedirectDir: null,
  };
}

export function getTotalBufferCount(buffers: MachineBuffers): number {
  return (
    buffers.water +
    buffers.raw_coal +
    buffers.raw_iron +
    buffers.raw_gold +
    buffers.liquid_iron +
    buffers.liquid_gold +
    buffers.iron_bar +
    buffers.gold_bar
  );
}
