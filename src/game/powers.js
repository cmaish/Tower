// Support powers (airstrike, orbital strike) and dynamic weather (electrical storms).
import * as THREE from 'three';
import { Mesher, PAL } from '../core/modeling.js';
import { createModelMaterial } from '../core/materials.js';
import { buildUnitModel } from '../models/units.js';
import { Friendly } from './friendly.js';
import { ATLAS } from '../core/textures.js';
import { rand, clamp, damp } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

function jetGeo() {
  const m = new Mesher();
  m.extrudeY([[0, 1.3], [0.18, 0.4], [1.1, -0.5], [1.1, -0.7], [0.25, -0.55], [0.35, -0.95], [-0.35, -0.95], [-0.25, -0.55], [-1.1, -0.7], [-1.1, -0.5], [-0.18, 0.4]], 0.1, { c: PAL.olive, m: 0.5, ro: 0.45, bevel: 0.02 });
  m.cyl(0.15, 0.13, 1.9, { p: [0, 0.12, 0.1], r3: [Math.PI / 2, 0, 0], c: PAL.oliveDark, m: 0.5, ro: 0.45, seg: 10 });
  m.cone(0.15, 0.5, { p: [0, 0.12, 1.3], r3: [Math.PI / 2, 0, 0], c: PAL.gunmetal, m: 0.7, ro: 0.4, seg: 10 });
  m.sphere(0.12, { p: [0, 0.24, 0.6], s: [0.8, 0.7, 1.8], c: PAL.glass, m: 0.6, ro: 0.1 });
  m.sym((s) => m.box(0.04, 0.4, 0.35, { p: [s * 0.22, 0.32, -0.75], r3: [0, 0, s * 0.35], c: PAL.olive, m: 0.5, ro: 0.45 }));
  m.cyl(0.11, 0.11, 0.08, { p: [0, 0.12, -0.86], r3: [Math.PI / 2, 0, 0], c: 0xffa040, m: 0, ro: 0.3, e: 5, seg: 10 });
  m.hazardStrip(0.8, 0.02, 0.08, { p: [0.65, 0.11, -0.55], axis: 'x' });
  return m.build();
}

export class Powers {
  constructor(game) {
    this.game = game;
    this.air = { charge: 0, time: 75, ready: false, firstDelay: 40 };
    this.orbital = { charge: 0, time: 150, ready: false };
    this.air.charge = this.air.time - this.air.firstDelay;
    this.reinf = { charge: 0, time: 105, ready: false };
    this.active = [];
    this.jetGeo = jetGeo();
    this.jetMat = createModelMaterial();
    // storm state
    this.storm = { level: 0, target: 0, timer: 0, next: rand(70, 110), strikeT: 0 };
  }

  get hasUplink() {
    return this.game.buildings.some((b) => b.def.role === 'uplink' && b.state === 'active');
  }

  update(dt) {
    const g = this.game;
    const rate = 1;
    // airstrike charge (map rules can ground it entirely)
    if (!this.air.ready && !g.powerLocked('air')) {
      this.air.charge += dt * rate;
      if (this.air.charge >= this.air.time) {
        this.air.ready = true;
        g.say('airstrike_ready');
      }
    }
    if (!this.reinf.ready && !g.powerLocked('reinf')) {
      this.reinf.charge += dt * rate;
      if (this.reinf.charge >= this.reinf.time) {
        this.reinf.ready = true;
        g.say('reinforce_ready');
      }
    }
    // orbital charge (needs uplink + power)
    const up = g.buildings.find((b) => b.def.role === 'uplink' && b.state === 'active');
    if (up) {
      this.orbital.time = up.stats.charge;
      if (!this.orbital.ready && !g.lowPower) {
        this.orbital.charge += dt * rate;
        if (this.orbital.charge >= this.orbital.time) {
          this.orbital.ready = true;
          g.say('orbital_ready');
        }
      }
    } else {
      this.orbital.ready = false;
      this.orbital.charge = Math.min(this.orbital.charge, this.orbital.time * 0.5);
    }
    g.orbitalCharge = up ? this.orbital.charge / this.orbital.time : 0;
    for (let i = 0; i < this.active.length; i++) {
      if (!this.active[i].update(dt)) {
        this.active.splice(i, 1);
        i--;
      }
    }
    this.updateStorm(dt);
  }

