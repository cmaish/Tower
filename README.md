# IRON PERIMETER — Viridium Front

A 3D real-time tower defence game in the spirit of late-90s military RTS classics:
a sidebar build menu with rendered cameos, a power grid, glowing alien crystal
fields, cliffs and rivers, an EVA-style announcer, and enemy columns that shoot
back at your defences. It installs and runs offline as a Progressive Web App.

Everything is generated at runtime: every model, texture, particle sprite,
sound effect and music track is procedural. The repository contains no image or
audio assets apart from the app icons.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build + service worker in dist/
npm run preview    # serve the production build
```

Open the URL, choose **Campaign**, pick an operation and difficulty, and hold
the line.

## Features

**Rendering (three.js / WebGL2)**
- HDR pipeline: N8AO ambient occlusion, Unreal bloom, ACES filmic tone mapping,
  a cinematic grade pass (vignette, chromatic aberration, film grain, damage
  pulse, flashes), SMAA or FXAA.
- Image-based lighting from a procedural sky, soft PCF sun shadows, fog, and
  moving cloud shadows.
- A heightfield terrain with a custom splat shader: dirt roads with tyre ruts,
  rock strata on cliffs, wet shorelines, glowing crystal blight veins, and the
  placement grid and range rings drawn directly into the ground.
- Water with depth-based colour, shore foam and caustics, or frozen ice on the
  arctic map.
- Hard-surface models with per-vertex PBR properties and triplanar panel and
  grime detail, so each vehicle hull renders in a single draw call.
- Instanced animated infantry, grass with wind sway, trees, rocks and crystals.
- Atmosphere: height fog pooling in valleys, per-map weather (pollen motes,
  snowfall, fireflies, drifting spores), leaf-card foliage, vehicle track
  marks, rim lighting, and animated route chevrons.
- Night lighting: pooled real spotlights follow the camera across dozens of
  street lamps, floodlight masts and HQ floods, and the nearest ones cast
  shadows. There are volumetric light cones in the haze, bulb halos with lens
  streaks, flickering sodium lamps with moths, and vehicle headlight beams,
  halos and ground pools.
- Destruction: volumetric fireballs, lingering ground fires, water splashes,
  trees that burn and topple in blasts, and scorching on damaged structures.
- An opening flyover along the enemy route, and a victory orbit.
- GPU-instanced particles (fire, smoke, sparks, dust and shockwaves),
  camera-facing beams, lightning arcs and tracers, scorch decals, bouncing
  debris and pooled dynamic lights.
- Adaptive resolution and four quality presets (Low, Medium, High and Ultra).

**Gameplay**
- Seven defences: Vulcan Nest, Bulwark Cannon, Hydra SAM, Inferno Projector,
  Thumper Howitzer, Arc Coil (chain lightning) and Lance Spire (piercing
  beam). Each upgrades twice, and at max level branches into one of two
  specialisations with its own model and weapon: Flak Battery, Railgun, Swarm
  Battery, Napalm Mortar, Cluster Shells, EMP Coil or Prism Splitter (or the
  classic heavy branch).
- Support structures: Power Plant, Viridium Extractor (income from crystal
  fields) and Orbital Uplink.
- A power grid. When demand exceeds supply, every tower fires at half rate and
  the energy weapons shut down.
- Veterancy: towers rank up to Veteran and then Elite through kills. Elite
  towers repair themselves.
- Twenty-five enemy types, including APCs that release infantry when
  destroyed, cloaked stealth tanks, assault walkers, drones and gunships,
  Mender repair crawlers, Aegis shield projectors and Mortar crawlers that
  shell your towers from long range. Act II adds Choir Jammers that slow
  nearby towers, Viper Sappers that blow themselves up against your defences,
  Mole Borers that tunnel out of reach, Locust Carriers that launch drones,
  and Brood Crawlers that split into Broodlings.
- Five bosses: the Behemoth Crawler; the Colossus Siege Walker, whose stomp
  knocks towers offline; the Dreadnought Airship, which only anti-air can hit;
  the Brood Matriarch, which regenerates, burrows and spawns broods; and the
  Herald, a shielded mobile reactor that pulses EMP and overloads as it dies.
- Enemies fire back at your structures. You can repair, sell, upgrade, and set
  each tower's targeting priority (first, last, strongest or closest).
- Three support powers: a carpet-bombing airstrike, Armoured Support (a
  dropship delivers friendly tanks that fight up the road), and an orbital
  strike that requires the Uplink.
- An eight-operation campaign in two acts with a continuous story: briefings
  from named officers, mission debriefs, and an ending. Act I covers a
  temperate valley at dusk, an arctic pass, a lamp-lit depot at night and a
  toxic crystal wasteland with electrical storms. Act II covers a volcanic rift
  with lava rivers, a desert mesa, a monsoon-flooded delta and the crimson
  Thornfire Spire.
- Act II operations change the rules. In the Cinder Rift, Choir static jams
  Arc Coils and Lance Spires. The Red Mesa has no Viridium and no orbital
  support. In the Drowned Delta you command a volunteer militia with no heavy
  weapons but veteran crews and better salvage. At Thornfire, airstrikes are
  grounded.
- **Act III: Tidebreak**, four more operations set twenty years later and
  fought at sea. You command Perimeter Maritime Command with a new arsenal:
  Coilgun Turrets, Torpedo Batteries (the only weapon that can hit a
  submerged submarine), Harpoon Launchers, Plasma Mortars, Storm Pylons whose
  lightning chains further across water, Pulse Lasers and Rail Batteries, plus
  Fusion Reactors and shoreline Tidal Generators. The Black Tide navy sails up
  carved sea lanes: Razor Skiffs, Gunboats, Surge Hovercraft, Mudcrab
  Walkers that wade ashore, diving Riptide Submarines, Assault Barges that
  release hovercraft, and Corsair Frigates. Its bosses are the Tidebreaker
  Battleship, the Maelstrom Hover Fortress and the Leviathan. Act III
  unlocks after Thornfire Spire.
- **Act IV: The Long Retreat.** The Choir wakes inside every crewless war
  machine left on the planet, and the Perimeter falls back through four
  earlier battlefields: Saltwater Gate, the Drowned Delta, Frostline Pass
  and Ashfall Valley. Each starts with its old defences still standing but
  failing (damaged, unpowered, obsolete or facing the wrong way), and the
  enemy now also breaks through on new routes, in overwhelming numbers.
  Obsolete towers cannot be upgraded; repair them, keep them firing, or sell
  them for salvage. The act ends with Sato's first Silencers: aura towers
  that slow every machine in their field, make it take more damage, and
  switch off its shields, repairs, jamming and cloaking.
- **Act V: The Silence Engine.** Four new maps whose refineries, drills,
  tidal turbines and reactors are already running, so credits pour in, against
  relentless attacks with almost no gap between waves and bosses arriving
  together, ending at the Choir's Heart. The Requiem Cannon, rebuilt from a
  Herald core, fires a slow beam that also strips a share of its target's
  maximum armour.
- The story runs as one arc: Viridium crystal itself sings, and that song,
  the Choir, used first the Crimson Legion and then the Black Tide as its
  instruments before waking on its own.
- Research: a TECH tab sells six per-operation projects: Armour Plating,
  Targeting Optics, Rapid Loaders, Improved Munitions, Field Engineers and
  Veteran Crews. All six are on offer from Operation 4.
- Mk IV Overdrive: from Act II, every specialised tower can take a fourth
  upgrade.
- Three difficulties, endless mode, stars for each operation, and saved
  progress.
- High ground grants +15% range. Calling a wave early pays bonus credits, and
  a wave with no breaches pays a perimeter-held bonus.
- Elite enemy variants (gold-rimmed, tougher, richer bounty) appear in later
  waves.

**Phones and tablets**
- A compact landscape layout for screens down to 568×320: the menus, briefing,
  pause, settings and results screens fit without scrolling, and the HUD
  keeps clear of notches and the home indicator.
- Touch-sized buttons, tap-to-preview placement with a cancel button, a stats
  card when you tap a structure, momentum panning, and pinch-zoom that only
  rotates the view once you clearly twist.
- Hints and the Field Manual describe taps instead of keys, and Android phones
  vibrate briefly when you build, upgrade or sell.

**Audio**
- Synthesised weapons, explosions and UI sounds with spatial panning and voice
  limiting.
- A generative industrial battle soundtrack whose intensity follows the
  fight.
- An announcer that uses the Web Speech API, with on-screen text as a
  fallback.

## Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Pan | WASD / arrows / screen edge / right- or middle-drag | one-finger drag |
| Zoom | mouse wheel, `+` / `-` | pinch |
| Rotate | `Q` / `E`, Alt+drag | two-finger twist |
| Build | sidebar or `1`–`0`, then click a tile (Shift places several) | tap a cameo, tap a tile to preview, tap again to place |
| Cancel | right-click / `Esc` | ✕ on the hint bar |
| Select structure | click | tap |
| Upgrade / Sell / Repair | `U` / `X` or `Delete` / `R` | panel buttons |
| Targeting mode | `T` | panel buttons |
| Call next wave | `Space` | DEPLOY button |
| Game speed | `F` | speed buttons |
| Airstrike / Armour / Orbital | `Z` / `V` / `C` | power buttons |
| Pause | `P` / `Esc` | menu button |

Starting an operation or resuming from the pause menu enters fullscreen
(and locks landscape on Android). Leaving fullscreen mid-battle pauses the
game, so the next Resume goes straight back to fullscreen. Turn this off with
**Fullscreen on resume** in Settings. iPhone Safari has no fullscreen API;
there, install the app to the home screen to hide the browser bars.

## Project layout

```
src/
  core/      renderer + post FX, RTS camera, input, procedural textures, materials, modelling kit
  world/     maps, level grid/heightfield/routes, terrain shader, sky/water, props
  models/    procedural towers, structures, enemy vehicles
  game/      game loop, buildings, enemies, infantry, weapons/projectiles, waves, support powers, data tables
  fx/        particle system and high-level effects
  ui/        HUD/sidebar, menus, cameo renderer
  audio/     synthesised SFX, generative music, announcer
```

## Deployment

`vite.config.js` uses `base: './'`, so the build in `dist/` works from any
sub-path. The included GitHub Actions workflow
(`.github/workflows/deploy.yml`) publishes to GitHub Pages on pushes to `main`.
To use it, enable Pages with the source set to **GitHub Actions**.
