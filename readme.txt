================================================================================
SMOG INC.
Top-Down Pixel-Art Industrial & Environmental Factory Simulation
================================================================================

BRIEF SUMMARY
-------------
SMOG INC. is a top-down 32x32 grid-based pixel-art factory management game built
with React, TypeScript, Tailwind CSS, and HTML5 Canvas. You build automated
resource chains inside a forested valley with a freshwater lake—extracting
ores, pumping water, smelting and pressing metal bars, wiring manual power
grids, and shipping batches by truck—while keeping industrial smog under
control before pollution cripples nature and machine efficiency.

GAME DESCRIPTION
----------------
- Map & Environment:
  A 32x32 valley bordered by protected forest tiles, containing Coal, Iron, and
  Gold ore veins plus a freshwater lake with buildable shore tiles.
- Resource & Production Chains:
  1. Coal: 1x1 Ore Drill -> Pipes -> 2x1 Truck Depot (10 Coins, 4 XP each).
  2. Iron & Gold: Ore + Water (+ optional Coal speed boost) -> 2x1 Ore Smelter
     (3 inputs on the left bay: Top/Back/Bottom, 1 output) -> 2x1 Press Bar ->
     2x1 Truck Depot. Gold ore veins unlock at 400 XP.
  3. Truck Shipping: Truck Depots accept Coal, Iron Bars, and Gold Bars and
     dispatch a truck to sell cargo once 10 items are collected.
- Pipes & Logistics:
  - Pipe (1x1): Holds up to 5 items of 1 resource type. Normal pipes carrying
    different item types do not connect to each other.
  - Intersection Pipe (1x1): 4-way cross junction for splitting lines.
  - Pipe Tool (P): Click a pipe to cycle forced flow (Auto/N/E/S/W) or drag
    across adjacent tiles to set flow direction.
- Manual Power Grid:
  - Power sources: Solar Panel (2x2, +30W) and Wind Turbine (2x2, +65W, 240 XP).
  - Power Pole (1x1): Up to 6 cable links; every consumer machine has 1 power
    input. Hover or place any generator or pole to view its 6.5-tile radius.
- Pollution & Air Scrubbing:
  - Crossing 25%, 50%, 75%, and 100% smog triggers visual environmental decay
    and drops factory efficiency (85%, 70%, 55%, and 40%).
  - Air Scrubber (2x2, 120 XP): Consumes Water and 55W of power to actively
    scrub smog from the valley.
- Inventory & Refunds:
  - Demolishing machines stores them in Inventory (max 20; 0 refund when full)
    for free placement later. Demolishing Pipes refunds 100% Coins.

CONTROLS & HOTKEYS
------------------
  I or Esc         Inspect tool / clear active selection
  C                Wire Cable tool (drag between power nodes, max 6.5 tiles)
  P                Pipe Redirect tool (click or drag to set flow direction)
  R                Rotate machine orientation (90 degrees)
  X                Demolish / store machine in Inventory
  WASD / Arrows    Pan camera around the map
  Drag Grass       Pan camera in Inspect mode (or Right-Drag / Space+Drag)
  Mouse Wheel      Zoom map in / out (55% - 250%)
  + / -            Zoom map in / out via keyboard (or use bottom-right slider)

HOW TO SETUP AND RUN THE GAME
-----------------------------
Prerequisites:
  - Node.js (v18 or newer recommended) and npm

1. Install dependencies:
   npm install

2. Start the development server:
   npm run dev

   The app runs on port 3000:
   http://localhost:3000

3. Optional verification & production build commands:
   - Type-check:        npm run lint
   - Production build:  npm run build
   - Preview build:     npm run preview

Save Data:
  Factory progress auto-saves every 3 seconds to browser localStorage under the
  key "smog_inc_save_v2".
================================================================================
