// The Warden: the player's own walker frame. It walks where it is ordered (A* over open tiles),
// fires its light-lance at the nearest enemy in range, levels up from kills during an operation,
// and has two abilities: Flare (a burst of light that damages and stuns everything around it)
// and Bulwark (a dome that slows enemies inside it and halves damage to structures inside it).
import * as THREE from 'three';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';
import { T } from '../world/level.js';
import { damp, approachAngle, clamp } from '../core/util.js';

export const HERO = {
  name: 'Warden',
  hp: 1500,
  speed: 3.6,
  range: 7.5,
  dmg: 52,
  rof: 1.5,
  regen: 22, // per second once out of combat for 4 s
  xp: [0, 140, 380, 760, 1300], // thresholds for levels 1..5
  perLevel: { dmg: 0.16, hp: 0.12 },
  respawn: 14,
  flare: { cd: 18, radius: 4.8, dmg: 280, stun: 1.7 },
  bulwark: { cd: 30, radius: 4.4, time: 7, slow: 0.55, guard: 0.5 },
};

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Hero {
  constructor(game) {
    this.game = game;
    this.def = { name: HERO.name };
    this.stats = {};
    this.alive = true;
    this.level = 1;
    this.xpPoints = 0;
    this.maxHp = HERO.hp;
    this.hp = this.maxHp;
    this.path = [];
    this.target = null;
    this.cooldown = 0;
    this.lastHit = -99;
    this.cd = { flare: 0, bulwark: 0 };
    this.bulwark = null;
    this.damageDealt = 0;
    this.kills = 0;
    this.radius = 0.9;
    this.pos = this.spawnPoint();
    this.yaw = 0;
    this.buildModel();
  }

  get dmgScale() {
    return 1 + (this.level - 1) * HERO.perLevel.dmg;
  }
  get isHero() {
    return true;
  }
  dmgMul() {
    return this.dmgScale * (this.game.tech?.has('munitions') ? 1.2 : 1);
  }
  addKill() {}

  buildModel() {
    const g = this.game;
    const rig = buildUnitModel(UNIT_BUILDERS.warden ? 'warden' : 'strider');
    this.rig = rig;
    this.mat = rig.material;
    rig.root.position.copy(this.pos);
    rig.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    g.scene.add(rig.root);
    // its lamp lights the ground around it (and, in the dark, is how you see near it)
    this.light = new THREE.PointLight(0xffe2b0, 4, 10, 1.6); // the Warden's lamp is Lumen gold
    (rig.lamp || rig.root).add(this.light);
    if (!rig.lamp) this.light.position.set(0, 2.4, 0.4);
    this.height = rig.height || 2.6;
    // selection ring at its feet and a marker where it is walking to
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.5, 2.0), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.22, 48), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    g.scene.add(this.ring);
    this.dest = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 32), ringMat);
    this.dest.rotation.x = -Math.PI / 2;
    this.dest.visible = false;
    g.scene.add(this.dest);
  }

  /** a walkable tile next to the headquarters */
  spawnPoint() {
    const L = this.game.level;
    const [hx, hy] = L.def.hq;
    const cands = [];
    for (let j = hy - 2; j <= hy + 4; j++) for (let i = hx - 2; i <= hx + 4; i++) if (this.walkable(i, j) && !(i >= hx && i < hx + 3 && j >= hy && j < hy + 3)) cands.push([i, j]);
    const c = L.hqCenter;
    cands.sort((a, b) => Math.hypot(L.tileCenter(a[0], a[1]).x - c.x, L.tileCenter(a[0], a[1]).z - c.z) - Math.hypot(L.tileCenter(b[0], b[1]).x - c.x, L.tileCenter(b[0], b[1]).z - c.z));
    const t = cands[0] || [hx, hy + 3];
    const p = L.tileCenter(t[0], t[1], new THREE.Vector3());
    p.y = L.terrainHeight(p.x, p.z);
    return p;
  }

  walkable(i, j) {
    const L = this.game.level;
    if (!L.inside(i, j)) return false;
    const t = L.getType(i, j);
    return t !== T.WATER && t !== T.MOUNTAIN && t !== T.HQ;
  }

  /** Walk to a world point: A* over the tile grid (8-way, no corner cutting). */
  order(point) {
    if (!this.alive) return false;
    const L = this.game.level;
    let [ti, tj] = L.worldToTile(point.x, point.z);
    if (!this.walkable(ti, tj)) {
      let best = null, bd = 1e9;
      for (let r = 1; r <= 3 && !best; r++)
        for (let dj = -r; dj <= r; dj++)
          for (let di = -r; di <= r; di++) {
            if (!this.walkable(ti + di, tj + dj)) continue;
            const d = di * di + dj * dj;
            if (d < bd) {
              bd = d;
              best = [ti + di, tj + dj];
            }
          }
      if (!best) return false;
      [ti, tj] = best;
    }
    const [si, sj] = L.worldToTile(this.pos.x, this.pos.z);
    const path = this.astar(si, sj, ti, tj);
    if (!path) return false;
    this.path = path.map(([i, j]) => L.tileCenter(i, j, new THREE.Vector3()));
    // finish exactly where the player pointed when that spot is reachable
    if (path.length && path[path.length - 1][0] === L.worldToTile(point.x, point.z)[0] && path[path.length - 1][1] === L.worldToTile(point.x, point.z)[1]) this.path[this.path.length - 1].set(point.x, 0, point.z);
    this.game.fx.p.emit({ additive: true, pos: _v.set(point.x, L.terrainHeight(point.x, point.z) + 0.1, point.z), size: 0.4, size1: 1.6, life: 0.5, cell: 1, color: [0.6, 2.2, 3, 1], color1: [0.2, 0.6, 1, 0] });
    return true;
  }

  astar(si, sj, ti, tj) {
    const L = this.game.level, W = L.W, H = L.H;
    const key = (i, j) => j * W + i;
    const open = new Map(), g = new Map(), from = new Map();
    const h = (i, j) => Math.hypot(i - ti, j - tj);
    if (!this.walkable(si, sj)) {
      // stepping off a blocked tile (e.g. after a respawn): treat the start as open
    }
    g.set(key(si, sj), 0);
    open.set(key(si, sj), h(si, sj));
    let guard = 0;
    while (open.size && guard++ < 4000) {
      let ck = -1, cf = Infinity;
      for (const [k, f] of open) if (f < cf) {
        cf = f;
        ck = k;
      }
      open.delete(ck);
      const ci = ck % W, cj = (ck / W) | 0;
      if (ci === ti && cj === tj) {
        const out = [];
        let k = ck;
        while (k !== undefined && k !== key(si, sj)) {
          out.push([k % W, (k / W) | 0]);
          k = from.get(k);
        }
        return out.reverse();
      }
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (!this.walkable(ni, nj)) continue;
          if (di && dj && (!this.walkable(ci + di, cj) || !this.walkable(ci, cj + dj))) continue;
          const nk = key(ni, nj);
          const ng = g.get(ck) + (di && dj ? 1.414 : 1);
          if (ng < (g.get(nk) ?? Infinity)) {
            g.set(nk, ng);
            from.set(nk, ck);
            open.set(nk, ng + h(ni, nj));
          }
        }
    }
    return null;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    const guard = this.bulwark ? 0.6 : 1;
    this.hp -= amount * guard;
    this.lastHit = this.game.time;
    if (this.mat?.userData.uniforms) this.mat.userData.uniforms.uFlash.value = 0.5;
    if (this.hp <= 0) this.die();
  }

  die() {
    const g = this.game;
    this.alive = false;
    this.hp = 0;
    this.respawnT = HERO.respawn;
    this.path = [];
    this.target = null;
    g.fx.explosion(_v.copy(this.pos).setY(this.pos.y + 1.2), 1.6);
    g.audio.play('explosion_large', { x: this.pos.x, z: this.pos.z });
    g.notify(`The Warden frame is down. Rebuilding at the spire: ${HERO.respawn} s.`, 'warn');
    this.rig.root.visible = false;
    this.light.intensity = 0;
    if (g.heroSelected) g.selectHero(false);
    g.emit('hero');
  }

  respawn() {
    this.alive = true;
    this.hp = this.maxHp;
    this.pos.copy(this.spawnPoint());
    this.rig.root.position.copy(this.pos);
    this.rig.root.visible = true;
    this.light.intensity = 4;
    this.game.fx.energyBurst(_v.copy(this.pos).setY(this.pos.y + 1.2), [0.8, 2.4, 3.2], 2);
    this.game.notify('The Warden is back in the field.', 'good');
    this.game.emit('hero');
  }

  /** XP from kills: full for its own, a share for kills near it. */
  onKill(e, src) {
    if (!this.alive) return;
    const near = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < 9;
    if (src !== this && !near) return;
    this.xpPoints += Math.round((e.def.bounty || 20) * (src === this ? 1 : 0.35));
    if (src === this) this.kills++;
    while (this.level < HERO.xp.length && this.xpPoints >= HERO.xp[this.level]) this.levelUp();
    this.game.emit('heroxp');
  }

  levelUp() {
    const g = this.game;
    this.level++;
    const f = this.hp / this.maxHp;
    this.maxHp = Math.round(HERO.hp * (1 + (this.level - 1) * HERO.perLevel.hp));
    this.hp = Math.min(this.maxHp, this.maxHp * f + this.maxHp * 0.25);
    g.fx.energyBurst(_v.copy(this.pos).setY(this.pos.y + 1.4), [3, 2.4, 0.8], 2.2);
    g.emit('float', { pos: _v.copy(this.pos).setY(this.pos.y + 3.2), text: `LEVEL ${this.level}`, kind: 'rank' });
    g.audio.play('promote', { x: this.pos.x, z: this.pos.z });
    g.emit('hero');
  }

  get xpToNext() {
    return this.level >= HERO.xp.length ? 1 : (this.xpPoints - HERO.xp[this.level - 1]) / (HERO.xp[this.level] - HERO.xp[this.level - 1]);
  }

  /** G: a burst of light around the Warden: damage, stun, and a moment of daylight. */
  castFlare() {
    const g = this.game, F = HERO.flare;
    if (!this.alive || this.cd.flare > 0) return false;
    this.cd.flare = F.cd;
    this.cast = 'flare';
    for (const e of g.enemies) {
      if (!e.alive || e.submerged) continue;
      if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) > F.radius) continue;
      g.weapons.hit(e, F.dmg, 'laser', this);
      if (!e.boss) e.stunT = Math.max(e.stunT, F.stun);
      if (e.cloaked) e.revealT = Math.max(e.revealT || 0, 4);
    }
    const at = _v.copy(this.pos).setY(this.pos.y + 1.4);
    g.fx.shockwave(this.pos, F.radius, [2.6, 2.2, 1.2, 1], 0.6);
    g.fx.energyBurst(at, [4, 3.4, 1.6], 3.2);
    g.fx.lights.flash(at, 0xfff0c0, 60, F.radius * 3.5, 0.9);
    g.fx.sparks(at, 24, [4, 3, 1.2], 9);
    g.audio.play('orbital_fire', { x: this.pos.x, z: this.pos.z, volume: 0.7 });
    g.flareLight?.(this.pos, F.radius * 2.2, 6);
    g.shakeAt(this.pos, 0.35);
    g.emit('hero');
    return true;
  }

  /** B: a shield dome at the Warden's feet. */
  castBulwark() {
    const g = this.game, B = HERO.bulwark;
    if (!this.alive || this.cd.bulwark > 0) return false;
    this.cd.bulwark = B.cd;
    this.cast = 'bulwark';
    if (this.bulwark) g.scene.remove(this.bulwark.mesh);
    const mat = new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(B.radius, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    mesh.position.copy(this.pos);
    g.scene.add(mesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(B.radius, 0.06, 6, 64), new THREE.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    mesh.add(ring);
    this.bulwark = { mesh, mat, center: this.pos.clone(), t: B.time };
    g.fx.shockwave(this.pos, B.radius, [0.8, 2.4, 3, 1], 0.5);
    g.audio.play('shield_up', { x: this.pos.x, z: this.pos.z, volume: 0.9 });
    g.emit('hero');
    return true;
  }

  /** true when a point is inside the Bulwark dome (structures there take half damage) */
  guards(pos) {
    const b = this.bulwark;
    return !!b && Math.hypot(pos.x - b.center.x, pos.z - b.center.z) < HERO.bulwark.radius;
  }

  findTarget() {
    const g = this.game;
    let best = null, bd = HERO.range;
    for (const e of g.enemies) {
      if (!e.targetable && !(e.cloaked && e.revealT > 0)) continue;
      if (!e.alive || (g.dark && !g.dark.visible(e))) continue;
      const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - (e.boss ? 1.5 : 0);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    // Countersong: Synod structures are fair game
    for (const s of g.synod || []) {
      if (!s.alive) continue;
      const d = Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) - s.radius;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  update(dt) {
    const g = this.game, L = g.level;
    for (const k of Object.keys(this.cd)) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.bulwark) {
      const b = this.bulwark, B = HERO.bulwark;
      b.t -= dt;
      b.mat.opacity = 0.16 * clamp(b.t / 0.6, 0, 1) * (0.85 + Math.sin(g.time * 6) * 0.15);
      for (const e of g.enemies) if (e.alive && Math.hypot(e.pos.x - b.center.x, e.pos.z - b.center.z) < B.radius) e.slowT = Math.max(e.slowT, 0.25);
      if (b.t <= 0) {
        g.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        this.bulwark = null;
      }
    }
    const sel = g.heroSelected && this.alive;
    this.ring.visible = sel;
    this.dest.visible = sel && this.path.length > 0;
    if (sel) {
      this.ring.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z);
      this.ring.scale.setScalar(1 + Math.sin(g.time * 5) * 0.04);
      if (!g.placing && !g.selected) g.terrain.setRange(this.pos.x, this.pos.z, HERO.range, 0x5fe8ff, 0.7);
    }
    if (this.dest.visible) {
      const d = this.path[this.path.length - 1];
      this.dest.position.set(d.x, L.terrainHeight(d.x, d.z) + 0.06, d.z);
      this.dest.scale.setScalar(1 + ((g.time * 1.5) % 1) * 0.6);
    }
    if (!this.alive) {
      this.respawnT -= dt;
      if (this.respawnT <= 0) this.respawn();
      return;
    }
    // regenerate when out of the fight
    if (g.time - this.lastHit > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + HERO.regen * dt);
    // move along the path
    let speed = 0;
    if (this.path.length) {
      const wp = this.path[0];
      const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, d = Math.hypot(dx, dz);
      const step = HERO.speed * dt;
      if (d <= step) {
        this.pos.x = wp.x;
        this.pos.z = wp.z;
        this.path.shift();
      } else {
        this.pos.x += (dx / d) * step;
        this.pos.z += (dz / d) * step;
      }
      speed = HERO.speed;
      this.yaw = approachAngle(this.yaw, Math.atan2(dx, dz), 8 * dt);
    }
    this.pos.y = L.terrainHeight(this.pos.x, this.pos.z);
    // fight
    this.cooldown -= dt;
    if (!this.target || !this.target.alive || Math.hypot(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z) > HERO.range + 0.5) this.target = this.findTarget();
    let firing = false;
    const t = this.target;
    let aimYaw = this.yaw;
    if (t) {
      aimYaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      if (!this.path.length) this.yaw = approachAngle(this.yaw, aimYaw, 6 * dt);
      if (this.cooldown <= 0) {
        this.cooldown = 1 / HERO.rof;
        this.fire(t);
        firing = true;
      }
    }
    // pose the model
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const body = r.body || r.turret;
    if (body) body.rotation.y = approachAngle(body.rotation.y, t ? aimYaw - this.yaw : 0, 7 * dt);
    if (r.tick) r.tick(dt, { speed, aiming: !!t, firing, ability: this.cast || null, t: g.time });
    this.cast = null;
    if (this.mat?.userData.uniforms) {
      const u = this.mat.userData.uniforms;
      u.uFlash.value = damp(u.uFlash.value, 0, 8, dt);
      u.uRim.value = g.heroSelected ? 0.9 : 0.25;
      u.uRimColor.value.setRGB(0.5, 1.6, 2.2);
    }
  }

  fire(t) {
    const g = this.game;
    const mz = (this.rig.muzzles?.[0] || this.rig.root).getWorldPosition(_v);
    const end = _w.copy(t.aimPoint);
    g.fx.beam(mz, end, new THREE.Color(1.6, 3.2, 4.2), 0.18, 0.18);
    g.fx.beam(mz, end, new THREE.Color(4, 4, 4), 0.05, 0.14);
    g.fx.sparks(end, 5, [1.6, 3, 4], 4);
    g.fx.lights.flash(mz, 0x9fe9ff, 10, 6, 0.12);
    g.weapons.hit(t, HERO.dmg, 'laser', this);
    g.audio.play('laser_fire', { x: this.pos.x, z: this.pos.z, volume: 0.35 });
  }

  dispose() {
    this.game.scene.remove(this.rig.root, this.ring, this.dest);
    this.ring.geometry.dispose();
    this.dest.geometry.dispose();
    this.ring.material.dispose();
    if (this.bulwark) this.game.scene.remove(this.bulwark.mesh);
  }
}
