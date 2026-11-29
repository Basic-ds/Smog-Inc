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
  A 32x32 valley bordered by protected forest tiles, containing Coal and Iron
  ore veins plus a freshwater lake with buildable shore tiles. (Natural Gold
  veins were removed—Gold is now recovered from Rich Soil via Dig Sites and
  Trommels!)
- Resource & Production Chains:
  1. Coal: 1x1 Coal Drill (30c) -> Pipes -> 2x1 Truck Depot (10c, 2 XP each).
  2. Iron Molding: 1x1 Iron Drill (50c) + Water + Coal ->
     2x1 Ore Smelter -> 2x1 Industrial Molder -> 2x1 Truck Depot.
     Industrial Molder casts Liquid Iron into:
     - Iron Bolt (1 Liquid -> 2 Bolts, 8c each)
     - Iron Bar (1 Liquid -> 1 Bar, 38c each)
     - Iron Plate (2 Liquid -> 1 Plate, 18c each)
     Liquid Gold always molds into Gold Bars (1 Liquid -> 1 Bar, 95c each).
  3. Alluvial Gold Washing (160 XP): 2x2 Dig Site (grass only, 0W) -> Rich Soil
     -> 3x1 Trommel (2 inputs: Rich Soil + Water, -45W) -> Raw Gold + Dirt
     + Recycled Water. Waste (Dirt & Recycled Water) must be dumped via 1x1
     Discharge Pipes or the Trommel halts production!
  4. Steam Power (40 XP): 2x1 Boiler (2 inputs, 0W, Water + Coal -> High-Pressure
     Steam + smog) -> 2x2 Steam Turbine (+110W power + Recycled Water waste).
  5. Truck Shipping: Truck Depots sell Coal, Iron Bolts, Iron Plates, Iron
     Bars, and Gold Bars in batches of 10 once collected.
- Pipes & Logistics:
  - Pipe (1x1): Auto-routing conduit holding up to 5 items of 1 resource type
    and limited to 1 connection (max 1 input & 1 output path). Direction arrows
    appear only on inputs, outputs, corners/turns, and forced redirects.
  - Junction Pipe (1x1, 5c): Rotatable 3-way T-junction (1 item type) that
    merges 2 inputs into 1 output or splits 1 input equally into 2 outputs.
  - Intersection Pipe (1x1, 5c): Straight-through cross junction transferring
    items strictly vertically (N/S) or horizontally (E/W) for both same and
    different item types.
  - Discharge Pipe (1x1, 15c): Rotatable 1-input ground drain (press R) that
    safely dumps Water, Recycled Water, or Dirt with zero pollution impact.
  - Pipe Tool (P): Click a Pipe to cycle flow (Auto/N/E/S/W), drag toward a
    neighbor to redirect it, or click a Junction Pipe to rotate.
- Manual Power Grid:
  - Power sources: Solar Panel (2x2, +30W), Steam Turbine (2x2, +110W, 40 XP),
    and Wind Turbine (2x2, 90c, +65W, 240 XP).
  - Power allocates according to each connected machine's wattage need first
    (scaled down proportionally under shortage), and any extra surplus power is
    shared equally. Machines display power and input on separate lines (green
    when sufficient, red when short).
  - Power Pole (1x1): Up to 6 cable links. Hovering a Power Pole clearly shows
    other power nodes' wire radii. Drag Wire Cable between already-connected
    machines to remove the cable.
- QoL & Pollution Scrubbing:
  - Hover over any placed machine on the map to see its live status, input,
    output, power usage, pollution, and stored buffers (automatically closes any
    previously opened machine Inspector).
  - Distinct colored pointers mark Inspect (white), Pipe Tool (blue), Wire
    Cable (yellow), and Demolish (red). Pipe Junctions show overlapping
    resource-colored cross indicators (Blue/Red on hover).
  - Open Menu to pause all game activity and browse Tutorial, Hotkey,
    Machinery & Guide, Resume, or Restart. Scroll the bottom hotbar via its
    custom slider bar or mouse wheel.
  - Crossing 25%, 50%, 75%, and 100% smog drops factory efficiency (85%, 70%,
    55%, 40%). Air Scrubber (2x2, 120 XP) consumes Water and 65W (-0.80 smog/s).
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
