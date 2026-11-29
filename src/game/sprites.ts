import { BASE_TILE_PX, getJunctionOpenDirs } from './constants';
import { Direction, EcoTier, MachineType, TerrainType } from './types';

type PixelGrid = string[];

const cache = new Map<string, HTMLCanvasElement>();

function buildCanvasFromMatrix(
  rows: PixelGrid,
  palette: Record<string, string>,
  width: number,
  height: number
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

export function getTerrainSprite(
  terrain: TerrainType,
  variant: number,
  ecoTier: EcoTier
): HTMLCanvasElement {
  const key = `terrain:${terrain}:${variant % 4}:${ecoTier}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = BASE_TILE_PX;
  c.height = BASE_TILE_PX;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (terrain === 'grass' || terrain === 'shore') {
    const grassPalettes: Record<EcoTier, { base: string; light: string; dark: string }> = {
      Clean: { base: terrain === 'shore' ? '#63864c' : '#4a7740', light: terrain === 'shore' ? '#7a9858' : '#58894c', dark: terrain === 'shore' ? '#52703f' : '#3e6635' },
      Hazy: { base: terrain === 'shore' ? '#69834d' : '#527441', light: terrain === 'shore' ? '#7f955a' : '#61834c', dark: terrain === 'shore' ? '#556c40' : '#446236' },
      Polluted: { base: terrain === 'shore' ? '#727c4d' : '#5d6d42', light: terrain === 'shore' ? '#878e59' : '#6d7b4b', dark: terrain === 'shore' ? '#5c643e' : '#4b5a35' },
      Severe: { base: terrain === 'shore' ? '#6c6848' : '#5a5a3f', light: terrain === 'shore' ? '#7c7652' : '#686747', dark: terrain === 'shore' ? '#545137' : '#474732' },
      Toxic: { base: terrain === 'shore' ? '#59503d' : '#4c4637', light: terrain === 'shore' ? '#695e47' : '#595240', dark: terrain === 'shore' ? '#433c2e' : '#3a3529' },
    };
    const gp = grassPalettes[ecoTier];
    ctx.fillStyle = gp.base;
    ctx.fillRect(0, 0, 16, 16);
    const flecks = [
      [2, 3], [11, 2], [6, 9], [13, 12], [3, 13], [9, 6],
    ];
    flecks.forEach(([fx, fy], idx) => {
      const ox = (fx + variant * 3) % 15;
      const oy = (fy + variant * 5) % 15;
      ctx.fillStyle = idx % 2 === 0 ? gp.light : gp.dark;
      ctx.fillRect(ox, oy, 1, 1);
    });
    if (terrain === 'shore') {
      ctx.fillStyle = ecoTier === 'Toxic' ? '#73654b' : '#b4a06e';
      ctx.fillRect((variant * 4 + 1) % 13, 14, 2, 1);
      ctx.fillRect((variant * 7 + 5) % 13, 1, 2, 1);
    }
  } else if (terrain === 'forest') {
    const palettes: Record<EcoTier, { bg: string; dark: string; mid: string; light: string; trunk: string }> = {
      Clean: { bg: '#2c4f28', dark: '#1c371c', mid: '#2f6d33', light: '#4f9948', trunk: '#5c3c24' },
      Hazy: { bg: '#384f29', dark: '#27381f', mid: '#4e6c34', light: '#708a42', trunk: '#583d26' },
      Polluted: { bg: '#454829', dark: '#30331e', mid: '#6e6a32', light: '#968740', trunk: '#523a25' },
      Severe: { bg: '#3e3529', dark: '#29221a', mid: '#594832', light: '#755c3c', trunk: '#422e20' },
      Toxic: { bg: '#2c2623', dark: '#1c1715', mid: '#3b322d', light: '#52453d', trunk: '#2e2119' },
    };
    const p = palettes[ecoTier];
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, 16, 16);
    const ox = variant % 2 === 0 ? 0 : 1;
    const rows =
      ecoTier === 'Toxic'
        ? [
            '................',
            '......tt........',
            '.....lttl.......',
            '......tt........',
            '....dttttd......',
            '......tt........',
            '...dttttttd.....',
            '......tt........',
            '..ddttttttdd....',
            '......tt........',
            '....dttttd......',
            '......tt........',
            '......tt........',
            '......tt........',
            '.....dttd.......',
            '................',
          ]
        : ecoTier === 'Severe'
        ? [
            '......ll........',
            '.....lmm........',
            '....lmmml.......',
            '.....dmdd.......',
            '....lmmmml......',
            '...lmmmm.l......',
            '..dmmmmmmmdd....',
            '....lmmmml......',
            '...lmmmmmml.....',
            '..lmmmmmmmml....',
            '.dmmmmmmmmmdd...',
            '.dddddddddddd...',
            '......tt........',
            '......tt........',
            '.....dttd.......',
            '................',
          ]
        : [
            '......ll........',
            '.....lmml.......',
            '....lmmmml......',
            '.....dmmdd......',
            '....lmmmmml.....',
            '...lmmmmmmml....',
            '..dmmmmmmmmdd...',
            '....lmmmmml.....',
            '...lmmmmmmml....',
            '..lmmmmmmmmml...',
            '.dmmmmmmmmmmdd..',
            '.dddddddddddd...',
            '......tt........',
            '......tt........',
            '.....dttd.......',
            '................',
          ];
    const sprite = buildCanvasFromMatrix(
      rows,
      { l: p.light, m: p.mid, d: p.dark, t: p.trunk },
      16,
      16
    );
    ctx.drawImage(sprite, ox, 0);
  } else if (terrain === 'lake') {
    const waterPalettes: Record<EcoTier, { base: string; mid: string; glint: string }> = {
      Clean: { base: '#1e5b94', mid: '#2673b8', glint: '#5bb4f2' },
      Hazy: { base: '#255c78', mid: '#32728b', glint: '#6ba8bd' },
      Polluted: { base: '#34585c', mid: '#456c6a', glint: '#7b998c' },
      Severe: { base: '#374832', mid: '#4a5d3d', glint: '#7c8b51' },
      Toxic: { base: '#1f2e1f', mid: '#314927', glint: '#84cc16' },
    };
    const wp = waterPalettes[ecoTier];
    ctx.fillStyle = wp.base;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = wp.mid;
    ctx.fillRect(1, (variant * 3 + 2) % 14, 5, 1);
    ctx.fillRect(8, (variant * 5 + 9) % 14, 6, 1);
    ctx.fillStyle = wp.glint;
    ctx.fillRect((variant * 4 + 3) % 12, (variant * 3 + 2) % 14, 2, 1);
    if (ecoTier === 'Toxic') {
      ctx.fillStyle = '#a3e635';
      ctx.fillRect((variant * 5 + 4) % 13, (variant * 7 + 5) % 13, 1, 1);
    }
  } else if (terrain === 'ore_coal' || terrain === 'ore_iron' || terrain === 'ore_gold') {
    const orePalettes = {
      ore_coal: { rock: '#4b5563', shadow: '#374151', ore: '#0f172a', shine: '#6b7280' },
      ore_iron: { rock: '#57534e', shadow: '#44403c', ore: '#c2410c', shine: '#f59e0b' },
      ore_gold: { rock: '#57534e', shadow: '#44403c', ore: '#eab308', shine: '#fef08a' },
    };
    const op = orePalettes[terrain];
    ctx.fillStyle = '#4a7740';
    ctx.fillRect(0, 0, 16, 16);
    const rows = [
      '................',
      '..ssssssssssss..',
      '.srrrrrrrrrrrrs.',
      '.srrooorrrrrros.',
      '.srroosrrrrroos.',
      '.srrrrrrrrrrrrs.',
      '.srrrrrooorrrrs.',
      '.srrrooossrrrrs.',
      '.srrrrrrrrrrrrs.',
      '.srrooorrrrrros.',
      '.srroosrrrrooss.',
      '.srrrrrrrrrrrrs.',
      '..ssssssssssss..',
      '...dddddddddd...',
      '................',
      '................',
    ];
    const sprite = buildCanvasFromMatrix(
      rows,
      { r: op.rock, s: op.shadow, d: '#2c3d28', o: op.ore },
      16,
      16
    );
    ctx.drawImage(sprite, 0, 0);
    ctx.fillStyle = op.shine;
    ctx.fillRect(5, 3, 1, 1);
    ctx.fillRect(9, 7, 1, 1);
    ctx.fillRect(4, 10, 1, 1);
  }

  cache.set(key, c);
  return c;
}

export function getPipeSprite(mask: number, isIntersection = false): HTMLCanvasElement {
  // mask bits: 1=N, 2=E, 4=S, 8=W
  const key = `pipe:${mask}:${isIntersection ? 'x' : 'n'}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const dark = '#1e293b';
  const body = isIntersection ? '#64748b' : '#5b6b80';
  const hi = '#94a3b8';
  const collar = isIntersection ? '#fbbf24' : '#cbd5e1';

  // Junction / hub
  ctx.fillStyle = dark;
  ctx.fillRect(4, 4, 8, 8);
  ctx.fillStyle = body;
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = hi;
  ctx.fillRect(6, 6, 4, 4);

  if (isIntersection) {
    // Reinforced 4-way intersection hub with brass corner bolts
    ctx.fillStyle = '#334155';
    ctx.fillRect(3, 3, 10, 10);
    ctx.fillStyle = body;
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(3, 3, 3, 3);
    ctx.fillRect(10, 3, 3, 3);
    ctx.fillRect(3, 10, 3, 3);
    ctx.fillRect(10, 10, 3, 3);
    ctx.fillStyle = collar;
    ctx.fillRect(4, 4, 1, 1);
    ctx.fillRect(11, 4, 1, 1);
    ctx.fillRect(4, 11, 1, 1);
    ctx.fillRect(11, 11, 1, 1);
  }

  if (mask & 1) {
    ctx.fillStyle = dark;
    ctx.fillRect(5, 0, 6, 5);
    ctx.fillStyle = body;
    ctx.fillRect(6, 0, 4, 5);
    ctx.fillStyle = hi;
    ctx.fillRect(7, 0, 2, 5);
    ctx.fillStyle = collar;
    ctx.fillRect(5, 1, 6, 1);
  }
  if (mask & 2) {
    ctx.fillStyle = dark;
    ctx.fillRect(11, 5, 5, 6);
    ctx.fillStyle = body;
    ctx.fillRect(11, 6, 5, 4);
    ctx.fillStyle = hi;
    ctx.fillRect(11, 7, 5, 2);
    ctx.fillStyle = collar;
    ctx.fillRect(14, 5, 1, 6);
  }
  if (mask & 4) {
    ctx.fillStyle = dark;
    ctx.fillRect(5, 11, 6, 5);
    ctx.fillStyle = body;
    ctx.fillRect(6, 11, 4, 5);
    ctx.fillStyle = hi;
    ctx.fillRect(7, 11, 2, 5);
    ctx.fillStyle = collar;
    ctx.fillRect(5, 14, 6, 1);
  }
  if (mask & 8) {
    ctx.fillStyle = dark;
    ctx.fillRect(0, 5, 5, 6);
    ctx.fillStyle = body;
    ctx.fillRect(0, 6, 5, 4);
    ctx.fillStyle = hi;
    ctx.fillRect(0, 7, 5, 2);
    ctx.fillStyle = collar;
    ctx.fillRect(1, 5, 1, 6);
  }

  cache.set(key, c);
  return c;
}

export function getDirectionalPipeSprite(
  arms: Direction[],
  outDir: Direction | null,
  showArrow: boolean,
  forced = false
): HTMLCanvasElement {
  const armsKey = [...arms].sort((a, b) => a - b).join('');
  const key = `dpipe:${armsKey}:${outDir ?? 'n'}:${showArrow ? (forced ? 'f' : 'a') : '0'}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const dark = '#1e293b';
  const body = '#5b6b80';
  const hi = '#94a3b8';
  const inCollar = '#cbd5e1';
  const outCollar = forced ? '#22d3ee' : '#fbbf24';

  // Center junction elbow/hub
  ctx.fillStyle = dark;
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = body;
  ctx.fillRect(6, 6, 4, 4);
  ctx.fillStyle = hi;
  ctx.fillRect(7, 7, 2, 2);

  const drawArm = (dir: Direction, isOut: boolean) => {
    const col = isOut ? outCollar : inCollar;
    if (dir === 0) {
      ctx.fillStyle = dark;
      ctx.fillRect(5, 0, 6, 6);
      ctx.fillStyle = body;
      ctx.fillRect(6, 0, 4, 6);
      ctx.fillStyle = hi;
      ctx.fillRect(7, 0, 2, 6);
      ctx.fillStyle = col;
      ctx.fillRect(5, 1, 6, 1);
    } else if (dir === 1) {
      ctx.fillStyle = dark;
      ctx.fillRect(10, 5, 6, 6);
      ctx.fillStyle = body;
      ctx.fillRect(10, 6, 6, 4);
      ctx.fillStyle = hi;
      ctx.fillRect(10, 7, 6, 2);
      ctx.fillStyle = col;
      ctx.fillRect(14, 5, 1, 6);
    } else if (dir === 2) {
      ctx.fillStyle = dark;
      ctx.fillRect(5, 10, 6, 6);
      ctx.fillStyle = body;
      ctx.fillRect(6, 10, 4, 6);
      ctx.fillStyle = hi;
      ctx.fillRect(7, 10, 2, 6);
      ctx.fillStyle = col;
      ctx.fillRect(5, 14, 6, 1);
    } else {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 5, 6, 6);
      ctx.fillStyle = body;
      ctx.fillRect(0, 6, 6, 4);
      ctx.fillStyle = hi;
      ctx.fillRect(0, 7, 6, 2);
      ctx.fillStyle = col;
      ctx.fillRect(1, 5, 1, 6);
    }
  };

  for (const arm of arms) {
    drawArm(arm, showArrow && outDir !== null && arm === outDir);
  }
  if (showArrow && outDir !== null && !arms.includes(outDir)) {
    drawArm(outDir, true);
  }

  cache.set(key, c);
  return c;
}

export function getJunctionPipeSprite(rotation: Direction): HTMLCanvasElement {
  const key = `jpipe:${rotation}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const dark = '#1e293b';
  const body = '#57687d';
  const hi = '#94a3b8';
  const collar = '#22d3ee';

  // Reinforced T-junction center hub
  ctx.fillStyle = dark;
  ctx.fillRect(4, 4, 8, 8);
  ctx.fillStyle = '#334155';
  ctx.fillRect(4, 4, 8, 8);
  ctx.fillStyle = body;
  ctx.fillRect(5, 5, 6, 6);

  const openDirs = getJunctionOpenDirs(rotation);
  for (const d of openDirs) {
    if (d === 0) {
      ctx.fillStyle = dark;
      ctx.fillRect(5, 0, 6, 5);
      ctx.fillStyle = body;
      ctx.fillRect(6, 0, 4, 5);
      ctx.fillStyle = hi;
      ctx.fillRect(7, 0, 2, 5);
      ctx.fillStyle = collar;
      ctx.fillRect(5, 1, 6, 1);
    } else if (d === 1) {
      ctx.fillStyle = dark;
      ctx.fillRect(11, 5, 5, 6);
      ctx.fillStyle = body;
      ctx.fillRect(11, 6, 5, 4);
      ctx.fillStyle = hi;
      ctx.fillRect(11, 7, 5, 2);
      ctx.fillStyle = collar;
      ctx.fillRect(14, 5, 1, 6);
    } else if (d === 2) {
      ctx.fillStyle = dark;
      ctx.fillRect(5, 11, 6, 5);
      ctx.fillStyle = body;
      ctx.fillRect(6, 11, 4, 5);
      ctx.fillStyle = hi;
      ctx.fillRect(7, 11, 2, 5);
      ctx.fillStyle = collar;
      ctx.fillRect(5, 14, 6, 1);
    } else {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 5, 5, 6);
      ctx.fillStyle = body;
      ctx.fillRect(0, 6, 5, 4);
      ctx.fillStyle = hi;
      ctx.fillRect(0, 7, 5, 2);
      ctx.fillStyle = collar;
      ctx.fillRect(1, 5, 1, 6);
    }
  }

  // Center T-glyph showing the 3 open arms cleanly
  ctx.fillStyle = collar;
  ctx.fillRect(7, 7, 2, 2);
  for (const d of openDirs) {
    if (d === 0) ctx.fillRect(7, 5, 2, 2);
    else if (d === 1) ctx.fillRect(9, 7, 2, 2);
    else if (d === 2) ctx.fillRect(7, 9, 2, 2);
    else ctx.fillRect(5, 7, 2, 2);
  }

  cache.set(key, c);
  return c;
}

