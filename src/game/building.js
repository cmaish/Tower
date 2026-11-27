// Player structures: defence towers and support buildings.
import * as THREE from 'three';
import { BUILDINGS, RANKS, totalCost, REPAIR_COST, REPAIR_RATE, WARHEADS } from './defs.js';
import { buildTowerModel } from '../models/towers.js';
import { buildPowerPlant, buildExtractor, buildUplink } from '../models/structures.js';
import { createModelMaterial } from '../core/materials.js';
import { TILE } from '../world/level.js';
import { angleDiff, approachAngle, clamp, damp, rand } from '../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector3();
let NEXT_ID = 1;
const BUILD_TIME = 1.6;

export class Building {
  constructor(game, type, i, j) {
    this.id = NEXT_ID++;
    this.game = game;
    this.type = type;
    this.def = BUILDINGS[type];
    this.i = i;
    this.j = j;
    this.size = this.def.size;
    this.tier = 0;
    const L = game.level;
    this.pos = new THREE.Vector3((i + this.size / 2) * TILE - L.halfW, 0, (j + this.size / 2) * TILE - L.halfH);
    // base height: min of footprint corners so nothing floats
    let h = Infinity;
    for (let y = j; y < j + this.size; y++) for (let x = i; x < i + this.size; x++) h = Math.min(h, L.tileHeight[L.idx(x, y)]);
    this.pos.y = h;
    this.highGround = L.isHighGround(i, j);
    this.maxHp = this.def.hp;
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'building';
    this.buildT = 0;
    this.kills = 0;
    this.rank = 0;
    this.damageDealt = 0;
    this.cooldown = 0.3;
    this.scanT = 0;
    this.target = null;
    this.targetMode = 'first';
    this.repairing = false;
    this.flash = 0;
    this.charge = 0;
    this.spin = 0;
    this.salvoLeft = 0;
    this.placedAt = game.time;
    this.incomeT = 0;
    this.invested = this.def.tiers[0].cost;
    this.buildModel();
  }

  get stats() {
    return this.def.tiers[this.tier];
  }
  get isDefense() {
    return this.def.cat === 'defense';
  }
  get range() {
    const s = this.stats;
    if (!s.range) return 0;
    let r = s.range * (this.highGround ? 1.15 : 1);
    if (this.type === 'arc' && this.game.storm > 0.5) r *= 1.25;
    return r;
  }
  get canUpgrade() {
    return this.tier < this.def.tiers.length - 1 && this.state === 'active';
  }
  get upgradeCost() {
    return this.canUpgrade ? this.def.tiers[this.tier + 1].cost : 0;
  }
  get sellValue() {
    const fresh = this.game.time - this.placedAt < 8 && this.tier === 0;
    return Math.floor(this.invested * (fresh ? 1 : 0.6));
  }
  get powered() {
    return !this.def.needsPower || !this.game.lowPower;
  }
  get dpsLabel() {
    const s = this.stats;
    if (!s.dmg) return 0;
    const mult = (this.def.salvo ? s.salvo : 1) * (this.type === 'arc' ? 1 + (s.chain - 1) * 0.5 : 1);
    return Math.round(s.dmg * s.rof * mult * RANKS[this.rank].dmg * RANKS[this.rank].rof);
  }

  buildModel() {
    const g = this.game;
    if (this.rig) {
      g.scene.remove(this.rig.root);
    }
    const t = this.type, tier = this.tier + 1;
    if (this.isDefense) {
      this.rig = buildTowerModel(t, tier);
      this.mat = this.rig.material;
    } else {
      this.mat = this.mat || createModelMaterial();
      if (t === 'power') this.rig = buildPowerPlant(tier, this.mat);
      else if (t === 'extractor') this.rig = buildExtractor(tier, this.mat);
      else if (t === 'uplink') this.rig = buildUplink(tier, this.mat);
    }
    this.rig.root.position.copy(this.pos);
    this.rig.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    // face roughly toward nearest road
    if (this.rig.yaw) this.rig.yaw.rotation.y = rand(0, Math.PI * 2);
    g.scene.add(this.rig.root);
    this.topY = this.rig.topY || 2;
    this.setBuildProgress(this.state === 'building' ? 0 : 1);
  }

