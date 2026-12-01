# IRON PERIMETER: AFTERLIGHT — design bible

The sequel to *Iron Perimeter*. Same universe, forty years on. This file is the single
source of truth for story, art direction, rosters and the five gameplay modes.

## Logline
Forty years after the Silence Engine killed the Choir, and every Viridium crystal with it,
the world runs on **Lumen**: a warm gold crystal that grew from the dead seams and drinks
sunlight. Every night since the Silence an aurora, the **Afterlight**, has hung over the
world. Then the Afterlight starts to fall, and wherever it lands it becomes something.

## Backstory (what the player learns, in order)
1. **The Dimming.** When the Silence Engine fired, every Viridium grid died at once. Ten dark years.
2. **The Relight.** Lumen grew out of the scars of the old seams. New cities, the *Lamplands*,
   rose around Lumen wells. Perimeter Command became the **Lantern Corps**.
3. **Starfall.** The Afterlight falls. Where it lands it crystallises into the **Shardborn**:
   machines of glass and light that hunt Lumen.
4. **The Cantor Synod** — a movement that has worshipped the Afterlight for a generation —
   is guiding them. Its leader, the First Cantor **Tamsin Vane**, was a Lantern engineer.
5. **The truth (Act III).** The Silence Engine never killed the Choir. It drove the song out
   of the crystal and into the sky. The Afterlight *is* the Choir, in exile, and Lumen is the
   old seam growing back. The Choir is coming home, and it wants a body.
6. **The choice (Act V).** Silencing it again would kill Lumen and darken the world for good.
   Sato's answer is the **Countersong**: carried to the Crown by the Lantern Core, it gives the
   Choir a song other than hunger. *We did not silence it this time. We answered it.*

## Characters (speakers)
- **The Warden** (player): the Lantern Corps field commander. Addressed as "Warden". (There is no
  hero unit: an early build had a Warden walker frame, removed so that the game is pure tower defence.)
- **Marshal Ines Quist** — commands the Lantern Corps; granddaughter of Amara Quist of the Delta.
  Dry, warm, unflappable. Most briefings.
- **Dr. Ren Sato** — in his eighties; built the Silence Engine and has carried it since.
  Precise, haunted, kind. The science voice.
- **Captain Oto Kestrel** — drives the Ark-Crawler in Act II. Loud, funny, brave.
- **Tamsin Vane, the First Cantor** — antagonist. Believes the Silence was a murder and that the
  Choir deserves to come home. Not cartoonish: she is half right.
Speaker labels: `MARSHAL INES QUIST · LANTERN CORPS`, `DR. REN SATO · LUMEN INSTITUTE`,
`CPT. OTO KESTREL · ARK-CRAWLER LODESTAR`, `TAMSIN VANE · FIRST CANTOR` (intercepted).

## The five acts and their modes (20 operations)
| Act | Title | Mode | What changes |
|---|---|---|---|
| I | STARFALL | **Defense** | Roads, towers and a spatial power grid (towers need to be inside a Reactor or Relay radius). |
| II | THE LONG HAUL | **Convoy** | The base is the Ark-Crawler, which moves along a road one leg per wave. Enemies hunt the Crawler across open ground. Towers left behind can be packed up for a full refund. |
| III | OPEN GROUND | **Maze** | No roads. Enemies path across open ground to the target; towers block tiles and shape the route. You can never seal the path completely. |
| IV | THE LONG NIGHT | **Darkness** | The Afterlight is eclipsed. Enemies are invisible and untargetable outside light. Beacons, tower lamps and Sunfall make light; Beacons flare at the Umbra to expose it. |
| V | COUNTERSONG | **Offense** | Roles reversed: you send squads along the lanes into Cantor and Shardborn defences and destroy their core. |

Operations (name · setting · notes):
- **Act I · Starfall**: 1 *Lamplight* (Halcyon outskirts, first Starfall; tutorial) · 2 *The Glass Orchard*
  (Lumen orchards; Relays) · 3 *Crossing at Wick* (river town; Refractor shields, masteries) ·
  4 *Halcyon Burning* (the capital; Cantors revealed; boss: **the Choirmother**).