  // ------------------------------------------------------------------ airstrike
  launchAirstrike(target) {
    const g = this.game;
    if (!this.air.ready) return false;
    this.air.ready = false;
    this.air.charge = 0;
    return this.sunfall(target);
  }

  /** Sunfall: the Lumen mirrors in orbit focus a column of sunlight onto the target */
  sunfall(target) {
    const g = this.game, fx = g.fx;
    target.y = g.level.groundHeight(target.x, target.z);
    g.audio.play('orbital_charge', { volume: 0.8 });
    const R = 4.2, charge = 1.5, top = target.clone().setY(target.y + 70);
    let t = 0, fired = false;
    this.active.push({
      update(dt) {
        t += dt;
        if (t < charge) {
          const k = t / charge;
          if (Math.random() < dt * 18) fx.beam(top, target, new THREE.Color(4, 2.6, 0.8), 0.06 + k * 0.12, 0.08);
          if (Math.random() < dt * 10) fx.p.emit({ additive: true, pos: _a.copy(target).setY(target.y + 0.2), size: R * 2.2 * (1 - k) + 0.5, size1: 0.3, life: 0.4, cell: ATLAS.RING, stretch: -1, color: [4, 2.6, 0.8, 1], color1: [1.5, 0.8, 0.2, 0] });
          g.flareLight(target, R * 1.5, 0.3);
          return true;
        }
        if (!fired) {
          fired = true;
          g.audio.play('orbital_fire', { volume: 0.9 });
          g.audio.play('explosion_large', { x: target.x, z: target.z, volume: 1 });
          fx.beam(top, target, new THREE.Color(4.5, 3, 1.0), 1.2, 1.1);
          fx.beam(top, target, new THREE.Color(5, 4.6, 3.6), 0.45, 0.9);
          fx.shockwave(target, R * 2.2, [5, 3.4, 1.2, 1], 0.8);
          fx.energyBurst(_a.copy(target).setY(target.y + 1), [5, 3.4, 1.2], 3);
          fx.sparks(_a, 30, [5, 3.5, 1.2], 10);
          fx.decals.add(target, R * 2.2, null, 60);
          fx.lights.flash(_a.copy(target).setY(target.y + 3), 0xffd27a, 70, 26, 1.1);
          g.flareLight(target, R * 3, 5);
          g.weapons.splash(target, R, 1800 * g.powerScale, 'orbital', null, { air: true });
          for (const e of g.enemies) if (e.alive && !e.boss && Math.hypot(e.pos.x - target.x, e.pos.z - target.z) < R) e.stunT = Math.max(e.stunT, 1.2);
          g.shake(0.8);
          g.screenFlash(0.25, [1, 0.85, 0.55]);
          return true;
        }
        return t < charge + 1.2;
      },
    });
    return true;
  }

