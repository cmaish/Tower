// Weapon behaviours + projectiles for both towers and enemies.
import * as THREE from 'three';
import { WARHEADS } from './defs.js';
import { createModelMaterial } from '../core/materials.js';
import { Mesher, PAL } from '../core/modeling.js';
import { ATLAS } from '../core/textures.js';
import { rand, clamp } from '../core/util.js';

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

export class Weapons {
  constructor(game) {
    this.game = game;
    this.list = [];
    projAssets();
  }

  get fx() {
    return this.game.fx;
  }
  get audio() {
    return this.game.audio;
  }

  // ------------------------------------------------------------ damage helpers
  hit(target, base, warhead, src) {
    if (!target || !target.alive) return;
    const eff = WARHEADS[warhead][target.armor] ?? 1;
    let dmg = base * eff * (src ? src.dmgMul() : 1);
    if (src && src.def.groundMul && !target.air) dmg *= src.def.groundMul;
    const dealt = target.damage(dmg, warhead, src);
    if (src) src.damageDealt += dealt;
  }

  splash(pos, radius, base, warhead, src, opts = {}) {
    const g = this.game;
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
      let best = null, bd = 3.8;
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

  fireLance(b, t) {
    const g = this.game;
    const start = b.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const aim = t.aimPoint.clone();
    const dir = aim.clone().sub(start).normalize();
    // pierce: extend along direction until ground / range
    const flat = Math.hypot(dir.x, dir.z);
    const len = Math.min(b.range * 1.05 / Math.max(flat, 0.3), start.distanceTo(aim) + 4);
    const end = start.clone().addScaledVector(dir, len);
    const gy = g.level.terrainHeight(end.x, end.z);
    if (end.y < gy) {
      // clip to ground
      const tt = (start.y - gy) / Math.max(1e-3, start.y - end.y);
      end.copy(start).lerp(end, clamp(tt, 0, 1));
    }
    const col = new THREE.Color(6, 2.6, 0.7);
    this.fx.beam(start, end, col, 0.32, 0.45);
    this.fx.beam(start, end, new THREE.Color(4, 4, 3.5), 0.1, 0.3);
    // damage all along the beam
    for (const e of g.enemies) {
      if (!e.alive || e.air) continue;
      const p = e.aimPoint;
      const ab = _a.copy(end).sub(start);
      const tproj = clamp(_b.copy(p).sub(start).dot(ab) / ab.lengthSq(), 0, 1);
      const closest = _c.copy(start).addScaledVector(ab, tproj);
      if (closest.distanceTo(p) < 0.55 + e.radius * 0.5) {
        this.hit(e, e === t ? b.stats.dmg : b.stats.dmg * 0.7, 'laser', b);
        this.fx.sparks(p, 6, [6, 3, 1], 5);
      }
    }
    this.fx.explosion(end, 0.5, { debris: false });
    this.fx.p.emit({ additive: true, pos: start, size: 1, size1: 2.4, life: 0.3, cell: ATLAS.STAR, color: [6, 3, 1, 1], color1: [2, 0.5, 0.1, 0] });
    this.fx.lights.flash(start, 0xff9a40, 25, 12, 0.35);
    this.fx.lights.flash(end, 0xff7a20, 20, 8, 0.3);
    this.audio.play('laser_fire', { x: b.pos.x, z: b.pos.z });
    g.shakeAt(end, 0.1);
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
  shell(from, to, speed, onHit) {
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
        r.quad(_e, p.pos, 0.09, { r: 6, g: 3.6, b: 1.5 }, 1, cam);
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

  lob(from, to, flight, onHit) {
    const mesh = new THREE.Mesh(shellGeo, projMat);
    mesh.castShadow = true;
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
      if (Math.random() < dt * 30 * fx.q) fx.p.emit({ additive: false, pos: mesh.position, size: 0.18, size1: 0.6, life: 0.8, cell: ATLAS.SMOKE, color: [0.5, 0.5, 0.5, 0.35], color1: [0.6, 0.6, 0.6, 0], drag: 1 });
      if (t >= 1) {
        this.game.scene.remove(mesh);
        p.alive = false;
        onHit();
        return false;
      }
      if (p.t > 0.75 && !p.whistled) {
        p.whistled = true;
        this.audio.play('bomb_whistle', { x: to.x, z: to.z, volume: 0.35 });
      }
      return true;
    };
    this.list.push(p);
  }

  missile(from, vel, target, speed, onHit, enemy = false) {
    const mesh = new THREE.Mesh(missileGeo, projMat);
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
  }
}