- **Act II · The Long Haul**: 5 *Exodus Road* · 6 *The Dimlands* (the dead old front) ·
  7 *Old Ashfall* (crossing the ruins of the original game's first battlefield) ·
  8 *Kestrel's Run* (pursued to the coast; boss: **the Glass Leviathan**).
- **Act III · Open Ground**: 9 *The Salt Flats* · 10 *Hollowfield* · 11 *The Meridian* ·
  12 *Sato's Observatory* (the truth; boss: **the Swarm-Queen**).
- **Act IV · The Long Night**: 13 *Eclipse* · 14 *Black Harbour* · 15 *The Lantern Line* ·
  16 *Vane's Vigil* (boss: **the Umbra**, a flying eclipse-crystal).
- **Act V · Countersong**: 17 *First Strike* · 18 *The Glass Wall* · 19 *The Spire Road* ·
  20 *The Crown of Afterlight* (finale: the Crown).

## Art direction — "Afterlight"
Dusk and night worlds lit by light sources that matter. Three light families that never mix:
- **Lumen gold** (warm, ours and the world's): `#FFC24A` emissive, deposits glow and pulse.
- **Lantern cyan** (Lantern Corps hardware): `#5FE8FF` light strips, lenses, shields.
- **Shard magenta/violet** (the enemy): `#D85CFF`, `#8A5CFF`, white-pink cores `#FFD6F6`.
Surfaces are glossy: lacquered ceramic, brushed gold, wet ground, glass. Bloom, anamorphic
streaks, god rays at dusk, the aurora always moving in the sky.

### Palette (Mesher colours; m = metalness, ro = roughness, e = emissive, glass = crystal shading)
| Use | Hex | Mesher options |
|---|---|---|
| Lantern ceramic (main hull) | `0xE9E6DF` | `m: 0.15, ro: 0.22` |
| Lantern ivory (secondary) | `0xD8D0BF` | `m: 0.2, ro: 0.3` |
| Brushed gold trim | `0xC9A24A` | `m: 0.95, ro: 0.28` |
| Graphite (joints, vents) | `0x2A2D33` | `m: 0.7, ro: 0.45` |
| Lantern light strip | `0x5FE8FF` | `e: 2.2` |
| Lumen glow | `0xFFC24A` | `e: 2.5` |
| Lens glass | `0x9FE9FF` | `glass: 1, e: 0.6` |
| Shard crystal | `0xD85CFF` / `0x8A5CFF` | `glass: 1, e: 0.5..1.2` |
| Shard core | `0xFFD6F6` | `e: 3` |
| Obsidian (shard body/joints) | `0x17121F` | `m: 0.6, ro: 0.18` |
| Cantor bone | `0xD9CBB0` | `m: 0.1, ro: 0.6` |
| Cantor rust | `0x9A3B2A` | `m: 0.5, ro: 0.5` |
| Cantor brass | `0xB08A4A` | `m: 0.9, ro: 0.35` |
`glass: 1` turns on the crystal shader for that primitive: glossy, fresnel-lit, iridescent,
self-glowing. Use it for every crystal, lens and shard.

## Rosters
### Lantern Corps defences (player)
Each has Mk I, Mk II and two Mk III masteries (A/B), built like the original towers.
| Key | Name | Role | Behaviour (engine mode) |
|---|---|---|---|
| `spark` | Spark Repeater | rapid light bolts, ground + air | `vulcan` / B `flak` |
| `lancer` | Lancer | armour-piercing slug | `cannon` / B `rail` |
| `halo` | Halo Battery | homing light-darts, best vs air | `sam` / B `swarm` |
| `sunmortar` | Sun Mortar | long-range lobbed sun-shell, splash | `howitzer` / B `cluster` |
| `prism` | Arc Prism | chain lightning through crystal | `arc` / B `emp` |
| `sunspear` | Sunspear | piercing beam | `lance` / B `prism` |
| `beacon` | Beacon | light + slowing field (vital in Act IV) | `aura` |
Support: `lumenreactor` (power source, radius), `relay` (extends the grid), `lumenwell`
(income; on Lumen deposits). Headquarters: `lanternspire` (ours), `synodcore` (the enemy's, Act V).

### Shardborn (enemy)
| Key | Name | Notes |
|---|---|---|
| `mote` | Mote | small swarm crystal, fast, weak |
| `glider` | Glider | skimming shard, fast |
| `walker` | Prism Walker | armoured four-legged crystal |
| `refractor` | Refractor | projects a refracting shield bubble |
| `splinter` | Splinter | bursts into three motes when destroyed |
| `wisp` | Wisp | flying shard |
| `dimmer` | Dimmer | drains power from towers nearby (jammer) |
| `phaser` | Phaser | phases into the ground (burrow) |
| `choirmender` | Choir Mender | heals nearby shards |
| `obelisk` | Siege Obelisk | stops and bombards from range |
Cantor Synod (human machines in bone, rust and brass, lit magenta):
`hymnal` (tracked resonance bus; carries motes, buffs) and `zealot` (walker with a crystal cannon).
Bosses: `choirmother` (Act I, colossal crystal mother that births motes), `glassleviathan` (Act II,
land-ship of glass that chases the Crawler), `swarmqueen` (Act III, splits/spawns swarms),
`umbra` (Act IV, flying dark crystal that eclipses light around it).

### Act II and V units (player)
`crawler` — the Ark-Crawler, a huge tracked land-ship carrying the Lantern Core.
Assault squads (Act V): `ranger` (fast scout), `bastion` (shielded tank), `breaker`
(siege walker that outranges towers), `mendrone` (repair drone), `aegisplate` (shield carrier).

### Act V enemy defences
`thornspire` (fast-firing crystal spike), `refractower` (beam that splits), `hymnpylon`
(slows and drains), `cantorbunker` (heavy cannon), `crown` (the finale's boss structure).

## How each mode plays (as built)
- **Defense (Acts I, IV)**: roads from off-map to the Lantern Spire. Towers need the grid (below).
- **Convoy (Act II)**: maps set `mode: 'convoy'`, a three-tile-wide `haul` road, `stops` on it and
  `legs` ({wave: stop}). The Ark-Crawler *Lodestar* is the base; when a stop's waves are cleared it
  drives on (the next wave waits), its field (radius 15) goes with it, everything sold while it moves
  is refunded in full, and it parks with 22 s to rebuild plus `salvage` credits. Its two sponson
  turrets fight. Shardborn come from `entries` across open ground (flow field) to hunt it.
- **Maze (Act III)**: `mode: 'maze'`, no roads, `entries`. A distance field grown from the base routes
  every walker; buildings block tiles and every walker re-plans when one goes up or down; a building
  that would seal every way through is refused. Ops 9–11 use the parked Crawler as the base.
- **Darkness (Act IV)**: `dark: {}`. A world-space light mask is painted from the spire, Beacons, tower
  lamps, pylons, Lumen Wells and Sunfall; unlit Shardborn glow but cannot be targeted and vanish
  from the radar. The Umbra's eclipse swallows light (and jams towers). Sunfall exposes it, and so
  does a powered Beacon: when the Umbra enters its light it flares, exposing it for 4 s, then
  recharges for 12 s (7 s with the Flashpoint mastery). Beacons take turns, so a line of them under
  its flight path keeps it exposed (`BEACON_FLARE` in `dark.js`).
- **Offense (Act V)**: `mode: 'offense'`, `core`, `synod` defences, `income`, `regrow`. Squads are
  bought in the ASSAULT tab and deployed onto any lane point inside the power field; they push out
  along the lane. Synod towers (needles, refracting beams, hymn fields, cannon) fight squads and
  our buildings; broken ones regrow unless squads hold the ground; the Core pulses. The
  Shardborn still walk at the spire. Breaking the Core (or the Crown) wins.

## Systems in every mode
- **Spatial power grid**: a tower works only inside the radius of a powered Reactor or a Relay
  chained to one; links render as glowing conduits.
- Research (6 projects: Porcelain Glaze, Ground Lenses, Wide Fields, Fast Capacitors, Hot Lumen,
  Field Engineers), veterancy, Mk III masteries (Mk IV Overdrive from Act II), support powers
  (**Sunfall**: a column of captured sunlight that burns, stuns and lights the dark; **Lantern Drop**:
  three Bastions dropped onto a road), difficulty levels — carried over and retuned.
- Field sizes: Spire 11, Crawler 15, Reactor 8/9.5/11, Relay 6/7.5 (×1.15 with Wide Fields).
- Balance is checked with a headless autoplayer that plays every mode (see the session scratchpad
  `al/alsim.cjs`).

## Model conventions (for anyone building models)
Read `src/models/towers.js` (`teslaRig`, `pulseRig`, `silencerRig`, `requiemRig` are the newest),
`src/models/units.js` (the naval units at the end), `src/core/modeling.js` (the Mesher) and
`src/core/materials.js`. Forward is +Z. Towers sit on a 1-tile pad (±0.98). Every rig returns
`root` plus the animation handles the game drives (`yaw`, `pitch`, `muzzles`, `recoil`, `spinners`,
`orb`/`orbMat`, `spinRings`, `rotors`, `legs`/`crawlLegs`, `topY`, `radius`, `height`). Keep each
model under ~5k triangles (bosses under ~14k).
