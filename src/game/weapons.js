// Weapon behaviours + projectiles for both towers and enemies.
import * as THREE from 'three';
import { WARHEADS } from './defs.js';
import { createModelMaterial } from '../core/materials.js';
import { Mesher, PAL } from '../core/modeling.js';
import { ATLAS } from '../core/textures.js';
import { rand, clamp } from '../core/util.js';
import { WATER_LEVEL } from '../world/level.js';

/** Most units a single piercing beam (Lance, Pulse Laser, Railgun) can hit. */
const MAX_PIERCE = 6;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();

let missileGeo = null, shellGeo = null, projMat = null;
function projAssets() {
  if (missileGeo) return;
  projMat = createModelMaterial({ panelScale: 0 });
  projMat.userData.uniforms.uPanelScale.value = 0;
  let m = new Mesher();
  m.cyl(0.045, 0.045, 0.42, { r3: [Math.PI / 2, 0, 0], c: 0xd0ccc0, m: 0.3, ro: 0.4, seg: 8 });
  m.cone(0.045, 0.12, { p: [0, 0, 0.27], r3: [Math.PI / 2, 0, 0], c: PAL.red, m: 0.2, ro: 0.4, seg: 8 });
  for (let i = 0; i < 4; i++) m.box(0.015, 0.14, 0.1, { p: [0, 0, -0.17], r3: [0, 0, (i * Math.PI) / 2], c: 0x404040, m: 0.5, ro: 0.5, bevel: 0 });
  m.cyl(0.035, 0.035, 0.03, { p: [0, 0, -0.22], r3: [Math.PI / 2, 0, 0], c: 0xffa040, m: 0, ro: 0.3, e: 4, seg: 8 });
  missileGeo = m.build();
  missileGeo.userData.cached = true;
  m = new Mesher();
  m.sphere(0.09, { c: 0x2a2a2a, m: 0.6, ro: 0.5, seg: 8, segV: 6 });
  shellGeo = m.build();
  shellGeo.userData.cached = true;
}

const SHELL_COLOR = { r: 6, g: 3.6, b: 1.5 };
const SHARD_COLOR = { r: 6, g: 1.4, b: 7 };