  setBuildProgress(t) {
    const u = this.mat.userData.uniforms;
    if (t >= 1) {
      u.uBuild.value.y = 0;
      if (this.rig.orb) this.rig.orb.visible = true;
      if (this.rig.emitter) this.rig.emitter.visible = true;
      return;
    }
    u.uBuild.value.y = 1;
    u.uBuild.value.x = this.pos.y + (this.topY + 0.3) * t;
    if (this.rig.orb) this.rig.orb.visible = t > 0.9;
    if (this.rig.emitter) this.rig.emitter.visible = t > 0.9;
  }

  upgrade() {
    this.tier++;
    this.invested += this.def.tiers[this.tier].cost;
    const ratio = this.hp / this.maxHp;
    this.maxHp = Math.round(this.def.hp * (1 + this.tier * 0.35));
    this.hp = Math.max(this.maxHp * ratio, this.maxHp * 0.5);
    this.state = 'building';
    this.buildT = 0.15;
    this.buildModel();
  }

  addKill() {
    this.kills++;
    const nr = RANKS.findLastIndex((r) => this.kills >= r.kills);
    if (nr > this.rank) {
      this.rank = nr;
      this.game.onPromoted(this);
    }
  }

  takeDamage(amount) {
    if (!this.alive) return;
    if (this.state === 'building' && this.buildT < 0.2) amount *= 0.5;
    this.hp -= amount;
    this.flash = 1;
    if (this.hp <= 0 && this.alive) {
      this.hp = 0;
      this.game.destroyBuilding(this);
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.flash = Math.max(0, this.flash - dt * 8);
    const u = this.mat.userData.uniforms;
    u.uFlash.value = this.flash * 0.12;
    if (this.state === 'building') {
      this.buildT += dt / BUILD_TIME;
      this.setBuildProgress(this.buildT);
      if (Math.random() < dt * 14 * g.fx.q) {
        const y = this.pos.y + (this.topY + 0.3) * this.buildT;
        g.fx.sparks(_v.set(this.pos.x + rand(-0.7, 0.7) * this.size, y, this.pos.z + rand(-0.7, 0.7) * this.size), 1, [1.5, 4, 6], 2.5);
      }
      if (this.buildT >= 1) {
        this.state = 'active';
        this.setBuildProgress(1);
        g.onBuildingComplete(this);
      }
      return;
    }
    // power flicker
    const lowPow = g.lowPower;
    u.uEmissiveBoost.value = lowPow ? (Math.random() < 0.1 ? 0.15 : 0.55) : 1;
    // self heal (elite) + repair
    const rk = RANKS[this.rank];
    if (rk.heal && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * rk.heal * dt);
    if (this.repairing) {
      if (this.hp >= this.maxHp) this.repairing = false;
      else {
        const costPerSec = totalCost(this.type, this.tier) * REPAIR_COST * REPAIR_RATE;
        const c = costPerSec * dt;
        if (g.credits >= c) {
          g.spend(c, true);
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * REPAIR_RATE * dt);
          if (Math.random() < dt * 5) g.fx.sparks(_v.set(this.pos.x + rand(-0.5, 0.5), this.pos.y + rand(0.4, 1.2), this.pos.z + rand(-0.5, 0.5)), 2, [3, 4, 6], 3);
        } else this.repairing = false;
      }
    }
    // damage states
    const hpf = this.hp / this.maxHp;
    if (hpf < 0.5 && Math.random() < dt * (hpf < 0.25 ? 9 : 4) * g.fx.q) g.fx.smokePuff(_v.set(this.pos.x + rand(-0.4, 0.4), this.pos.y + this.topY * 0.6, this.pos.z + rand(-0.4, 0.4)), 0.7, [0.12, 0.12, 0.12, 0.55], 2.2);
    if (hpf < 0.25 && Math.random() < dt * 8 * g.fx.q) g.fx.fire(_v.set(this.pos.x + rand(-0.5, 0.5), this.pos.y + this.topY * 0.4, this.pos.z + rand(-0.5, 0.5)), 0.8);

    switch (this.type) {
      case 'power':
        if (this.rig.fan) this.rig.fan.rotation.y += dt * 8;
        for (const s of this.rig.smoke) if (Math.random() < dt * 3 * g.fx.q) g.fx.smokePuff(_v.copy(s).applyMatrix4(this.rig.root.matrixWorld), 0.8, [0.55, 0.55, 0.55, 0.3], 3.5, _d.set(0.3, 1.2, 0.1));
        return;
      case 'extractor':
        this.rig.drill.rotation.y += dt * (lowPow ? 2 : 6);
        this.rig.drill.position.y = this.pos.y * 0 + 0.2 + Math.sin(g.time * 3) * 0.05;
        this.incomeT += dt * (lowPow ? 0.5 : 1);
        if (this.incomeT >= this.stats.interval) {
          this.incomeT = 0;
          g.earn(this.stats.income, _v.copy(this.pos).setY(this.pos.y + 2.2), true);
          g.fx.p.emit({ additive: true, pos: _v.copy(this.pos).setY(this.pos.y + 1.2), size: 1.2, size1: 2.4, life: 0.5, cell: 0, color: [0.4, 3, 0.8, 1], color1: [0, 0.5, 0.1, 0] });
        }
        return;
      case 'uplink':
        this.rig.dish.rotation.y += dt * 0.15;
        this.rig.emitterMat.emissiveIntensity = 1 + Math.sin(g.time * 4) * 0.5 + g.orbitalCharge * 2;
        return;
    }
    this.updateTower(dt);
  }