  /** the original jet airstrike (kept for reference; the Lantern Corps uses Sunfall) */
  jetStrike(target) {
    const g = this.game;
    g.audio.play('jet_flyby', { volume: 0.9 });
    // approach direction: from camera-facing side, randomised
    const ang = rand(0, Math.PI * 2);
    const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    for (let k = 0; k < 2; k++) {
      const off = (k === 0 ? -1 : 1) * 1.6;
      const start = target.clone().addScaledVector(dir, -70).addScaledVector(perp, off);
      const end = target.clone().addScaledVector(dir, 70).addScaledVector(perp, off);
      const mesh = new THREE.Mesh(this.jetGeo, this.jetMat);
      mesh.castShadow = true;
      mesh.scale.setScalar(1.2);
      g.scene.add(mesh);
      const speed = 32;
      const total = start.distanceTo(end) / speed;
      const delay = k * 0.35 + 0.6;
      let t = -delay;
      const bombs = [];
      for (let i = 0; i < 6; i++) bombs.push(-5 + i * 2 + rand(-0.3, 0.3));
      let dropped = 0;
      const h = 14;
      const self = this;
      const trailPts = [];
      this.active.push({
        update(dt) {
          t += dt;
          if (t < 0) return true;
          const f = t / total;
          const p = _a.copy(start).lerp(end, f);
          const ground = Math.max(0, g.level.terrainHeight(p.x, p.z));
          p.y = ground + h - Math.sin(f * Math.PI) * 4;
          mesh.position.copy(p);
          mesh.lookAt(_b.copy(p).add(dir));
          mesh.rotateZ(Math.sin(f * Math.PI * 2) * 0.2);
          // contrails
          if (Math.random() < dt * 50 * g.fx.q) g.fx.p.emit({ additive: false, pos: _c.copy(p).addScaledVector(dir, -1.2), size: 0.2, size1: 1.0, life: 1.6, cell: ATLAS.SMOKE, color: [0.9, 0.9, 0.9, 0.35], color1: [0.9, 0.9, 0.9, 0], drag: 0.3 });
          g.fx.p.emit({ additive: true, pos: _c.copy(p).addScaledVector(dir, -1.1), size: 0.6, size1: 0.2, life: 0.05, cell: ATLAS.GLOW, color: [6, 3, 1, 1], color1: [2, 0.5, 0, 0] });
          // bomb release
          const along = _b.copy(p).sub(target).dot(dir);
          while (dropped < bombs.length && along >= bombs[dropped] - 6) {
            self.dropBomb(p.clone(), dir, target.clone().addScaledVector(dir, bombs[dropped]).addScaledVector(perp, off * 0.6));
            dropped++;
          }
          if (f >= 1) {
            g.scene.remove(mesh);
            return false;
          }
          return true;
        },
      });
    }
    return true;
  }

