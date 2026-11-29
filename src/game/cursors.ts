import { ToolMode } from './types';

function pointerCursor(fill: string, stroke: string, fallback: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 21 L8 16 L11.5 23.5 L14.5 22 L11 14.5 L18 14.5 Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 2, ${fallback}`;
}

// Inspect: Clean white pointer
export const INSPECT_CURSOR = pointerCursor('#ffffff', '#0f172a', 'default');

// Pipe Tool: Clean blue pointer
const PIPE_CURSOR = pointerCursor('#38bdf8', '#0f172a', 'pointer');

// Wire Cable: Clean yellow pointer
const WIRE_CURSOR = pointerCursor('#facc15', '#0f172a', 'crosshair');

// Demolish: Clean red pointer
const DEMOLISH_CURSOR = pointerCursor('#ef4444', '#0f172a', 'not-allowed');

// Build placement: Crisp amber engineering reticle
const BUILD_CURSOR = (() => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M14 2 V9 M14 19 V26 M2 14 H9 M19 14 H26" stroke="#0f172a" stroke-width="3.6" stroke-linecap="round"/><path d="M14 2 V9 M14 19 V26 M2 14 H9 M19 14 H26" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round"/><circle cx="14" cy="14" r="2.2" fill="#fbbf24" stroke="#0f172a" stroke-width="1.2"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 14 14, crosshair`;
})();

export function getCanvasCursor(toolMode: ToolMode, isPanning = false): string {
  if (isPanning) return 'grabbing';
  switch (toolMode.kind) {
    case 'select':
      return INSPECT_CURSOR;
    case 'pipe_redirect':
      return PIPE_CURSOR;
    case 'wire':
      return WIRE_CURSOR;
    case 'demolish':
      return DEMOLISH_CURSOR;
    case 'build':
      return BUILD_CURSOR;
  }
}