export class Weapons {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pools = [];
    this.timers = [];
    projAssets();
  }

  /** Run fn after `sec` seconds of game time (respects pause and game speed). */
  after(sec, fn) {
    this.timers.push({ t: sec, fn });
  }

  get fx() {
    return this.game.fx;
  }
  get audio() {
    return this.game.audio;
  }

  // ------------------------------------------------------------ damage helpers
  hit(target, base, warhead, src) {
    if (!target || !target.alive || !(base > 0)) return;
    const eff = WARHEADS[warhead][target.armor] ?? 1;
    let dmg = base * eff * (src ? src.dmgMul(target) : 1);
    const gm = src ? src.stats.groundMul ?? src.def.groundMul : 0;
    if (gm && !target.air) dmg *= gm;
    const dealt = target.damage(dmg, warhead, src);
    if (src) src.damageDealt += dealt;
  }

  splash(pos, radius, base, warhead, src, opts = {}) {
    const g = this.game;
    if (!(radius > 0) || !(base > 0)) return; // a missing radius must never become NaN damage
    for (const e of g.enemies) {
      if (!e.alive) continue;
      if (e.air && !opts.air) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z) - e.radius * 0.5;
      if (d > radius) continue;
      const f = clamp(1 - Math.max(0, d) / radius, 0.35, 1);
      if (e.cloaked) e.revealT = Math.max(e.revealT, 1);
      this.hit(e, base * f, warhead, src);
    }
  }

  // ------------------------------------------------------------ tower weapons
  fireVulcan(b, t) {
    const rig = b.rig;
    b.barrel = ((b.barrel || 0) + 1) % rig.muzzles.length;
    const mz = rig.muzzles[b.barrel].getWorldPosition(_a);
    const aim = _b.copy(t.aimPoint).add(_c.set(rand(-0.15, 0.15), rand(-0.1, 0.1), rand(-0.15, 0.15)));
    const dir = _c.copy(aim).sub(mz).normalize();
    this.fx.muzzle(mz, dir, 0.45);
    this.fx.tracer(mz, aim, new THREE.Color(5, 3.6, 1.6), 0.045, 120);
    this.fx.impact(aim, 'bullet');
    this.hit(t, b.stats.dmg, 'bullet', b);
    rig.recoil[b.barrel].position.z = -0.04;
    if ((b.shotN = (b.shotN || 0) + 1) % 3 === 0) this.audio.play('mg', { x: b.pos.x, z: b.pos.z, volume: 0.55 });
  }

  fireCannon(b, t) {
    const rig = b.rig;
    rig.muzzles.forEach((m, i) => {
      const mz = m.getWorldPosition(new THREE.Vector3());
      const dir = new THREE.Vector3().copy(t.aimPoint).sub(mz).normalize();
      this.fx.muzzle(mz, dir, 1.1);
      rig.recoil[i].position.z = -rig.recoilDist;
      const target = t.aimPoint.clone().addScaledVector(t.vel, mz.distanceTo(t.aimPoint) / 45);
      this.shell(mz, target, 45, () => {
        this.fx.explosion(target, 0.55, { debris: false, scorch: false });
        this.hit(t, b.stats.dmg, 'ap', b);
        this.splash(target, b.def.splash, b.stats.dmg * 0.3, 'ap', b);
        this.audio.play('impact_small', { x: target.x, z: target.z, volume: 0.6 });
      });
    });
    this.audio.play('cannon', { x: b.pos.x, z: b.pos.z });
    this.game.shakeAt(b.pos, 0.05);
  }

  fireMissile(b, t, k) {
    const rig = b.rig;
    const mz = rig.muzzles[k % rig.muzzles.length].getWorldPosition(new THREE.Vector3());
    const dir = _a.set(0, 0, 1).applyQuaternion(rig.pitch.getWorldQuaternion(new THREE.Quaternion()));
    this.fx.muzzle(mz, dir, 0.5, [1, 0.8, 0.5]);
    this.fx.smokePuff(mz, 0.6, [0.6, 0.6, 0.6, 0.5], 1.2);
    this.missile(mz, dir.clone().multiplyScalar(9), t, 22, () => {
      const p = t.alive ? t.aimPoint.clone() : this.lastPos;
      this.fx.explosion(p, t.air ? 0.6 : 0.5, { debris: false, scorch: !t.air });
      this.hit(t, b.stats.dmg, 'missile', b);
      this.audio.play('impact_small', { x: p.x, z: p.z, volume: 0.6 });
    });
    this.audio.play('missile_launch', { x: b.pos.x, z: b.pos.z, volume: 0.7 });
  }

  fireFlame(b, t) {
    // damage tick: everything inside a cone
    const rig = b.rig;
    const mz = rig.muzzles[0].getWorldPosition(_a);
    const dir = _b.copy(t.pos).sub(b.pos).setY(0).normalize();
    const R = b.range;
    for (const e of this.game.enemies) {
      if (!e.alive || e.air) continue;
      _c.copy(e.pos).sub(b.pos).setY(0);
      const d = _c.length();
      if (d > R + e.radius * 0.5) continue;
      if (_c.normalize().dot(dir) < 0.88 && d > 1.2) continue;
      this.hit(e, b.stats.dmg * 0.2, 'fire', b);
      if (e.alive) {
        e.burn = 3;
        e.burnDps = Math.max(e.burnDps, b.stats.burn * (b.dmgMul ? b.dmgMul() : 1));
        e.burnSrc = b;
      }
    }
    if (!b.flameSnd || this.game.time - b.flameSnd > 0.5) {
      b.flameSnd = this.game.time;
      this.audio.play('flame', { x: b.pos.x, z: b.pos.z, volume: 0.7 });
    }
  }

  flameVisual(b, t, dt) {
    const fx = this.fx;
    const rig = b.rig;
    for (const m of rig.muzzles) {
      const mz = m.getWorldPosition(_a);
      const dir = _b.copy(t.aimPoint).sub(mz).normalize();
      const R = b.range;
      const n = Math.ceil(dt * 70 * fx.q);
      for (let i = 0; i < n; i++) {
        const sp = rand(7, 10);
        const v = _c.copy(dir).multiplyScalar(sp).add(_d.set(rand(-1, 1), rand(-0.4, 0.6), rand(-1, 1)).multiplyScalar(sp * 0.12));
        fx.p.emit({ additive: true, pos: mz, vel: v, size: 0.2, size1: 1.2 + R * 0.08, life: (R / sp) * rand(0.8, 1.05), cell: Math.random() < 0.5 ? ATLAS.FLAME : ATLAS.FLAME2, rotV: rand(-3, 3), drag: 0.6, gravity: -1.5, color: [5, 2.6, 0.7, 1], color1: [1.5, 0.25, 0.04, 0] });
      }
      if (Math.random() < dt * 12 * fx.q) fx.smokePuff(_c.copy(mz).addScaledVector(dir, R * 0.8).setY(mz.y + 0.8), 1, [0.1, 0.09, 0.08, 0.45], 1.8);
      if (Math.random() < dt * 20) this.game.fx.lights.flash(_c.copy(mz).addScaledVector(dir, R * 0.4), 0xff7a2a, 10, 7, 0.12);
    }
  }

  fireArtillery(b, t) {
    const rig = b.rig;
    rig.muzzles.forEach((m, i) => {
      const mz = m.getWorldPosition(new THREE.Vector3());
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()));
      this.fx.muzzle(mz, dir, 1.6);
      for (let k = 0; k < 4; k++) this.fx.smokePuff(mz, 1.2, [0.5, 0.48, 0.45, 0.55], 2.5, _c.copy(dir).multiplyScalar(rand(1, 3)));
      rig.recoil[i].position.z = -rig.recoilDist;
      const dist = mz.distanceTo(t.pos);
      const flight = 1.1 + dist * 0.06;
      const target = t.pos.clone().addScaledVector(t.vel, flight + 0.1).add(new THREE.Vector3(rand(-0.4, 0.4), 0, rand(-0.4, 0.4)));
      target.y = this.game.level.groundHeight(target.x, target.z);
      this.lob(mz, target, flight, () => {
        this.fx.explosion(target, 1.35, { normal: this.game.level.terrainNormal(target.x, target.z) });
        this.splash(target, b.def.splash, b.stats.dmg, 'he', b);
        this.audio.play('explosion_large', { x: target.x, z: target.z, volume: 0.85 });
        this.game.shakeAt(target, 0.25);
      });
    });
    this.audio.play('artillery_fire', { x: b.pos.x, z: b.pos.z });
    this.game.shakeAt(b.pos, 0.12);
  }

  fireArc(b, t) {
    const g = this.game;
    const start = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const hitList = [t];
    let cur = t;
    const chain = b.stats.chain;
    while (hitList.length < chain) {
      // Storm Pylons: seawater carries the discharge, so chains jump further between ships
      let best = null, bd = b.type === 'tesla' && cur.pos.y < WATER_LEVEL + 0.3 ? 5.6 : 3.8;
      for (const e of g.enemies) {
        if (!e.targetable || e.air || hitList.includes(e)) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      if (!best) break;
      hitList.push(best);
      cur = best;
    }
    let from = start;
    let dmg = b.stats.dmg;
    const col = new THREE.Color(1.6, 2.6, 5.5);
    hitList.forEach((e, i) => {
      const to = e.aimPoint.clone();
      this.fx.lightning(from, to, col, i === 0 ? 0.14 : 0.1, 0.26, i === 0 ? 3 : 1);
      this.fx.energyBurst(to, [1.5, 2.6, 5], 0.7);
      this.hit(e, dmg, 'electric', b);
      if (e.alive && !e.infantry) e.slowT = Math.max(e.slowT, 0.4);
      dmg *= 0.85;
      from = to;
    });
    this.fx.lights.flash(start, 0x80c8ff, 18, 10, 0.25);
    this.fx.energyBurst(start, [1.5, 2.6, 5], 1.2);
    this.audio.play('tesla_zap', { x: b.pos.x, z: b.pos.z });
  }

  /**
   * Shorten a piercing beam where it meets the ground or the sea beyond its target. It never stops short of
   * the target: a ship sits below the bank behind it, so clipping at the bank's height would miss the ship.
   */
  clipBeam(start, end, aim) {
    const gy = Math.max(this.game.level.terrainHeight(end.x, end.z), WATER_LEVEL);
    if (end.y >= gy) return end;
    const len = Math.max(1e-3, start.distanceTo(end));
    const tt = (start.y - gy) / Math.max(1e-3, start.y - end.y);
    return end.lerpVectors(start, end.clone(), clamp(tt, Math.min(1, start.distanceTo(aim) / len), 1));
  }

  /**
   * Ground units a piercing beam from `start` to `end` passes through: the aimed target first, then the
   * others in order along the beam, at most MAX_PIERCE in all. `k` is each unit's place in that order.
   */
  pierced(start, end, target, pad, radiusMul) {
    const ab = _a.copy(end).sub(start);
    const len2 = Math.max(1e-6, ab.lengthSq());
    const hits = [];
    for (const e of this.game.enemies) {
      if (!e.alive || e.air) continue;
      const p = e.aimPoint;
      const tp = clamp(_b.copy(p).sub(start).dot(ab) / len2, 0, 1);
      if (_c.copy(start).addScaledVector(ab, tp).distanceTo(p) < pad + e.radius * radiusMul) hits.push({ e, tp: e === target ? -1 : tp });
    }
    hits.sort((x, y) => x.tp - y.tp);
    return hits.slice(0, MAX_PIERCE).map((h, k) => ({ e: h.e, k }));
  }

  /** Requiem Cannon: one heavy beam that also strips a share of the target's maximum armour (half on bosses). */
  fireRequiem(b, t) {
    const s = b.stats;
    const start = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const end = t.aimPoint.clone();
    let mul = 1;
    if (s.crescendo) {
      b.crescendoN = b.lastRequiemTarget === t ? Math.min(3, (b.crescendoN || 0) + 1) : 0;
      b.lastRequiemTarget = t;
      mul = 1 + s.crescendo * b.crescendoN;
    }
    if (b.rig.recoil?.length) b.rig.recoil.forEach((r) => (r.position.z = -(b.rig.recoilDist || 0.15)));
    this.fx.muzzle(start, end.clone().sub(start).normalize(), 1.2, [0.8, 0.7, 1.2]);
    this.fx.beam(start, end, new THREE.Color(3.2, 2.6, 7), 0.55 + 0.1 * (mul - 1), 0.6);
    this.fx.beam(start, end, new THREE.Color(5, 5, 6.5), 0.16, 0.45);
    this.hit(t, (s.dmg + s.pct * t.maxHp * (t.boss ? 0.5 : 1)) * mul, 'resonance', b);
    this.fx.explosion(end, 1.0, { debris: false });
    this.fx.shockwave(end, 2.6, [2.2, 1.8, 4, 0.9], 0.5);
    this.fx.sparks(end, 14, [3, 2.6, 6], 7);
    this.fx.lights.flash(start, 0xc8b8ff, 30, 12, 0.4);
    this.fx.lights.flash(end, 0xb0a0ff, 28, 10, 0.4);
    this.audio.play('orbital_fire', { x: b.pos.x, z: b.pos.z, volume: 0.6 });
    this.game.shakeAt(end, 0.25);
  }

  fireLance(b, t) {
    const g = this.game;
    const start = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const aim = t.aimPoint.clone();
    const dir = aim.clone().sub(start).normalize();
    // pierce: extend along direction until ground / range
    const flat = Math.hypot(dir.x, dir.z);
    const len = Math.min(b.range * 1.05 / Math.max(flat, 0.3), start.distanceTo(aim) + 4);
    const end = start.clone().addScaledVector(dir, len);
    this.clipBeam(start, end, aim);
    const col = new THREE.Color(6, 2.6, 0.7);
    this.fx.beam(start, end, col, 0.32, 0.45);
    this.fx.beam(start, end, new THREE.Color(4, 4, 3.5), 0.1, 0.3);
    // damage along the beam: the target in full, then a few units behind it at falling strength
    for (const { e, k } of this.pierced(start, end, t, 0.55, 0.5)) {
      this.hit(e, b.stats.dmg * (k === 0 ? 1 : 0.7 * Math.pow(0.8, k - 1)), 'laser', b);
      this.fx.sparks(e.aimPoint, 6, [6, 3, 1], 5);
    }
    this.fx.explosion(end, 0.5, { debris: false });
    this.fx.p.emit({ additive: true, pos: start, size: 1, size1: 2.4, life: 0.3, cell: ATLAS.STAR, color: [6, 3, 1, 1], color1: [2, 0.5, 0.1, 0] });
    this.fx.lights.flash(start, 0xff9a40, 25, 12, 0.35);
    this.fx.lights.flash(end, 0xff7a20, 20, 8, 0.3);
    this.audio.play('laser_fire', { x: b.pos.x, z: b.pos.z });
    g.shakeAt(end, 0.1);
  }

  // ------------------------------------------------------------ specialisations
  fireFlak(b, t) {
    const rig = b.rig;
    b.barrel = ((b.barrel || 0) + 1) % rig.muzzles.length;
    const mz = rig.muzzles[b.barrel].getWorldPosition(new THREE.Vector3());
    const dir = _a.copy(t.aimPoint).sub(mz).normalize();
    this.fx.muzzle(mz, dir, 0.8, [1, 0.8, 0.5]);
    rig.recoil[b.barrel] && (rig.recoil[b.barrel].position.z = -rig.recoilDist);
    const dist = mz.distanceTo(t.aimPoint);
    const aim = t.aimPoint.clone().addScaledVector(t.vel, dist / 70).add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.2, 0.4), rand(-0.4, 0.4)));
    const st = b.stats;
    this.shell(mz, aim, 70, () => {
      const fx = this.fx;
      fx.p.emit({ additive: true, pos: aim, size: 0.9, size1: 2.2, life: 0.12, cell: ATLAS.STAR, color: [6, 4, 2, 1], color1: [2, 0.6, 0.1, 0] });
      for (let i = 0; i < 3; i++) fx.smokePuff(aim, 1.1, [0.08, 0.08, 0.08, 0.75], 2.2, _b.set(rand(-0.4, 0.4), rand(-0.1, 0.3), rand(-0.4, 0.4)));
      fx.sparks(aim, 8, [6, 3.5, 1.2], 7);
      // airburst: hurts every aircraft in the burst, and ground units below
      for (const e of this.game.enemies) {
        if (!e.alive) continue;
        const d = e.aimPoint.distanceTo(aim);
        if (d < st.splash) this.hit(e, st.dmg * (1 - d / st.splash * 0.5), 'flak', b);
      }
      this.audio.play('flak_burst', { x: aim.x, z: aim.z, volume: 0.6 });
    });
    this.audio.play('flak', { x: b.pos.x, z: b.pos.z, volume: 0.75 });
  }

  fireRail(b, t) {
    const g = this.game, rig = b.rig;
    const start = rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const aim = t.aimPoint.clone();
    const dir = aim.clone().sub(start).normalize();
    const flat = Math.hypot(dir.x, dir.z);
    const len = Math.min(b.range * 1.1 / Math.max(flat, 0.3), start.distanceTo(aim) + 8);
    const end = start.clone().addScaledVector(dir, len);
    this.clipBeam(start, end, aim);
    this.fx.beam(start, end, new THREE.Color(1.2, 2.6, 5), 0.22, 0.35);
    this.fx.beam(start, end, new THREE.Color(3.5, 3.8, 4.2), 0.06, 0.22);
    // corkscrew trail
    const seg = end.clone().sub(start);
    const L = seg.length();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();
    for (let i = 0; i < L * 3; i++) {
      const tt = i / (L * 3);
      const a = tt * L * 4;
      const p = start.clone().addScaledVector(seg, tt).addScaledVector(side, Math.cos(a) * 0.18).addScaledVector(up, Math.sin(a) * 0.18);
      this.fx.p.emit({ additive: true, pos: p, vel: _b.set(rand(-0.2, 0.2), rand(0, 0.4), rand(-0.2, 0.2)), size: 0.12, size1: 0.02, life: rand(0.3, 0.6), cell: ATLAS.SOFTDOT, color: [1.2, 2.4, 5, 1], color1: [0.3, 0.6, 2, 0] });
    }
    for (const { e, k } of this.pierced(start, end, t, 0.38, 0.4)) {
      this.hit(e, b.stats.dmg * (k === 0 ? 1 : Math.pow(0.8, k)), 'rail', b);
      this.fx.sparks(e.aimPoint, 8, [2, 3.5, 6], 6);
      this.fx.impact(e.aimPoint, 'bullet');
    }
    this.fx.explosion(end, 0.45, { debris: false });
    this.fx.muzzle(start, dir, 1.3, [0.5, 0.8, 1]);
    rig.recoil.forEach((r) => (r.position.z = -rig.recoilDist));
    this.fx.lights.flash(start, 0x80c0ff, 18, 10, 0.25);
    g.shakeAt(b.pos, 0.12);
  }

  fireSwarm(b, t) {
    const g = this.game, rig = b.rig, st = b.stats;
    // distribute missiles across distinct targets in range
    const R2 = b.range * b.range;
    const cands = g.enemies.filter((e) => e.targetable && (e.air ? b.def.air : b.def.ground) && (e.pos.x - b.pos.x) ** 2 + (e.pos.z - b.pos.z) ** 2 <= R2);
    cands.sort((a, c) => (c.air ? 1 : 0) - (a.air ? 1 : 0) || a.remaining - c.remaining);
    if (!cands.length) cands.push(t);
    for (let k = 0; k < st.salvo; k++) {
      const target = cands[k % cands.length];
      this.after(k * 0.055, () => {
        if (!b.alive) return;
        const mz = rig.muzzles[k % rig.muzzles.length].getWorldPosition(new THREE.Vector3());
        const v = new THREE.Vector3(rand(-3, 3), rand(5, 8), rand(-3, 3));
        this.missile(mz, v, target, 20, () => {
          const p = target.alive ? target.aimPoint.clone() : this.lastPos;
          this.fx.explosion(p, 0.38, { debris: false, scorch: false });
          this.hit(target, st.dmg, 'missile', b);
        }, false, 0.7);
        this.fx.smokePuff(mz, 0.4, [0.6, 0.6, 0.6, 0.4], 1);
      });
    }
    this.audio.play('swarm_launch', { x: b.pos.x, z: b.pos.z, volume: 0.85 });
  }

  fireNapalm(b, t) {
    const rig = b.rig, st = b.stats;
    const mz = rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.muzzles[0].getWorldQuaternion(new THREE.Quaternion()));
    this.fx.muzzle(mz, dir, 1.0, [1, 0.6, 0.2]);
    rig.recoil.forEach((r) => (r.position.z = -rig.recoilDist));
    const flight = 0.9 + mz.distanceTo(t.pos) * 0.05;
    const target = t.pos.clone().addScaledVector(t.vel, flight);
    // keep the pool on the road the target is driving on
    target.y = this.game.level.groundHeight(target.x, target.z);
    this.lob(mz, target, flight, () => {
      this.fx.explosion(target, 0.8, { debris: false, scorch: true });
      this.splash(target, st.poolR, st.dmg, 'fire', b);
      this.pools.push({ pos: target.clone(), r: st.poolR, t: st.poolTime, life: st.poolTime, dps: st.poolDps * b.dmgMul(), burn: st.burn, src: b, sound: this.audio.loop('fire_crackle', { x: target.x, z: target.z, volume: 0.6 }) });
      this.audio.play('napalm', { x: target.x, z: target.z });
      this.fx.decals.add(target, st.poolR * 2.2, this.game.level.terrainNormal(target.x, target.z), 25);
    }, { glow: true });
    this.audio.play('mortar_fire', { x: b.pos.x, z: b.pos.z, volume: 0.8 });
  }

  fireCluster(b, t) {
    const g = this.game, rig = b.rig, st = b.stats;
    const mz = rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.muzzles[0].getWorldQuaternion(new THREE.Quaternion()));
    this.fx.muzzle(mz, dir, 1.6);
    for (let k = 0; k < 3; k++) this.fx.smokePuff(mz, 1.2, [0.5, 0.48, 0.45, 0.55], 2.5, _c.copy(dir).multiplyScalar(rand(1, 3)));
    rig.recoil.forEach((r) => (r.position.z = -rig.recoilDist));
    const flight = 1.1 + mz.distanceTo(t.pos) * 0.06;
    const center = t.pos.clone().addScaledVector(t.vel, flight + 0.4);
    const burst = center.clone().setY(g.level.groundHeight(center.x, center.z) + 4.5);
    this.lob(mz, burst, flight, () => {
      this.fx.p.emit({ additive: true, pos: burst, size: 1.4, size1: 3, life: 0.15, cell: ATLAS.STAR, color: [6, 4, 2, 1], color1: [2, 0.6, 0.1, 0] });
      this.fx.smokePuff(burst, 1.6, [0.15, 0.14, 0.13, 0.7], 2.5);
      this.audio.play('cluster_pop', { x: burst.x, z: burst.z });
      for (let i = 0; i < st.bomblets; i++) {
        const a = (i / st.bomblets) * Math.PI * 2 + rand(-0.3, 0.3), r = rand(0.6, st.spread);
        const p = new THREE.Vector3(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
        p.y = g.level.groundHeight(p.x, p.z);
        this.lob(burst, p, rand(0.35, 0.6), () => {
          this.fx.explosion(p, 0.6, { debris: false, normal: g.level.terrainNormal(p.x, p.z) });
          this.splash(p, 1.4, st.dmg, 'he', b);
        }, { small: true });
      }
    });
    this.audio.play('artillery_fire', { x: b.pos.x, z: b.pos.z });
    g.shakeAt(b.pos, 0.12);
  }

  fireEmp(b, t) {
    const g = this.game, st = b.stats;
    const origin = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const ground = b.pos.clone();
    const R = b.range;
    this.fx.shockwave(ground, R * 1.05, [1.2, 2.6, 6, 1], 0.6);
    this.fx.shockwave(ground, R * 0.6, [2, 3.5, 6, 0.8], 0.35);
    this.fx.energyBurst(origin, [1.2, 2.4, 6], 2);
    this.fx.lights.flash(origin, 0x6ab8ff, 30, R * 1.5, 0.4);
    let n = 0;
    for (const e of g.enemies) {
      if (!e.alive || e.air) continue;
      if (Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) > R) continue;
      this.hit(e, st.dmg, 'emp', b);
      if (e.alive && !e.infantry && !e.boss) e.stunT = Math.max(e.stunT || 0, st.stun);
      else if (e.alive && e.boss) e.stunT = Math.max(e.stunT || 0, st.stun * 0.3);
      if (n++ < 6) this.fx.lightning(origin, e.aimPoint.clone(), new THREE.Color(1.2, 2.2, 6), 0.08, 0.2, 0);
    }
    this.audio.play('emp_pulse', { x: b.pos.x, z: b.pos.z });
    g.shakeAt(b.pos, 0.08);
  }

  firePrism(b, t) {
    const g = this.game, st = b.stats;
    const start = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const p0 = t.aimPoint.clone();
    const cA = new THREE.Color(4, 1.4, 5.5), cB = new THREE.Color(1.4, 3.6, 5.5), cW = new THREE.Color(4, 4, 4);
    this.fx.beam(start, p0, cA, 0.28, 0.45);
    this.fx.beam(start, p0, cW, 0.08, 0.3);
    this.hit(t, st.dmg, 'laser', b);
    this.fx.explosion(p0, 0.5, { debris: false });
    // refract into secondary beams
    const others = g.enemies
      .filter((e) => e !== t && e.targetable && !e.air && e.pos.distanceTo(t.pos) < 5.5)
      .sort((a, c) => a.pos.distanceTo(t.pos) - c.pos.distanceTo(t.pos))
      .slice(0, st.split);
    others.forEach((e, i) => {
      const p = e.aimPoint.clone();
      this.fx.beam(p0, p, i % 2 ? cB : cA, 0.16, 0.35);
      this.hit(e, st.dmg * st.splitMul, 'laser', b);
      this.fx.sparks(p, 6, [4, 2, 6], 5);
    });
    this.fx.p.emit({ additive: true, pos: p0, size: 1.2, size1: 2.6, life: 0.3, cell: ATLAS.STAR, color: [4, 2.4, 6, 1], color1: [1, 0.4, 2, 0] });
    this.fx.lights.flash(start, 0xd080ff, 22, 12, 0.35);
    this.fx.lights.flash(p0, 0xa070ff, 18, 8, 0.3);
    this.audio.play('prism_split', { x: b.pos.x, z: b.pos.z });
    g.shakeAt(p0, 0.08);
  }

  updatePools(dt) {
    const g = this.game, fx = this.fx;
    for (let i = 0; i < this.pools.length; i++) {
      const pl = this.pools[i];
      pl.t -= dt;
      if (pl.t <= 0) {
        pl.sound?.stop(0.6);
        this.pools.splice(i--, 1);
        continue;
      }
      const k = Math.min(1, pl.t / 1.2);
      // flames licking across the pool
      const n = dt * 26 * fx.q * k;
      for (let j = 0; j < n || Math.random() < n - j; j++) {
        const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * pl.r;
        const x = pl.pos.x + Math.cos(a) * r, z = pl.pos.z + Math.sin(a) * r;
        fx.fire(_a.set(x, g.level.groundHeight(x, z) + 0.1, z), rand(0.6, 1.2) * k);
        if (j > 6) break;
      }
      if (Math.random() < dt * 3 * fx.q) fx.smokePuff(_a.copy(pl.pos).setY(pl.pos.y + 1), 1.2, [0.09, 0.08, 0.07, 0.5], 3);
      if (Math.random() < dt * 6) fx.lights.flash(_a.copy(pl.pos).setY(pl.pos.y + 0.8), 0xff7020, 8 * k, 6, 0.25);
      for (const e of g.enemies) {
        if (!e.alive || e.air) continue;
        if (Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) > pl.r + e.radius * 0.3) continue;
        this.hit(e, pl.dps * dt, 'fire', null);
        if (e.alive) {
          e.burn = Math.max(e.burn, 2);
          e.burnDps = Math.max(e.burnDps, pl.burn);
          e.burnSrc = pl.src;
        }
      }
    }
  }

  // ------------------------------------------------------------ torpedoes
  /** Launched off the shore battery, splashes down, then runs along the surface and homes on the target. */
  fireTorpedo(b, t, k = 0) {
    const st = b.stats;
    const mz = b.rig.muzzles[k % b.rig.muzzles.length].getWorldPosition(new THREE.Vector3());
    const dx = t.pos.x - mz.x, dz = t.pos.z - mz.z, d = Math.hypot(dx, dz) || 1;
    const lead = Math.min(2.4, d * 0.35);
    const entry = new THREE.Vector3(mz.x + (dx / d) * lead, WATER_LEVEL, mz.z + (dz / d) * lead);
    this.fx.muzzle(mz, new THREE.Vector3(dx / d, 0.25, dz / d), 0.6, [0.9, 0.95, 1]);
    this.fx.smokePuff(mz, 0.6, [0.6, 0.62, 0.65, 0.4], 1.2);
    this.audio.play('missile_launch', { x: mz.x, z: mz.z, volume: 0.55 });
    if (b.rig.recoil?.length) b.rig.recoil[k % b.rig.recoil.length].position.z = -0.15;
    // the torpedo leaves its tube; a fresh one is loaded part-way through the reload
    const nose = b.rig.torpedoes?.length ? b.rig.torpedoes[k % b.rig.torpedoes.length] : null;
    if (nose) {
      nose.visible = false;
      this.after(Math.min(1.4, 0.6 / Math.max(0.1, st.rof)), () => (nose.visible = true));
    }
    const dmg = st.dmg * b.dmgMul(t);
    this.lob(mz, entry, 0.32, () => {
      this.fx.splash(entry, 0.45);
      this.runTorpedo(entry, t, st.fast ? 15 : 8.5, dmg, b, !!st.fast);
    }, { small: true });
  }

  runTorpedo(from, target, speed, dmg, src, fast) {
    const fx = this.fx;
    const p = { pos: from.clone(), last: target.pos.clone(), life: 7, alive: true };
    p.update = (dt) => {
      if (!p.alive) return false;
      p.life -= dt;
      if (target.alive) p.last.copy(target.pos);
      const dx = p.last.x - p.pos.x, dz = p.last.z - p.pos.z, d = Math.hypot(dx, dz);
      const step = speed * dt;
      if (d <= step + 0.45 || p.life <= 0) {
        const at = p.pos.set(p.last.x, WATER_LEVEL, p.last.z);
        fx.splash(at, fast ? 1.6 : 1.1);
        fx.explosion(at.clone().setY(WATER_LEVEL + 0.25), fast ? 1.1 : 0.7, { debris: false, scorch: false });
        this.audio.play(fast ? 'explosion_large' : 'explosion_medium', { x: at.x, z: at.z, volume: 0.8 });
        if (target.alive && d < 2) {
          // the warhead's own multiplier already ran in fireTorpedo; apply armour effectiveness only
          const eff = WARHEADS.torpedo[target.armor] ?? 1;
          const dealt = target.damage(dmg * eff, 'torpedo', src);
          if (src) src.damageDealt += dealt;
        }
        return false;
      }
      p.pos.x += (dx / d) * step;
      p.pos.z += (dz / d) * step;
      // a white wake line on the surface, and a glowing cavity for the supercavitator
      if (Math.random() < dt * 45 * fx.q) fx.p.emit({ additive: false, pos: _a.set(p.pos.x, WATER_LEVEL + 0.03, p.pos.z), size: 0.18, size1: 0.7, life: 1.3, cell: ATLAS.DUST, stretch: -1, color: [0.95, 0.98, 1, 0.75], color1: [0.9, 0.95, 1, 0] });
      if (fast && Math.random() < dt * 40 * fx.q) fx.p.emit({ additive: true, pos: _a.set(p.pos.x, WATER_LEVEL + 0.08, p.pos.z), size: 0.35, size1: 0.1, life: 0.15, cell: ATLAS.GLOW, color: [1.5, 2.6, 4, 1], color1: [0.4, 0.8, 2, 0] });
      return true;
    };
    this.list.push(p);
  }

  // ------------------------------------------------------------ enemy weapons
  enemyFire(e, target, w) {
    const g = this.game;
    const mz = e.muzzlePoint(e.shot = (e.shot || 0) + 1, new THREE.Vector3());
    const aim = target.pos.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(0.4, target.topY * 0.6), rand(-0.4, 0.4)));
    const dir = aim.clone().sub(mz).normalize();
    const dmg = w.dmg * g.diff.enemyDmg;
    switch (w.kind) {
      case 'rifle':
      case 'mg':
        this.fx.muzzle(mz, dir, 0.3, [1, 0.5, 0.3]);
        this.fx.tracer(mz, aim, new THREE.Color(5, 1.6, 1.0), 0.035, 90);
        this.fx.impact(aim, 'bullet');
        target.takeDamage(dmg);
        if (Math.random() < 0.4) this.audio.play('rifle', { x: mz.x, z: mz.z, volume: 0.45 });
        break;
      case 'cannon':
        this.fx.muzzle(mz, dir, 0.8, [1, 0.6, 0.3]);
        if (e.rig?.recoil?.length) e.rig.recoil.forEach((r) => (r.position.z = -0.15));
        this.shell(mz, aim, 35, () => {
          this.fx.explosion(aim, 0.5, { debris: false, scorch: false });
          target.takeDamage(dmg);
        });
        this.audio.play('enemy_cannon', { x: mz.x, z: mz.z, volume: 0.8 });
        break;
      case 'mortar': {
        this.fx.muzzle(mz, new THREE.Vector3(0, 1, 0), 1.2, [1, 0.6, 0.3]);
        for (let k = 0; k < 3; k++) this.fx.smokePuff(mz, 1, [0.4, 0.38, 0.36, 0.5], 2.2);
        if (e.rig?.recoil?.length) e.rig.recoil.forEach((r) => (r.position.z = -0.2));
        const to = target.pos.clone().add(new THREE.Vector3(rand(-0.8, 0.8), 0, rand(-0.8, 0.8)));
        to.y = this.game.level.groundHeight(to.x, to.z);
        const flight = 1.6 + mz.distanceTo(to) * 0.05;
        this.audio.play('mortar_fire', { x: mz.x, z: mz.z });
        this.after(Math.max(0, flight - 1.2), () => this.audio.play('shell_incoming', { x: to.x, z: to.z, volume: 0.8 }));
        this.lob(mz, to, flight, () => {
          this.fx.explosion(to, 1.0, { normal: this.game.level.terrainNormal(to.x, to.z) });
          this.audio.play('explosion_medium', { x: to.x, z: to.z });
          for (const b of g.buildings) {
            const d = Math.hypot(b.pos.x - to.x, b.pos.z - to.z) - b.size * 0.6;
            if (d < 1.6) b.takeDamage(dmg * (d < 0.5 ? 1 : 0.6));
          }
          for (const f of g.friendlies) if (f.alive && Math.hypot(f.pos.x - to.x, f.pos.z - to.z) < 1.8) f.takeDamage(dmg);
          g.shakeAt(to, 0.25);
        }, { small: false });
        break;
      }
      case 'bomb': {
        // the Dreadnought drops a stick of bombs on whatever it is crossing
        const n = e.enraged ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const to = target.pos.clone().add(new THREE.Vector3(rand(-1.2, 1.2), 0, rand(-1.2, 1.2)));
          to.y = g.level.groundHeight(to.x, to.z);
          const from = e.muzzlePoint(k, new THREE.Vector3());
          this.after(k * 0.22, () => {
            this.lob(from, to, 0.9, () => {
              this.fx.explosion(to, 1.1, { normal: g.level.terrainNormal(to.x, to.z) });
              this.audio.play('explosion_medium', { x: to.x, z: to.z });
              g.damageStructures(to, 1.9, dmg);
              g.shakeAt(to, 0.3);
            }, { small: false });
          });
        }
        this.audio.play('bomb_whistle', { x: mz.x, z: mz.z, volume: 0.7 });
        break;
      }
      // ---- the Shardborn fire light, not metal: magenta bolts, crystal shells, falling shards
      case 'shard':
        this.fx.tracer(mz, aim, new THREE.Color(5.5, 1.4, 6.5), w.dmg > 10 ? 0.09 : 0.045, 70);
        this.fx.sparks(aim, 3, [4, 1.2, 5], 3.5);
        target.takeDamage(dmg);
        if (Math.random() < 0.35) this.audio.play('laser_fire', { x: mz.x, z: mz.z, volume: 0.25 });
        break;
      case 'shardcannon':
        this.fx.energyBurst(mz, [3.5, 1, 4.5], 0.45);
        this.shell(mz, aim, 30, () => {
          this.fx.energyBurst(aim, [4, 1.2, 5], 0.8);
          this.fx.sparks(aim, 8, [4.5, 1.5, 5.5], 5);
          target.takeDamage(dmg);
        }, SHARD_COLOR);
        this.audio.play('enemy_cannon', { x: mz.x, z: mz.z, volume: 0.7 });
        break;
      case 'shardmortar': {
        this.fx.energyBurst(mz, [3.5, 1, 4.5], 0.9);
        const to = target.pos.clone().add(new THREE.Vector3(rand(-0.8, 0.8), 0, rand(-0.8, 0.8)));
        to.y = this.game.level.groundHeight(to.x, to.z);
        const flight = 1.6 + mz.distanceTo(to) * 0.05;
        this.audio.play('mortar_fire', { x: mz.x, z: mz.z, volume: 0.8 });
        this.lob(mz, to, flight, () => {
          this.fx.energyBurst(to, [5, 1.4, 6], 1.6);
          this.fx.sparks(to, 16, [4.5, 1.4, 5.5], 7);
          this.fx.shockwave(to, 2.2, [2.4, 0.6, 3, 1], 0.35);
          this.fx.lights.flash(to, 0xd85cff, 14, 7, 0.3);
          this.audio.play('explosion_medium', { x: to.x, z: to.z, volume: 0.8 });
          for (const b of g.buildings) {
            const d = Math.hypot(b.pos.x - to.x, b.pos.z - to.z) - b.size * 0.6;
            if (d < 1.6) b.takeDamage(dmg * (d < 0.5 ? 1 : 0.6));
          }
          for (const f of g.friendlies) if (f.alive && Math.hypot(f.pos.x - to.x, f.pos.z - to.z) < 1.8) f.takeDamage(dmg);
          if (g.hero?.alive && Math.hypot(g.hero.pos.x - to.x, g.hero.pos.z - to.z) < 1.8) g.hero.takeDamage(dmg);
          g.shakeAt(to, 0.25);
        }, { small: false, shard: true });
        break;
      }
      case 'rocket':
        this.fx.smokePuff(mz, 0.4, [0.6, 0.6, 0.6, 0.4], 1);
        this.missile(mz, dir.clone().multiplyScalar(6), { alive: true, aimPoint: aim, pos: aim, isStatic: true }, 14, () => {
          this.fx.explosion(aim, 0.45, { debris: false, scorch: false });
          target.takeDamage(dmg);
        }, true);
        this.audio.play('enemy_rocket', { x: mz.x, z: mz.z, volume: 0.6 });
        break;
    }
  }

  // ------------------------------------------------------------ projectiles
  shell(from, to, speed, onHit, color = SHELL_COLOR) {
    const p = { pos: from.clone(), to: to.clone(), dir: to.clone().sub(from).normalize(), left: from.distanceTo(to), speed, onHit, alive: true };
    const fx = this.fx;
    fx.ribbons.add({
      age: 0,
      life: 10,
      draw(r, t, cam) {
        if (!p.alive) {
          this.age = this.life;
          return;
        }
        _e.copy(p.pos).addScaledVector(p.dir, -0.9);
        r.quad(_e, p.pos, color === SHELL_COLOR ? 0.09 : 0.14, color, 1, cam);
      },
    });
    p.update = (dt) => {
      const step = p.speed * dt;
      if (step >= p.left) {
        p.pos.copy(p.to);
        p.alive = false;
        p.onHit();
        return false;
      }
      p.pos.addScaledVector(p.dir, step);
      p.left -= step;
      return true;
    };
    this.list.push(p);
  }

  lob(from, to, flight, onHit, opts = {}) {
    const mesh = new THREE.Mesh(shellGeo, projMat);
    mesh.castShadow = !opts.small;
    if (opts.small) mesh.scale.setScalar(0.6);
    this.game.scene.add(mesh);
    const apex = Math.max(from.y, to.y) + 3 + from.distanceTo(to) * 0.35;
    const p = { t: 0, alive: true };
    const fx = this.fx;
    p.update = (dt) => {
      p.t += dt / flight;
      const t = Math.min(1, p.t);
      const x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
      // quadratic through apex
      const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * (apex * 2 - (from.y + to.y) / 2) + t * t * to.y;
      mesh.position.set(x, y, z);
      if (opts.glow) fx.p.emit({ additive: true, pos: mesh.position, size: 0.45, size1: 0.15, life: 0.12, cell: ATLAS.FLAME, color: [5, 2.2, 0.5, 1], color1: [1.5, 0.3, 0, 0] });
      if (opts.shard) fx.p.emit({ additive: true, pos: mesh.position, size: 0.6, size1: 0.12, life: 0.22, cell: ATLAS.GLOW, color: [4.2, 1.2, 5.2, 1], color1: [1.2, 0.3, 2.4, 0] });
      if (!opts.small && !opts.shard && Math.random() < dt * 30 * fx.q) fx.p.emit({ additive: false, pos: mesh.position, size: 0.18, size1: 0.6, life: 0.8, cell: ATLAS.SMOKE, color: [0.5, 0.5, 0.5, 0.35], color1: [0.6, 0.6, 0.6, 0], drag: 1 });
      if (t >= 1) {
        this.game.scene.remove(mesh);
        p.alive = false;
        onHit();
        return false;
      }
      if (!opts.small && p.t > 0.75 && !p.whistled) {
        p.whistled = true;
        this.audio.play('bomb_whistle', { x: to.x, z: to.z, volume: 0.35 });
      }
      return true;
    };
    this.list.push(p);
  }

  missile(from, vel, target, speed, onHit, enemy = false, scale = 1) {
    const mesh = new THREE.Mesh(missileGeo, projMat);
    mesh.scale.setScalar(scale);
    mesh.position.copy(from);
    this.game.scene.add(mesh);
    const p = { pos: mesh.position, vel: vel.clone(), alive: true, age: 0 };
    const fx = this.fx;
    const last = new THREE.Vector3();
    p.update = (dt) => {
      p.age += dt;
      const tgt = target.alive ? (target.isStatic ? target.aimPoint : target.aimPoint) : last;
      if (target.alive) last.copy(tgt);
      const desired = _a.copy(tgt).sub(p.pos);
      const dist = desired.length();
      const sp = Math.min(speed, 8 + p.age * 30);
      desired.normalize().multiplyScalar(sp);
      const steer = Math.min(1, dt * (3 + p.age * 8));
      p.vel.lerp(desired, steer);
      p.pos.addScaledVector(p.vel, dt);
      mesh.lookAt(_b.copy(p.pos).add(p.vel));
      if (Math.random() < dt * 45 * fx.q) {
        fx.p.emit({ additive: false, pos: p.pos, vel: _c.set(rand(-0.2, 0.2), rand(0.1, 0.4), rand(-0.2, 0.2)), size: 0.15, size1: 0.7, life: rand(0.7, 1.2), cell: ATLAS.SMOKE, color: [0.75, 0.73, 0.7, 0.45], color1: [0.8, 0.8, 0.8, 0], drag: 1.2 });
      }
      fx.p.emit({ additive: true, pos: _c.copy(p.pos).addScaledVector(p.vel, -0.02), size: 0.3, size1: 0.1, life: 0.05, cell: ATLAS.GLOW, color: enemy ? [5, 1.2, 0.5, 1] : [5, 3, 1.2, 1], color1: [2, 0.5, 0.1, 0] });
      if (dist < 0.35 || p.age > 4) {
        this.lastPos = p.pos.clone();
        this.game.scene.remove(mesh);
        p.alive = false;
        onHit();
        return false;
      }
      return true;
    };
    this.list.push(p);
  }

  update(dt) {
    for (let i = 0; i < this.timers.length; i++) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        this.timers.splice(i--, 1);
        tm.fn();
      }
    }
    this.updatePools(dt);
    for (let i = 0; i < this.list.length; i++) {
      if (!this.list[i].update(dt)) {
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
        i--;
      }
    }
  }

  clear() {
    for (const p of this.list) p.alive = false;
    this.list.length = 0;
    for (const pl of this.pools) pl.sound?.stop(0.2);
    this.pools.length = 0;
    this.timers.length = 0;
  }
}
