// The Lantern grid. Defences work only inside a powered field: the Lantern Spire's own, a Lumen
// Reactor's, or a Relay Pylon's (a relay is powered when it stands inside another powered field,
// so relays chain outward from a source). Losing a relay, or a Dimmer sitting on one, darkens
// everything it fed. Links are drawn as conduits of light that pulse outward from the source,
// and the fields themselves are drawn on the ground while you build.
import * as THREE from 'three';

export const HQ_FIELD = 11;
const MAX_FIELDS = 32; // the terrain shader's field array

const conduitMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aInfo; // x: distance from the source, y: -1..1 across, z: 1 for a relay trunk, 0 for a feeder
      varying vec3 vInfo;
      void main() {
        vInfo = aInfo;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vInfo;
      void main() {
        float across = abs(vInfo.y);
        float core = exp(-across * across * 9.0);
        float hot = exp(-across * across * 60.0);
        float trunk = vInfo.z;
        float speed = mix(2.2, 3.4, trunk);
        float ph = vInfo.x * mix(0.55, 0.32, trunk) - uTime * speed * mix(0.55, 0.32, trunk);
        float pulse = pow(0.5 + 0.5 * sin(ph * 6.2831853), 10.0);
        vec3 cyan = vec3(0.32, 1.45, 2.0);
        vec3 col = cyan * (core * mix(0.3, 0.3, trunk) + hot * mix(0.7, 0.9, trunk)) + vec3(1.6, 2.6, 3.0) * pulse * core * mix(0.5, 1.0, trunk);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

export class PowerGrid {
  constructor(game) {
    this.game = game;
    this.nodes = [];
    this.mat = conduitMat();
    this.mesh = null;
    this.show = 0;
    this.offline = 0;
    this.dirty = true;
    this.jamKey = '';
  }

  /** field radius of a grid building at its current tier (research can widen it) */
  fieldOf(b) {
    const r = b.def.grid.radius;
    return r[Math.min(b.tier, r.length - 1)] * (this.game.tech?.has?.('widefield') ? 1.15 : 1);
  }

  needs(b) {
    return b.isDefense && b.def.needsGrid !== false;
  }

  rebuild() {
    const g = this.game, L = g.level;
    this.dirty = false;
    // the Lantern Core aboard the Ark-Crawler is the largest Lumen heart there is: a wider field
    const coreField = g.def.mode === 'convoy' || g.def.hqModel === 'crawler' ? 15 : HQ_FIELD;
    const hq = { pos: L.hqCenter, r: coreField, b: null, parent: null, on: true, depth: 0 };
    const nodes = [hq];
    const pending = [];
    for (const b of g.buildings) {
      if (!b.def.grid) continue;
      const live = b.state === 'active' || (b.state === 'building' && b.tier > 0);
      const n = { pos: b.pos, r: this.fieldOf(b), b, parent: null, on: false, depth: 0 };
      b.gridNode = n;
      b.gridOn = false;
      if (!live || b.jammed) continue;
      if (b.def.grid.source) {
        n.on = true;
        nodes.push(n);
      } else pending.push(n);
    }
    // sources first; then relays join, nearest powered field first, until nothing more connects
    for (const n of nodes) if (n.b) this.linkSource(n, nodes);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of pending) {
        if (n.on) continue;
        let best = null, bd = Infinity;
        for (const m of nodes) {
          const d = Math.hypot(n.pos.x - m.pos.x, n.pos.z - m.pos.z);
          if (d <= m.r + 0.05 && (m.depth < (best?.depth ?? 99) || (m.depth === best?.depth && d < bd))) {
            best = m;
            bd = d;
          }
        }
        if (best) {
          n.on = true;
          n.parent = best;
          n.depth = best.depth + 1;
          nodes.push(n);
          grew = true;
        }
      }
    }
    for (const n of nodes) if (n.b) n.b.gridOn = true;
    this.nodes = nodes;
    // defences: online inside any powered field, fed by the nearest one
    let off = 0;
    for (const b of g.buildings) {
      if (b.def.grid) continue;
      if (!this.needs(b)) {
        b.gridOn = true;
        b.gridFrom = null;
        continue;
      }
      let best = null, bd = Infinity;
      for (const m of nodes) {
        const d = Math.hypot(b.pos.x - m.pos.x, b.pos.z - m.pos.z);
        if (d <= m.r + 0.05 && d < bd) {
          bd = d;
          best = m;
        }
      }
      const was = b.gridOn;
      b.gridOn = !!best;
      b.gridFrom = best;
      if (!best && b.state === 'active') off++;
      if (was && !best && b.state === 'active') b.flashOff = 1;
    }
    if (off > this.offline && g.time > 1) {
      g.notify(`${off} defence${off > 1 ? 's' : ''} offline: outside the power grid.`, 'warn');
      g.audio.play('power_down', { volume: 0.6 });
    } else if (off === 0 && this.offline > 0) g.audio.play('power_up', { volume: 0.6 });
    this.offline = off;
    this.buildMesh();
    this.pushFields();
  }

  /** a reactor shows a trunk to the nearest other powered field that overlaps its own (cosmetic) */
  linkSource(n, nodes) {
    let best = null, bd = Infinity;
    for (const m of nodes) {
      if (m === n || (m.b && m.b.def.grid.source && nodes.indexOf(m) > nodes.indexOf(n))) continue;
      const d = Math.hypot(n.pos.x - m.pos.x, n.pos.z - m.pos.z);
      if (d <= Math.max(m.r, n.r) && d < bd) {
        bd = d;
        best = m;
      }
    }
    n.peer = best;
  }

  /** the powered field covering a point, or null (for placement) */
  fieldAt(x, z) {
    let best = null, bd = Infinity;
    for (const m of this.nodes) {
      const d = Math.hypot(x - m.pos.x, z - m.pos.z);
      if (d <= m.r + 0.05 && d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
  }

  pushFields() {
    const u = this.game.terrain.uniforms;
    if (!u.uFields) return;
    const arr = u.uFields.value;
    let k = 0;
    for (const n of this.nodes) {
      if (k >= MAX_FIELDS) break;
      arr[k++].set(n.pos.x, n.pos.z, n.r);
    }
    u.uFieldN.value = k;
  }

  /** ribbons of light along the ground from each field to what it feeds */
  buildMesh() {
    const g = this.game, L = g.level;
    if (this.mesh) {
      g.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    const pos = [], info = [], idx = [];
    // feeders run along the ground; trunks hang between pylon tops as sagging cables of light
    const ribbon = (a, b, w, trunk, startU = 0, ha = 0, hb = 0) => {
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 0.3) return;
      const nx = -dz / len, nz = dx / len;
      const n = Math.max(2, Math.ceil(len / 0.6));
      const base = pos.length / 3;
      const ya = L.terrainHeight(a.x, a.z) + ha, yb = L.terrainHeight(b.x, b.z) + hb;
      const sag = Math.min(1.6, len * 0.09);
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = a.x + dx * t, z = a.z + dz * t;
        for (const s of [-1, 1]) {
          const px = x + nx * w * s, pz = z + nz * w * s;
          const y = trunk ? ya + (yb - ya) * t - sag * 4 * t * (1 - t) : L.terrainHeight(px, pz) + 0.07;
          pos.push(px, y, pz);
          info.push(startU + len * t, s, trunk);
        }
      }
      for (let i = 0; i < n; i++) {
        const q = base + i * 2;
        idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    };
    const depthU = (n) => {
      let u = 0, m = n;
      while (m.parent) {
        u += Math.hypot(m.pos.x - m.parent.pos.x, m.pos.z - m.parent.pos.z);
        m = m.parent;
      }
      return u;
    };
    const top = (n) => (n.b ? n.b.rig?.topY ?? n.b.topY ?? 2.4 : 4.4) * 0.92;
    for (const n of this.nodes) {
      if (n.parent) ribbon(n.parent.pos, n.pos, 0.09, 1, depthU(n.parent), top(n.parent), top(n));
      else if (n.peer) ribbon(n.pos, n.peer.pos, 0.09, 1, 0, top(n), top(n.peer));
    }
    for (const b of g.buildings) if (b.gridFrom && b.state !== 'dead') ribbon(b.gridFrom.pos, b.pos, 0.08, 0, depthU(b.gridFrom));
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    g.scene.add(this.mesh);
  }

  update(dt) {
    const g = this.game;
    this.mat.uniforms.uTime.value = g.time;
    // a Dimmer arriving on or leaving a field node changes the grid
    let key = '';
    for (const b of g.buildings) if (b.def.grid && b.jammed) key += b.id + ',';
    if (key !== this.jamKey) {
      this.jamKey = key;
      this.dirty = true;
    }
    if (this.dirty) this.rebuild();
    // fields glow on the ground while you build or look at grid structures
    const sel = g.selected?.def.grid || (g.placing && g.placing !== 'lumenwell');
    this.show += ((sel ? 1 : 0) - this.show) * Math.min(1, dt * 8);
    const u = g.terrain.uniforms;
    if (u.uFieldShow) u.uFieldShow.value = this.show;
  }

  dispose() {
    if (this.mesh) {
      this.game.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.mat.dispose();
  }
}
