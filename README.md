# Singara Chennai — City Non-Sleeps

An interactive, geographically oriented 3D React Three Fiber glass-globe diorama of **Chennai** (North ↑), moving in real time from Park Town and the Bay of Bengal coast to Kathipara, Guindy, OMR, and Tambaram.

[![Singara Chennai — City Non-Sleeps Cover](./cover-image-2027.png)](https://youtu.be/RJsDi3HibVo)

**Demo Video:** https://youtu.be/RJsDi3HibVo

## Key Features

### 15 Interactive Landmarks & Districts
Filter by category (**Heritage**, **Commerce**, **Coast & Parks**, **Transit Hubs**, **Tech Corridor**), fly smoothly to any pin, or open its real-world location in Google Maps:
1. **Kapaleeshwarar Temple** — Mylapore · East
2. **Marina Beach & Lighthouse** — Marina · East Coast (with rotating night/storm beacon)
3. **T. Nagar Bazaar** — T. Nagar · Central-West
4. **Guindy National Park** — Guindy · South-Central
5. **Kathipara Junction** — Guindy · South-West
6. **Express Avenue & Anna Salai** — Royapettah · Central
7. **TIDEL Park & OMR Tech Hub** — Taramani / OMR · South-East
8. **Chennai Central Station** — Park Town · North
9. **Tambaram Airport** — Tambaram · South-West
10. **Ripon Building** — Park Town · North
11. **Semmozhi Poonga** — Nungambakkam · Central
12. **Napier Bridge** — Marina · Cooum Mouth
13. **Chepauk Stadium** — Triplicane · Chepauk
14. **Santhome Basilica** — Santhome · East Coast
15. **LIC Building** — Anna Salai · Mount Road

### Real-Time Multi-Modal City Simulation
- **Road Traffic (94 Vehicles):** Auto-rickshaws, sedans, hatchbacks, and MTC city buses navigating a graph with Indian left-hand traffic lanes, Kathipara roundabout flow, and headway spacing.
- **Rail & Elevated Metro:** Park Town express train stopping at Chennai Central between tunnel portals, plus curved **CMRL Blue & Green Line** elevated metro viaducts and trains.
- **Aviation & Coastline:** Flights climbing/descending from Tambaram Airport, Marina Beach waves, food stalls, a bobbing catamaran on the Bay of Bengal, and circling birds.
- **Pedestrians (340):** Walking loops across Marina Promenade, Elliot's Beach, Semmozhi Poonga, T. Nagar, Mylapore, Guindy National Park, TIDEL Park, and Chennai Central.

### Atmosphere, Time & Weather
- **24-Hour Sun/Moon Cycle:** Smooth sky, fog, sun/moon arcs, and emissive building/vehicle transitions across **Dawn**, **Morning**, **Midday**, **Afternoon**, **Golden Hour**, **Dusk**, and **Night**.
- **Time Modes:** Scrub manually, jump via presets, run **Auto Cycle**, or sync to **Live Chennai IST (UTC+5:30)**.
- **Chennai Monsoon Mode:** 1,400 instanced wind-tilted rain streaks, 90 expanding water ripples across the Cooum, Adyar, Bay of Bengal, and Guindy pond, glossy wet roads, storm clouds, and occasional sheet lightning.
- **Post-Processing:** Built-in Three.js `EffectComposer` with **Night Bloom** (`UnrealBloomPass`) and **Miniature Tilt-Shift** (`ShaderPass`) plus MSAA `HalfFloatType` render targets.

### Glass Globe & Spatial Soundscape
- **Glass Globe (`G`):** Toggle the encased miniature globe presentation on/off.
- **Procedural Spatial Audio (`U`):** Camera-position-aware Web Audio soundscape (`src/audio/chennaiSoundscape.ts`) blending Bay of Bengal waves, Park Town rail rumble, Mylapore temple bells, and city traffic hum.

---

## Controls & Keyboard Shortcuts

| Input | Action |
| --- | --- |
| **Drag / Scroll** | Orbit & zoom camera |
| **WASD / Arrow Keys** | Roam across the city |
| **Click** | Inspect landmarks, vehicles, metros, train, or planes |
| **`F`** | Ride along (follow) selected or random vehicle/plane |
| **`G`** | Toggle Glass Globe |
| **`U`** | Toggle Spatial Ambient Audio |
| **`N`** | Toggle Day / Night |
| **`M`** | Toggle Chennai Monsoon rain |
| **`T`** | Toggle Miniature Tilt-Shift |
| **`R`** | Reset to Globe overview |
| **`1–9`** | Fly directly to landmark #1–9 |
| **`Esc`** | Close active panel / Stop following |

---

## Getting Started

```bash
npm install
npm run dev
```

### Scripts
- `npm run dev` — Start Vite development server (port `5173`)
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run build` — Build production bundle to `dist/`
- `npm run preview` — Preview production build locally

---

## Tech Stack
- **React 18** + **TypeScript 5** + **Vite 5**
- **Three.js** + **@react-three/fiber** + **@react-three/drei**
- Procedural Web Audio API & Three.js JSM Post-Processing (`EffectComposer`, `UnrealBloomPass`, `ShaderPass`, `OutputPass`)

## Project Structure

```text
src/
├── App.tsx                  # Root state, keyboard shortcuts, Canvas & HUD wiring
├── types.ts                 # Shared domain types
├── style.css                # Editorial HUD, Day/Night themes, welcome & popovers
├── audio/
│   └── chennaiSoundscape.ts # Procedural Web Audio synthesizer
├── components/
│   └── HudOverlay.tsx       # Projected pins, nav, How-To slide, Atmosphere & inspector
├── data/
│   └── chennaiLayout.ts     # Landmarks, road graph, bridges, viaducts, trees, paths
└── scene/
    ├── BirdsAndWires.tsx    # Circling birds & overhead details
    ├── CameraRig.tsx        # OrbitControls, WASD pan, flyTo & follow modes
    ├── ChennaiLandmarks.tsx # Architectural landmark models & instanced foliage
    ├── CityDiorama.tsx      # Diorama slab, rivers, bridges, viaducts, clouds
    ├── CityGlobe.tsx        # Glass globe shell & base
    ├── InkPrimitives.tsx    # Ink-outlined Box/Cylinder/Cone helpers
    ├── LightingRig.tsx      # 24h keyframe sun/moon/monsoon lighting & IST sync
    ├── MonsoonWeather.tsx   # Instanced rain streaks & river/ocean ripples
    ├── OceanWaves.tsx       # Animated coastal surf waves
    ├── PinProjector.tsx     # 3D-to-2D landmark pin projection
    ├── PostProcessingRig.tsx# Night Bloom & separable Tilt-Shift passes
    ├── SkyDome.tsx          # Atmospheric sky backdrop
    ├── SpatialAudioRig.tsx  # Connects camera/state to spatial audio engine
    ├── TrafficSimulation.tsx# Vehicles, CMRL metros, Express train, planes, pedestrians
    └── materials.ts         # Shared palettes, window textures & reactive materials
```

## Author
`karthikeyan`