export function getMachineSprite(
  type: MachineType,
  opts?: { oreKind?: 'coal' | 'iron' | 'gold'; active?: boolean }
): HTMLCanvasElement {
  const key = `machine:${type}:${opts?.oreKind ?? 'none'}:${opts?.active ? '1' : '0'}`;
  const existing = cache.get(key);
  if (existing) return existing;

  let c: HTMLCanvasElement;

  if (type === 'solar_panel') {
    // 32x32 (2x2 tiles)
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#334155';
    ctx.fillRect(2, 2, 28, 28);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(3, 3, 26, 24);
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        const bx = 5 + px * 12;
        const by = 5 + py * 11;
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(bx, by, 10, 9);
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(bx + 1, by + 1, 8, 2);
        ctx.fillRect(bx + 1, by + 5, 8, 2);
        ctx.fillStyle = '#93c5fd';
        ctx.fillRect(bx + 4, by, 1, 9);
      }
    }
    ctx.fillStyle = '#475569';
    ctx.fillRect(6, 27, 4, 3);
    ctx.fillRect(22, 27, 4, 3);
  } else if (type === 'wind_turbine') {
    // 32x32 (2x2 tiles)
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    // Concrete pad
    ctx.fillStyle = '#475569';
    ctx.fillRect(5, 22, 22, 7);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(7, 23, 18, 4);
    // Tower
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(14, 12, 4, 13);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(15, 12, 2, 13);
    // Nacelle hub
    ctx.fillStyle = '#64748b';
    ctx.fillRect(13, 10, 6, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(15, 11, 2, 2);
  } else if (type === 'power_pole') {
    const rows = [
      '................',
      '................',
      '..cc........cc..',
      '.dddddddddddddd.',
      '..ww...mm...ww..',
      '.......mm.......',
      '......dmmb......',
      '......dmmb......',
      '......dmmb......',
      '......dmmb......',
      '.....ddmmbb.....',
      '.....ddmmbb.....',
      '....dddddddd....',
      '...ssssssssss...',
      '................',
      '................',
    ];
    c = buildCanvasFromMatrix(
      rows,
      {
        c: '#f59e0b',
        d: '#475569',
        m: '#94a3b8',
        b: '#64748b',
        w: '#38bdf8',
        s: '#1e293b',
      },
      16,
      16
    );
  } else if (type === 'pipe') {
    const base = getDirectionalPipeSprite([3, 1], 1, true);
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ictx = c.getContext('2d')!;
    ictx.imageSmoothingEnabled = false;
    ictx.drawImage(base, 0, 0, 32, 32);
    const r = 7.6;
    ictx.save();
    ictx.translate(16, 16);
    ictx.beginPath();
    ictx.moveTo(r * 1.05, 0);
    ictx.lineTo(-r * 0.72, -r * 0.94);
    ictx.lineTo(-r * 0.34, 0);
    ictx.lineTo(-r * 0.72, r * 0.94);
    ictx.closePath();
    ictx.lineJoin = 'round';
    ictx.lineWidth = 2.6;
    ictx.strokeStyle = '#090d16';
    ictx.stroke();
    ictx.fillStyle = '#fde047';
    ictx.fill();
    ictx.restore();
  } else if (type === 'pipe_junction') {
    c = getJunctionPipeSprite(0);
  } else if (type === 'pipe_intersection') {
    c = getPipeSprite(15, true);
  } else if (type === 'discharge_pipe') {
    const rows = [
      '................',
      '..dddddddddddd..',
      '.dyyddddddddyyd.',
      '.dydbbbbbbbbdyd.',
      '.ddbbssssssbbdd.',
      'wwwbsddddddsbdd.',
      'wwwbsddddddsbdd.',
      'wwwbsddddddsbdd.',
      'wwwbsddddddsbdd.',
      'wwwbsddddddsbdd.',
      'wwwbsddddddsbdd.',
      '.ddbbssssssbbdd.',
      '.dydbbbbbbbbdyd.',
      '.dyyddddddddyyd.',
      '..dddddddddddd..',
      '................',
    ];
    c = buildCanvasFromMatrix(
      rows,
      {
        d: '#1e293b',
        y: '#f59e0b',
        b: '#475569',
        s: '#0f172a',
        w: '#38bdf8',
      },
      16,
      16
    );
  } else if (type === 'coal_drill' || type === 'iron_drill') {
    const accent = type === 'iron_drill' ? '#f97316' : '#334155';
    const body = type === 'iron_drill' ? '#64748b' : '#475569';
    const rows = [
      '................',
      '..dddddddddddd..',
      '.dmmmmmmmmmmmmd.',
      '.dmyymmmmmmyymd.',
      '.dmmmaaaaaammmd.',
      '.dmmddddddddmmd.',
      '.dmddccccccddmd.',
      '.dmddccccccddmd.',
      '.dmmddccccddmmd.',
      '.dmmmddccddmmmd.',
      '.dmmmmddddmmmmd.',
      '.dyyymmmmmmyyyd.',
      '.dddddddddddddd.',
      '..ssssssssssss..',
      '................',
      '................',
    ];
    c = buildCanvasFromMatrix(
      rows,
      {
        d: '#334155',
        m: body,
        y: type === 'iron_drill' ? '#f97316' : '#f59e0b',
        a: accent,
        c: '#e2e8f0',
        s: '#1e293b',
      },
      16,
      16
    );
  } else if (type === 'water_pump') {
    const rows = [
      '................',
      '..bbbbbbbbbbbb..',
      '.bwwwwwwwwwwwwb.',
      '.bwddddddddddwb.',
      '.bwdccccccccdwb.',
      '.bwdcbbbbbbcdwb.',
      '.bwdcbllllbcdwb.',
      '.bwdcbllllbcdwb.',
      '.bwdcbbbbbbcdwb.',
      '.bwdccccccccdwb.',
      '.bwddddddddddwb.',
      '.bwwwwwwwwwwwwb.',
      '..bbbbbbbbbbbb..',
      '...ssssssssss...',
      '................',
      '................',
    ];
    c = buildCanvasFromMatrix(
      rows,
      {
        b: '#0369a1',
        w: '#38bdf8',
        d: '#1e293b',
        c: '#94a3b8',
        l: '#7dd3fc',
        s: '#0f172a',
      },
      16,
      16
    );
  } else if (type === 'dig_site') {
    // 32x32 (2x2 tiles) Excavation pit with East output chute at (1,0)
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    // Timber retaining frame
    ctx.fillStyle = '#451a03';
    ctx.fillRect(1, 1, 30, 30);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(2, 2, 28, 28);
    // Rich soil pit
    ctx.fillStyle = '#3f1d0b';
    ctx.fillRect(4, 4, 24, 24);
    ctx.fillStyle = '#5c2d12';
    ctx.fillRect(6, 6, 20, 20);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(8, 9, 6, 5);
    ctx.fillRect(17, 16, 7, 6);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(10, 18, 4, 4);
    ctx.fillRect(18, 8, 5, 4);
    // Conveyor chute to top-right East port (lx:1, ly:0)
    ctx.fillStyle = '#475569';
    ctx.fillRect(18, 4, 12, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(19, 5, 10, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(29, 5, 3, 6);
  } else if (type === 'trommel') {
    // 48x16 (3x1 tiles) Rotary Trommel Washer
    c = document.createElement('canvas');
    c.width = 48;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    // Steel frame
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 1, 46, 14);
    ctx.fillStyle = '#334155';
    ctx.fillRect(2, 2, 44, 12);
    // Left tile (0..15): 2 input flanges (West & South)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 5, 3, 6);
    ctx.fillRect(5, 13, 6, 3);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(3, 3, 11, 10);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(5, 5, 7, 6);
    // Middle tile (16..31): Rotary perforated drum + N(Dirt)/S(Waste H2O) chutes
    ctx.fillStyle = '#a16207'; // North Dirt chute
    ctx.fillRect(21, 0, 6, 3);
    ctx.fillStyle = '#2dd4bf'; // South Recycled H2O chute
    ctx.fillRect(21, 13, 6, 3);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(16, 3, 16, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(17, 4, 14, 8);
    ctx.fillStyle = '#334155';
    for (let dx = 19; dx <= 29; dx += 3) {
      ctx.fillRect(dx, 5, 1, 6);
    }
    // Right tile (32..47): Gold sluice pan + East Gold Out spout
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(34, 3, 11, 10);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(36, 5, 7, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(45, 5, 3, 6);
  } else if (type === 'boiler') {
    // 32x16 (2x1 tiles) Coal-Fired Steam Boiler
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 1, 30, 14);
    ctx.fillStyle = '#475569';
    ctx.fillRect(2, 2, 28, 12);
    // Left bay intake flanges (West & South — 2 inputs)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 5, 3, 6);
    ctx.fillRect(5, 13, 6, 3);
    // Firebox chamber
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(4, 3, 10, 10);
    ctx.fillStyle = opts?.active ? '#f97316' : '#451a03';
    ctx.fillRect(5, 5, 8, 6);
    // Pressurized Steam tank (right bay)
    ctx.fillStyle = '#b45309';
    ctx.fillRect(15, 3, 13, 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(16, 4, 11, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(18, 5, 7, 2);
    // Steam outlet spout (East)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(29, 5, 3, 6);
    // Smokestack
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(9, 0, 3, 3);
  } else if (type === 'steam_turbine') {
    // 32x32 (2x2 tiles) High-Pressure Steam Turbine
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 1, 30, 30);
    ctx.fillStyle = '#334155';
    ctx.fillRect(2, 2, 28, 28);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(3, 3, 26, 26);
    // Top-left West Steam Intake Flange (lx:0, ly:0, dir:3)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 5, 3, 6);
    // Top-right East Recycled Water Outlet (lx:1, ly:0, dir:1)
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(29, 5, 3, 6);
    // Copper turbine barrel
    ctx.fillStyle = '#92400e';
    ctx.fillRect(5, 6, 12, 20);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(6, 7, 10, 18);
    // Dynamo generator coils (right half)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(18, 6, 10, 20);
    ctx.fillStyle = opts?.active ? '#38bdf8' : '#475569';
    ctx.fillRect(20, 8, 6, 16);
    ctx.fillStyle = opts?.active ? '#fef08a' : '#94a3b8';
    ctx.fillRect(22, 10, 2, 12);
  } else if (type === 'ore_smelter') {
    // 32x16 (2x1 tiles)
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    // Base chassis
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(1, 1, 30, 14);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(2, 2, 28, 12);
    // 3 clear intake flanges on left bay (West, North, South)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 5, 3, 6); // West intake
    ctx.fillRect(5, 0, 6, 3); // North intake
    ctx.fillRect(5, 13, 6, 3); // South intake
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 6, 2, 4);
    ctx.fillRect(6, 1, 4, 2);
    ctx.fillRect(6, 13, 4, 2);
    // Input manifold chamber on left tile
    ctx.fillStyle = '#475569';
    ctx.fillRect(3, 3, 11, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(4, 4, 9, 8);
    // Furnace chamber on right tile
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 3, 12, 10);
    ctx.fillStyle = opts?.active ? '#f97316' : '#7c2d12';
    ctx.fillRect(17, 4, 10, 8);
    ctx.fillStyle = opts?.active ? '#fde047' : '#9a3412';
    ctx.fillRect(19, 5, 6, 6);
    // Molten outlet spout on East
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(29, 5, 3, 6);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(29, 6, 2, 4);
    // Chimneys
    ctx.fillStyle = '#334155';
    ctx.fillRect(18, 0, 3, 3);
    ctx.fillRect(23, 0, 3, 3);
  } else if (type === 'molder') {
    // 32x16 (2x1 tiles) Industrial Molder
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(1, 1, 30, 14);
    ctx.fillStyle = '#475569';
    ctx.fillRect(2, 2, 28, 12);
    // Intake flange (left) & output flange (right)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 5, 3, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(29, 5, 3, 6);
    // Hydraulic mold press head (left)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(4, 3, 10, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(5, 4, 8, 2);
    ctx.fillStyle = opts?.active ? '#fb923c' : '#334155';
    ctx.fillRect(6, 7, 6, 4);
    // Casting ejection bed (right)
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, 4, 12, 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(18, 6, 8, 4);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(20, 7, 4, 2);
  } else if (type === 'scrubber') {
    // 32x32 (2x2 tiles) Air Scrubber
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    // Outer industrial base
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 1, 30, 30);
    ctx.fillStyle = '#334155';
    ctx.fillRect(2, 2, 28, 28);
    ctx.fillStyle = '#475569';
    ctx.fillRect(3, 3, 26, 26);

    // Top-left West Water Intake Flange (matches lx:0, ly:0, dir:3)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 5, 3, 6);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, 6, 2, 4);

    // Water reservoir column on left bay
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(4, 5, 7, 22);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(5, 6, 5, 20);
    ctx.fillStyle = opts?.active ? '#38bdf8' : '#0284c7';
    ctx.fillRect(6, 8, 3, 16);

    // Eco-filter louver slats (top & bottom right)
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(13, 4, 15, 4);
    ctx.fillRect(13, 24, 15, 4);
    ctx.fillStyle = opts?.active ? '#10b981' : '#059669';
    ctx.fillRect(14, 5, 3, 2);
    ctx.fillRect(19, 5, 3, 2);
    ctx.fillRect(24, 5, 3, 2);
    ctx.fillRect(14, 25, 3, 2);
    ctx.fillRect(19, 25, 3, 2);
    ctx.fillRect(24, 25, 3, 2);

    // Circular turbine chamber in center-right
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(13, 9, 14, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 10, 12, 12);
    ctx.fillStyle = opts?.active ? '#34d399' : '#64748b';
    ctx.fillRect(19, 15, 2, 2);
  } else {
    // truck_depot 32x16 (2x1 tiles)
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(1, 1, 30, 14);
    // Cargo dock left
    ctx.fillStyle = '#b45309';
    ctx.fillRect(2, 2, 12, 12);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(3, 3, 2, 2);
    ctx.fillRect(7, 3, 2, 2);
    ctx.fillRect(11, 3, 2, 2);
    // Asphalt loading bay right
    ctx.fillStyle = '#334155';
    ctx.fillRect(15, 2, 15, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(16, 4, 13, 8);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(18, 7, 3, 1);
    ctx.fillRect(24, 7, 3, 1);
  }

  cache.set(key, c);
  return c;
}

export function getTruckSprite(): HTMLCanvasElement {
  const key = 'entity:truck';
  const existing = cache.get(key);
  if (existing) return existing;
  const rows = [
    '................',
    '................',
    '................',
    '..ccccccccbbbb..',
    '.cggggggggbbbwb.',
    '.cggggggggbbbwb.',
    '.cggggggggbbbbb.',
    '.cccccccccccccc.',
    '..ww........ww..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ];
  const c = buildCanvasFromMatrix(
    rows,
    { c: '#e2e8f0', g: '#94a3b8', b: '#f59e0b', w: '#38bdf8' },
    16,
    16
  );
  cache.set(key, c);
  return c;
}

const iconUrlCache = new Map<MachineType, string>();

export function getMachineIconUrl(type: MachineType): string {
  const cached = iconUrlCache.get(type);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const sprite = getMachineSprite(type, { active: true });
  const scaled = document.createElement('canvas');
  scaled.width = 40;
  scaled.height = 40;
  const ctx = scaled.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const aspect = sprite.width / sprite.height;
  if (aspect > 1) {
    const h = Math.round(36 / aspect);
    ctx.drawImage(sprite, 2, Math.round((40 - h) / 2), 36, h);
  } else {
    ctx.drawImage(sprite, 4, 4, 32, 32);
  }
  const url = scaled.toDataURL();
  iconUrlCache.set(type, url);
  return url;
}
