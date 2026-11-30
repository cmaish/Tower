// The Long Night (Act IV). The Afterlight is eclipsed and the world is dark: only light makes
// things real. A world-space light mask is painted every frame from every source (the spire,
// Beacons, tower lamps, grid pylons, Lumen wells, the Warden's lamp, Flares, bright bursts) and
// the shaders dim whatever lies outside it, leaving self-lit things (shard cores, lamps) glowing.
// A Shardborn outside the light can be seen glowing but cannot be targeted. The Umbra's eclipse
// swallows the light under it.
import * as THREE from 'three';
import { globalUniforms } from '../core/materials.js';
import { HQ_FIELD } from './grid.js';

const SIZE = 256;
// light colours (canvas rgb): the spire, Lantern cyan, plain lamps, Lumen gold, the Warden, Flares
const SPIRE = '190,225,255', CYAN = '120,235,255', LAMP = '200,215,235', GOLD = '255,200,110', WHITE = '235,245,255', WARM = '255,235,200';
export const VIOLET = '210,160,255';

export class Darkness {
  constructor(game) {
    this.game = game;
    const L = game.level;
    this.strength = game.def.dark?.strength ?? 1;
    const pad = 10;
    this.minX = -L.halfW - pad;
    this.minZ = -L.halfH - pad;
    this.sx = L.halfW * 2 + pad * 2;
    this.sz = L.halfH * 2 + pad * 2;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.tex.flipY = false; // canvas row 0 is the north edge (minZ), as the shaders sample it
    globalUniforms.tDark.value = this.tex;
    globalUniforms.uDarkRect.value.set(this.minX, this.minZ, this.sx, this.sz);
    globalUniforms.uDarkFloor.value = game.def.dark?.floor ?? 0.24;
    globalUniforms.uDark.value = this.strength;
    this.sources = [];
    this.flashes = [];
    this.t = 0;
    game.fx.lights.onFlash = (p, r, life) => {
      if (r >= 6) this.flash(p, r * 0.5, life + 0.4);
    };
  }

  /** a temporary pool of light (Flares, bursts, starfall) */
  flash(pos, r, life, col = WARM) {
    this.flashes.push({ x: pos.x, z: pos.z, r, life, t: 0, col });
  }

  /** the steady light sources this frame: [x, z, radius, strength, colour] */
  collect() {
    const g = this.game, L = g.level, out = this.sources;
    out.length = 0;
    out.push([L.hqCenter.x, L.hqCenter.z, HQ_FIELD + 1, 1, SPIRE]);
    for (const b of g.buildings) {
      if (b.state === 'dead') continue;
      const on = b.powered !== false && b.state === 'active';
      let r = 0, col = LAMP;
      if (b.def.light) {
        r = on ? b.def.light * (b.stats?.range ? b.stats.range / b.def.tiers[0].range : 1) : 2.2;
        col = CYAN;
      } else if (b.def.grid) {
        r = b.gridOn !== false ? (b.def.grid.source ? 6 : 4) : 1.5;
        col = CYAN;
      } else if (b.def.role === 'income') {
        r = 4;
        col = GOLD;
      } else if (b.isDefense) r = on ? 3.4 : 1.2;
      else r = 2.5;
      out.push([b.pos.x, b.pos.z, r, 1, col]);
    }
    const h = g.hero;
    if (h?.alive) out.push([h.pos.x, h.pos.z, 7, 1, WHITE]);
    for (const f of g.friendlies || []) if (f.alive) out.push([f.pos.x, f.pos.z, 5, 0.9, WHITE]);
    for (const f of this.flashes) {
      const k = 1 - f.t / f.life;
      out.push([f.x, f.z, f.r * (0.7 + 0.3 * k), Math.min(1, k * 1.6), f.col]);
    }
    return out;
  }

  /** eclipses: the Umbra swallows light around it */
  eclipses() {
    const out = [];
    for (const e of this.game.enemies) if (e.alive && e.def.eclipse) out.push([e.pos.x, e.pos.z, e.def.eclipse.radius * (e.enraged ? 1.4 : 1)]);
    return out;
  }

  /** true when a point is lit (for targeting) */
  litAt(x, z, ecl) {
    for (const [ex, ez, er] of ecl) if (Math.hypot(x - ex, z - ez) < er * 0.8) return this.flashes.some((f) => Math.hypot(x - f.x, z - f.z) < f.r);
    for (const [sx, sz, r, k] of this.sources) if (k > 0.3 && Math.hypot(x - sx, z - sz) < r * 0.92) return true;
    return false;
  }

  visible(e) {
    return e.lit !== false;
  }

  update(dt) {
    const g = this.game;
    for (const f of this.flashes) f.t += dt;
    this.flashes = this.flashes.filter((f) => f.t < f.life);
    this.collect();
    const ecl = this.eclipses();
    // who can be seen (and so targeted)
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const was = e.lit;
      e.lit = this.litAt(e.pos.x, e.pos.z, ecl);
      if (e.lit && was === false) e.flash = Math.max(e.flash, 0.35); // a glint as it steps into the light
    }
    // paint the mask (about 30 times a second is plenty: it is blurred light)
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1 / 30;
    const c = this.ctx, kx = SIZE / this.sx, kz = SIZE / this.sz;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#000';
    c.fillRect(0, 0, SIZE, SIZE);
    c.globalCompositeOperation = 'lighter';
    for (const [x, z, r, k, col] of this.sources) {
      const px = (x - this.minX) * kx, pz = (z - this.minZ) * kz, pr = r * kx;
      const grd = c.createRadialGradient(px, pz, 0, px, pz, pr);
      grd.addColorStop(0, `rgba(${col},${0.95 * k})`);
      grd.addColorStop(0.5, `rgba(${col},${0.62 * k})`);
      grd.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = grd;
      c.beginPath();
      c.arc(px, pz, pr, 0, Math.PI * 2);
      c.fill();
    }
    // (painted over in black rather than erased, so the mask stays opaque)
    c.globalCompositeOperation = 'source-over';
    for (const [x, z, r] of ecl) {
      const px = (x - this.minX) * kx, pz = (z - this.minZ) * kz, pr = r * kx;
      const grd = c.createRadialGradient(px, pz, 0, px, pz, pr);
      grd.addColorStop(0, 'rgba(0,0,0,0.92)');
      grd.addColorStop(0.7, 'rgba(0,0,0,0.6)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grd;
      c.beginPath();
      c.arc(px, pz, pr, 0, Math.PI * 2);
      c.fill();
    }
    this.tex.needsUpdate = true;
  }

  dispose() {
    globalUniforms.uDark.value = 0;
    globalUniforms.tDark.value = null;
    this.game.fx.lights.onFlash = null;
    this.tex.dispose();
  }
}