  findTarget() {
    const g = this.game;
    const R = this.range, R2 = R * R;
    const minR = this.def.minRange || 0;
    const def = this.def;
    let best = null, bestScore = -Infinity;
    for (const e of g.enemies) {
      if (!e.targetable) continue;
      if (e.air ? !def.air : !def.ground) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R2 || d2 < minR * minR) continue;
      let score;
      switch (this.targetMode) {
        case 'last': score = -e.dist + e.remaining * 0; score = e.remaining; break;
        case 'strong': score = e.hp; break;
        case 'close': score = -d2; break;
        default: score = -e.remaining;
      }
      // light preference for effective targets
      const eff = WARHEADS[def.warhead][e.armor] || 0;
      score += eff * 0.001;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  targetValid(e) {
    if (!e || !e.targetable) return false;
    const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
    const d2 = dx * dx + dz * dz;
    const minR = this.def.minRange || 0;
    return d2 <= this.range * this.range * 1.04 && d2 >= minR * minR;
  }

  updateTower(dt) {
    const g = this.game;
    const rig = this.rig;
    const powered = this.powered;
    const rk = RANKS[this.rank];
    const rofMul = (g.lowPower ? 0.5 : 1) * rk.rof;
    this.cooldown -= dt * rofMul;
    this.scanT -= dt;
    if (this.scanT <= 0 || !this.targetValid(this.target)) {
      this.scanT = 0.2;
      const t = powered ? this.findTarget() : null;
      if (t !== this.target) {
        this.target = t;
      }
    }
    const t = this.target;
    // charge visuals for energy towers
    if (rig.orbMat) {
      const want = !powered ? 0.1 : this.charge > 0 ? 1.5 + this.charge * 4 : 1.2 + Math.sin(g.time * 3) * 0.3;
      rig.orbMat.emissiveIntensity = damp(rig.orbMat.emissiveIntensity, want, 10, dt);
      rig.orb.rotation.y += dt * (this.type === 'lance' ? 1.5 : 0.5);
    }
    // idle scanning
    if (!t) {
      this.spin = damp(this.spin, 0, 2, dt);
      this.charge = Math.max(0, this.charge - dt);
      if (rig.yaw && powered) rig.yaw.rotation.y += Math.sin(g.time * 0.4 + this.id) * dt * 0.3;
      if (rig.spinners) for (const s of rig.spinners) s.rotation.z += this.spin * dt;
      if (this.type === 'arc' && powered && Math.random() < dt * 0.8) this.idleArc();
      for (const rc of rig.recoil) rc.position.z = damp(rc.position.z, 0, 8, dt);
      if (rig.radar) rig.radar.rotation.y += dt * 1.5;
      return;
    }
    if (rig.radar) rig.radar.rotation.y += dt * 5;
    // aim
    let aligned = true;
    const aim = t.aimPoint;
    if (rig.yaw) {
      const want = Math.atan2(aim.x - this.pos.x, aim.z - this.pos.z);
      rig.yaw.rotation.y = approachAngle(rig.yaw.rotation.y, want, this.def.turn * dt);
      aligned = Math.abs(angleDiff(rig.yaw.rotation.y, want)) < (this.type === 'vulcan' ? 0.25 : 0.12);
      if (rig.pitch && !rig.fixedPitch && !rig.lob) {
        const muzzleY = this.pos.y + (rig.yaw.position.y + rig.pitch.position.y);
        const dist = Math.hypot(aim.x - this.pos.x, aim.z - this.pos.z);
        const p = -Math.atan2(aim.y - muzzleY, dist);
        rig.pitch.rotation.x = damp(rig.pitch.rotation.x, clamp(p, -0.9, 0.3), 8, dt);
      }
      if (rig.lob) {
        const dist = Math.hypot(aim.x - this.pos.x, aim.z - this.pos.z);
        rig.pitch.rotation.x = damp(rig.pitch.rotation.x, -0.45 - (dist / this.range) * 0.5, 4, dt);
      }
    }
    for (const rc of rig.recoil) rc.position.z = damp(rc.position.z, 0, 8, dt);
    if (rig.spinners) {
      this.spin = damp(this.spin, 40, 4, dt);
      for (const s of rig.spinners) s.rotation.z += this.spin * dt;
    }
    if (!aligned) return;
    switch (this.type) {
      case 'vulcan':
        if (this.cooldown <= 0 && this.spin > 15) {
          this.cooldown += 1 / this.stats.rof;
          if (this.cooldown < -0.2) this.cooldown = 0;
          g.weapons.fireVulcan(this, t);
        }
        break;
      case 'cannon':
        if (this.cooldown <= 0) {
          this.cooldown = 1 / this.stats.rof;
          g.weapons.fireCannon(this, t);
        }
        break;
      case 'sam':
        if (this.salvoLeft > 0) {
          this.salvoT -= dt;
          if (this.salvoT <= 0) {
            this.salvoT = 0.14;
            g.weapons.fireMissile(this, t, this.stats.salvo - this.salvoLeft);
            this.salvoLeft--;
          }
        } else if (this.cooldown <= 0) {
          this.cooldown = 1 / this.stats.rof;
          this.salvoLeft = this.stats.salvo;
          this.salvoT = 0;
        }
        if (rig.missiles) {
          const fired = this.salvoLeft > 0 ? this.stats.salvo - this.salvoLeft : this.cooldown > 0.5 / this.stats.rof ? this.stats.salvo : 0;
          rig.missiles.forEach((m, i) => (m.visible = i >= fired));
        }
        break;
      case 'flame':
        if (this.cooldown <= 0) {
          this.cooldown = 0.2;
          g.weapons.fireFlame(this, t);
        }
        g.weapons.flameVisual(this, t, dt);
        break;
      case 'howitzer':
        if (this.cooldown <= 0) {
          this.cooldown = 1 / this.stats.rof;
          g.weapons.fireArtillery(this, t);
        }
        break;
      case 'arc':
      case 'lance': {
        const chargeTime = this.type === 'arc' ? 0.45 : 1.1;
        if (this.cooldown <= 0) {
          if (this.charge === 0) g.audio.play(this.type === 'arc' ? 'tesla_charge' : 'laser_charge', { x: this.pos.x, z: this.pos.z, volume: 0.7 });
          this.charge += dt;
          if (Math.random() < dt * 30 * g.fx.q) {
            const mz = rig.muzzles[0].getWorldPosition(_v);
            const c = this.type === 'arc' ? [1.5, 3, 6] : [6, 3, 1];
            g.fx.p.emit({ additive: true, pos: _w.copy(mz).add(_d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.9)), vel: _q.copy(_d).multiplyScalar(-2.2), size: 0.12, size1: 0.02, life: 0.35, cell: 12, color: [...c, 1], color1: [c[0], c[1], c[2], 0] });
          }
          if (this.charge >= chargeTime) {
            this.charge = 0;
            this.cooldown = 1 / this.stats.rof;
            if (this.type === 'arc') g.weapons.fireArc(this, t);
            else g.weapons.fireLance(this, t);
          }
        }
        break;
      }
    }
  }

  idleArc() {
    const g = this.game;
    const mz = this.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const to = mz.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1.6, -0.6), rand(-1, 1)).multiplyScalar(0.9));
    g.fx.lightning(mz, to, new THREE.Color(1.2, 2.2, 4.5), 0.05, 0.12, 0);
  }

  /** Damage dealt by this tower applies veterancy & low-power penalties. */
  dmgMul() {
    return RANKS[this.rank].dmg * (this.type === 'arc' && this.game.storm > 0.5 ? 1.3 : 1);
  }

  dispose() {
    this.game.scene.remove(this.rig.root);
    this.mat.dispose();
  }
}
