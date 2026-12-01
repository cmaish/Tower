# IRON PERIMETER: AFTERLIGHT

The sequel to *Iron Perimeter: Viridium Front*, set forty years after the Silence Engine.
A 3D real-time tower defence with a spatial power grid and five ways to fight,
across a twenty-operation campaign. It runs in the browser and installs as a Progressive Web App.

Everything is generated at runtime: every model, texture, particle sprite, sound effect and music
track is procedural.

## The story

The Silence Engine killed the Choir and every Viridium crystal with it. Ten dark years later the
world relit on **Lumen**, a gold crystal that grew from the dead seams, and every night since, an
aurora called the **Afterlight** has hung in the sky. Then the Afterlight starts to fall, and
wherever it lands it becomes something: the **Shardborn**, machines of glass and light that hunt
Lumen. The **Cantor Synod** and its First Cantor, Tamsin Vane, call it a homecoming. You are the
**Warden** of the Lantern Corps.

## Five acts, five ways to fight

| Act | Mode | What changes |
|---|---|---|
| I · Starfall | Defence | Roads, towers and the **power grid** |
| II · The Long Haul | Convoy | The base rides the Ark-Crawler *Lodestar* from stop to stop |
| III · Open Ground | Maze | No roads: your buildings shape the Shardborn's path |
| IV · The Long Night | Darkness | Only what stands in light can be targeted; Beacons flare at the Umbra |
| V · Countersong | Offense | Send squads up the lanes to break the Synod Core |

## Systems
- **The grid**: towers work only inside a powered field — the Lantern's, a Lumen Reactor's, or a
  Relay Pylon's chained from one. Fields glow on the ground while you build; light conduits link them.
- **Seven Lantern towers** with Mk II and a choice of two Mk III masteries: Spark Repeater, Lancer,
  Halo Battery, Sun Mortar, Arc Prism, Sunspear and Beacon.
- **Ten Shardborn**, two Cantor machines and four bosses (the Choirmother, the Glass Leviathan, the
  Swarm-Queen, the Umbra), plus the Synod's defences and the Crown for Countersong.
- Research, veterancy, Sunfall and Lantern Drop support powers, three difficulty levels.

## Rendering
three.js / WebGL2: N8AO ambient occlusion, bloom, an anamorphic lens pass (streaks and lens dirt),
ACES tone mapping and a cinematic grade; a moving aurora in the sky and on the ground, rain-wet
ground that mirrors lights, falling Starfall, crystal shading (fresnel, thin-film colour, glints)
for every Lumen and Shard crystal, and per-act themes.
Dynamic resolution, and an automatic step down to a lighter preset when a device cannot hold
the frame rate, keep it playable on slower GPUs.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build + service worker in dist/
```

Design notes live in [`docs/AFTERLIGHT.md`](docs/AFTERLIGHT.md).