  dropBomb(from, dir, to) {
    const g = this.game;
    to.y = g.level.groundHeight(to.x, to.z);
    const geo = new THREE.CapsuleGeometry(0.08, 0.3, 4, 8);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3b3f2e, roughness: 0.6, metalness: 0.4 }));
    mesh.castShadow = true;
    g.scene.add(mesh);
    let t = 0;
    const T = 0.9;
    let whistled = false;
    this.active.push({
      update(dt) {
        t += dt;
        const f = Math.min(1, t / T);
        mesh.position.set(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f * f, from.z + (to.z - from.z) * f);
        mesh.rotation.x = f * 1.2;
        if (!whistled && f > 0.2) {
          whistled = true;
          g.audio.play('bomb_whistle', { x: to.x, z: to.z, volume: 0.5 });
        }
        if (f >= 1) {
          g.scene.remove(mesh);
          geo.dispose();
          g.fx.explosion(to, 1.4, { normal: g.level.terrainNormal(to.x, to.z) });
          g.weapons.splash(to, 2.4, 260 * g.powerScale, 'bomb', null);
          g.audio.play('explosion_large', { x: to.x, z: to.z, volume: 0.9 });
          g.shakeAt(to, 0.35);
          return false;
        }
        return true;
      },
    });
  }

  // ------------------------------------------------------------------ reinforcements
  /** Nearest point on any ground route to p: {route, dist, d}. */
  nearestRoad(p) {
    const L = this.game.level;
    let best = null;
    L.routes.forEach((r, ri) => {
      if (r.kind === 'sea') return; // tanks need a road
      for (let k = 0; k < r.points.length; k += 2) {
        const q = r.points[k];
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (!best || d < best.d) best = { route: ri, dist: r.dist[k], d };
      }
    });
    return best;
  }

  launchReinforcements(point) {
    const g = this.game;
    if (!this.reinf.ready) return false;
    const road = this.nearestRoad(point);
    if (!road || road.d > 5) {
      g.notify('Armoured support must be dropped onto a road.', 'warn');
      g.audio.play('ui_error');
      return false;
    }
    const L = g.level;
    // drop on the HQ side of the clicked point so the tanks have room to advance
    const dist = clamp(road.dist, 6, L.routes[road.route].length - 4);
    this.reinf.ready = false;
    this.reinf.charge = 0;
    g.say('reinforcements');
    g.audio.play('dropship', { volume: 0.9 });
    const target = new THREE.Vector3();
    L.samplePath(L.routes[road.route], dist, target, new THREE.Vector3());
    const ship = buildUnitModel('dropship');
    ship.root.scale.setScalar(1.1);
    g.scene.add(ship.root);
    const from = L.hqCenter.clone().add(new THREE.Vector3(0, 0, 0)).setY(18);
    from.addScaledVector(from.clone().sub(target).setY(0).normalize(), 30);
    const hover = target.clone().setY(Math.max(0, L.terrainHeight(target.x, target.z)) + 7);
    const away = target.clone().add(target.clone().sub(from).setY(0).normalize().multiplyScalar(60)).setY(22);
    let t = 0, dropped = false;
    const self = this;
    this.active.push({
      update(dt) {
        t += dt;
        const p = ship.root.position;
        if (t < 2.2) {
          const k = t / 2.2, e = 1 - (1 - k) * (1 - k);
          p.copy(from).lerp(hover, e);
          ship.root.lookAt(hover.x, p.y, hover.z);
        } else if (t < 4.2) {
          p.copy(hover);
          p.y += Math.sin(t * 3) * 0.08;
          if (!dropped && t > 2.6) {
            dropped = true;
            const hpMul = 1 + g.waveIdx * 0.06;
            for (const off of [0, 1.8, -1.8]) g.friendlies.push(new Friendly(g, road.route, clamp(dist + off, 4, L.routes[road.route].length - 3), hpMul));
          }
          if (Math.random() < dt * 30 * g.fx.q) g.fx.dust(_a.set(hover.x + rand(-2, 2), L.groundHeight(hover.x, hover.z) + 0.2, hover.z + rand(-2, 2)), 2);
        } else {
          const k = (t - 4.2) / 3;
          p.copy(hover).lerp(away, k * k);
          ship.root.lookAt(away.x, p.y, away.z);
          if (k >= 1) {
            g.scene.remove(ship.root);
            ship.material.dispose();
            return false;
          }
        }
        // engine glow + downdraft
        g.fx.p.emit({ additive: true, pos: _b.copy(p).add(_c.set(0, 0.6, 0)), size: 1.2, size1: 0.4, life: 0.06, cell: ATLAS.GLOW, color: [1, 2, 4, 1], color1: [0.2, 0.5, 1, 0] });
        return true;
      },
    });
    return true;
  }

  // ------------------------------------------------------------------ orbital
  launchOrbital(target) {
    const g = this.game;
    if (!this.orbital.ready) return false;
    this.orbital.ready = false;
    this.orbital.charge = 0;
    target.y = g.level.groundHeight(target.x, target.z);
    g.audio.play('orbital_charge', { volume: 1 });
    let t = 0;
    const charge = 2.6;
    const top = target.clone().setY(target.y + 80);
    let fired = false;
    const fx = g.fx;
    const R = 5.5;
    this.active.push({
      update(dt) {
        t += dt;
        if (t < charge) {
          // targeting beam and converging ring
          const k = t / charge;
          if (Math.random() < dt * 20) fx.beam(top, target, new THREE.Color(1.2, 2.4, 5), 0.08 + k * 0.15, 0.08);
          if (Math.random() < dt * 10) fx.p.emit({ additive: true, pos: _a.copy(target).setY(target.y + 0.2), size: R * 2.2 * (1 - k) + 0.5, size1: 0.3, life: 0.4, cell: ATLAS.RING, stretch: -1, color: [1.2, 2.4, 5, 1], color1: [0.3, 0.6, 2, 0] });
          if (Math.random() < dt * 40 * fx.q) {
            const a = rand(0, 6.28), r = rand(0.5, R);
            fx.p.emit({ additive: true, pos: _a.set(target.x + Math.cos(a) * r, target.y + 0.1, target.z + Math.sin(a) * r), vel: _b.set(-Math.cos(a) * r, rand(1, 3), -Math.sin(a) * r), size: 0.12, life: 0.6, cell: ATLAS.SOFTDOT, color: [1.5, 3, 6, 1], color1: [0.5, 1, 3, 0] });
          }
          g.grade({ uCA: 0.0025 + k * 0.006 });
          return true;
        }
        if (!fired) {
          fired = true;
          g.audio.play('orbital_fire', { volume: 1 });
          g.audio.play('explosion_huge', { x: target.x, z: target.z, volume: 1 });
          fx.beam(top, target, new THREE.Color(1.0, 1.9, 4.0), 1.5, 1.3);
          fx.beam(top, target, new THREE.Color(2.4, 2.6, 3.0), 0.55, 1.0);
          fx.shockwave(target, R * 2.4, [2, 3.5, 6, 1], 0.9);
          fx.shockwave(target, R * 1.4, [5, 4, 3, 1], 0.5);
          fx.explosion(target, 2.4, { normal: new THREE.Vector3(0, 1, 0) });
          for (let i = 0; i < 7; i++) {
            const a = rand(0, 6.28), r = rand(1.5, R);
            const p = new THREE.Vector3(target.x + Math.cos(a) * r, 0, target.z + Math.sin(a) * r);
            p.y = g.level.groundHeight(p.x, p.z);
            g.weapons.after(rand(0.15, 1.1), () => fx.explosion(p, rand(0.8, 1.3)));
          }
          fx.decals.add(target, R * 2.6, null, 90);
          fx.lights.flash(_a.copy(target).setY(target.y + 3), 0xb0d8ff, 80, 30, 1.2);
          g.weapons.splash(target, R, 3600 * g.powerScale, 'orbital', null, { air: true });
          g.shake(1.2);
          g.screenFlash(0.35, [0.7, 0.85, 1]);
          g.grade({ uCA: 0.0025 });
          return true;
        }
        return t < charge + 1.6;
      },
    });
    return true;
  }

  // ------------------------------------------------------------------ storms
  updateStorm(dt) {
    const g = this.game;
    const s = this.storm;
    if (!g.level.theme.storms) return;
    if (g.phase !== 'battle') return;
    s.timer += dt;
    if (s.target === 0 && s.timer > s.next) {
      s.target = 1;
      s.timer = 0;
      s.duration = rand(40, 60);
      g.say('storm');
    } else if (s.target === 1 && s.timer > s.duration) {
      s.target = 0;
      s.timer = 0;
      s.next = rand(80, 130);
      g.say('storm_over');
    }
    s.level = damp(s.level, s.target, 0.6, dt);
    g.storm = s.level;
    g.env.setStorm(s.level * 0.9);
    if (s.level > 0.05) {
      if (!this.windLoop) this.windLoop = g.audio.loop('storm_wind', { volume: 0 });
      this.windLoop?.setVolume(s.level * 0.8);
      // rain around view
      const cam = g.cam.target;
      const n = Math.floor(dt * 260 * s.level * g.fx.q);
      for (let i = 0; i < n; i++) {
        g.fx.p.emit({ additive: false, pos: _a.set(cam.x + rand(-28, 28), cam.y + rand(10, 18), cam.z + rand(-22, 22)), vel: _b.set(2, -24, 1), size: 0.05, life: 0.7, cell: ATLAS.SPARK, stretch: 0.03, color: [0.7, 0.75, 0.8, 0.35], color1: [0.7, 0.75, 0.8, 0.2] });
      }
      s.strikeT -= dt;
      if (s.strikeT <= 0 && s.level > 0.6) {
        s.strikeT = rand(1.2, 3.5);
        this.lightningStrike();
      }
    } else if (this.windLoop) {
      this.windLoop.stop(1);
      this.windLoop = null;
    }
  }

  lightningStrike() {
    const g = this.game;
    let p;
    const targets = g.enemies.filter((e) => e.alive && !e.air);
    if (targets.length && Math.random() < 0.7) {
      const e = targets[(Math.random() * targets.length) | 0];
      p = e.pos.clone();
    } else {
      const b = g.level.bounds;
      p = new THREE.Vector3(rand(b.minX, b.maxX), 0, rand(b.minZ, b.maxZ));
      p.y = g.level.groundHeight(p.x, p.z);
    }
    const top = p.clone().add(new THREE.Vector3(rand(-6, 6), 40, rand(-6, 6)));
    g.fx.lightning(top, p, new THREE.Color(2.5, 3, 6), 0.35, 0.4, 4);
    g.fx.explosion(p, 0.6, { debris: false });
    g.fx.energyBurst(p, [2, 3, 6], 1.5);
    g.weapons.splash(p, 1.8, 180, 'electric', null);
    g.env.strike(1);
    g.screenFlash(0.25, [0.8, 0.9, 1]);
    g.weapons.after(rand(0.1, 0.5), () => g.audio.play('thunder', { x: p.x, z: p.z, volume: 1 }));
  }

  clear() {
    this.active.length = 0;
    this.windLoop?.stop(0.2);
    this.windLoop = null;
  }
}
