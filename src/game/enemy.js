// Enemy units: movement along routes, weapons vs. structures, death sequences.
import * as THREE from 'three';
import { ENEMIES } from './defs.js';
import { buildUnitModel } from '../models/units.js';
import { createCloakMaterial } from '../core/materials.js';
import { angleDiff, approachAngle, clamp, damp, rand, lerp } from '../core/util.js';
import { WATER_LEVEL } from '../world/level.js';
import { ATLAS } from '../core/textures.js';

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
let NEXT_ID = 1;

export class Enemy {
  constructor(game, type, routeIdx, opts = {}) {
    this.id = NEXT_ID++;
    this.game = game;
    this.type = type;
    this.def = ENEMIES[type];
    const d = this.def;
    this.air = !!d.air;
    this.infantry = !!d.infantry;
    this.boss = !!d.boss;
    this.naval = !!d.naval;
    this.routeIdx = routeIdx;
    this.path = this.air ? game.level.airRoutes[routeIdx] : game.level.routes[routeIdx];
    this.maxHp = d.hp * (opts.hpMul || 1);
    this.hp = this.maxHp;
    this.armor = d.armor;
    this.speed = d.speed * rand(0.96, 1.04);
    this.dist = opts.dist || 0;
    this.lane = opts.lane ?? (this.infantry ? rand(-0.65, 0.65) : this.boss ? 0 : rand(-0.3, 0.3));
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.alive = true;
    this.dying = false;
    this.removeMe = false;
    this.deathT = 0;
    this.flash = 0;
    this.burn = 0;
    this.burnDps = 0;
    this.slowT = 0;
    this.walk = rand(0, 6);
    this.cooldown = rand(0.5, 1.5);
    this.scanT = rand(0, 0.4);
    this.target = null;
    this.cloaked = !!d.cloak;
    this.revealT = 0;
    this.bounty = Math.round(d.bounty * (opts.bountyMul || 1));
    this.elite = !!opts.elite;
    this.altitude = this.air ? (d.altitude ?? (type === 'hornet' ? 5.2 : 6.4)) + rand(-0.4, 0.4) * (this.boss ? 0 : 1) : 0;
    this.submerged = false;
    this.sink = 0;
    if (d.burrow || d.sub) this.burrowT = (d.burrow || d.sub).up * rand(0.4, 1);
    if (d.spawns) this.spawnT = d.spawns.every * rand(0.5, 1);
    this.lastHitT = 0;
    this.radius = this.infantry ? 0.35 : 0.9;
    if (!this.infantry) {
      this.rig = buildUnitModel(type);
      this.radius = this.rig.radius;
      game.scene.add(this.rig.root);
      this.mat = this.rig.material;
      this.mat.userData.uniforms.uRim.value = 0.14;
      this.mat.userData.uniforms.uRimColor.value.setRGB(1.0, 0.22, 0.12);
      if (opts.elite) this.rig.root.scale.setScalar(1.1);
      if (this.cloaked) {
        this.cloakMat = createCloakMaterial();
        this.setCloakVisual(true);
      }
    }
    this.stunT = 0;
    this.silencedT = 0; // inside a Silencer's field: slowed, vulnerable, abilities suppressed
    this.silenceSlow = 1;
    this.silenceVuln = 1;
    this.protector = null;
    if (d.shield) {
      this.shieldMax = this.maxHp * d.shield.hp;
      this.shieldHp = this.shieldMax;
      this.shieldDown = 0;
      this.bubble = game.makeShieldBubble(d.shield.radius);
      game.scene.add(this.bubble);
    }
    if (d.heal) this.healT = rand(0, 0.5);
    const loopName = {
      buggy: 'engine_light', skimmer: 'engine_light', apc: 'engine_light', mender: 'engine_light', sapper: 'engine_light',
      tank: 'tracks', juggernaut: 'tracks', aegis: 'tracks', mortar: 'tracks', behemoth: 'tracks', jammer: 'tracks', burrower: 'tracks', herald: 'tracks', matriarch: 'tracks',
      gunship: 'rotor', carrier: 'rotor', dreadnought: 'rotor', hornet: 'drone',
      skiff: 'engine_light', hovercraft: 'engine_light', gunboat: 'engine_light', barge: 'engine_light', maelstrom: 'engine_light',
      frigate: 'engine_heavy', tidebreaker: 'engine_heavy', submarine: 'engine_heavy', leviathan: 'engine_heavy', crab: 'tracks',
    }[type];
    if (loopName) this.sound = game.audio.loop(loopName, { x: this.pos.x, z: this.pos.z, volume: this.boss ? 1 : 0.55 });
    else if (this.infantry && (game.marchN = (game.marchN || 0) + 1) % 6 === 1) this.sound = game.audio.loop('march', { x: this.pos.x, z: this.pos.z, volume: 0.5 });
    if (d.shield) this.humLoop = game.audio.loop('shield_hum', { x: this.pos.x, z: this.pos.z, volume: 0.5 });
    if (d.siege) this.siegeT = 0;
    this.place(0);
    if (this.rig) this.rig.root.position.copy(this.pos);
  }

  /** Distance along `path` of the point closest to this unit (used to hand children a start point). */
  nearestDist(path) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < path.points.length; k += 2) {
      const d = Math.hypot(path.points[k].x - this.pos.x, path.points[k].z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = path.dist[k];
      }
    }
    return best;
  }

  /** Spawn a child unit (drones from carriers, broodlings, escorts) just behind this unit. */
  spawnChild(type, i = 0) {
    const g = this.game, child = ENEMIES[type];
    let dist;
    if (!!child.air === this.air) dist = this.dist - 0.6 - i * 0.6;
    else dist = this.nearestDist(child.air ? g.level.airRoutes[this.routeIdx] : g.level.routes[this.routeIdx]) - i * 0.6;
    const c = g.spawnEnemy(type, this.routeIdx, { dist: Math.max(0, dist), lane: child.air ? undefined : rand(-0.55, 0.55), noElite: true });
    // open ground: the child sets off from where its parent stands
    if (g.level.flow && !c.air) {
      c.pos.set(this.pos.x + rand(-0.6, 0.6), this.pos.y, this.pos.z + rand(-0.6, 0.6));
      c.repath();
    }
    return c;
  }

  /** open ground: plan a fresh route to the spire from where this walker stands */
  repath() {
    const L = this.game.level;
    if (!L.flow || this.air || !this.alive) return;
    const pts = L.flow.route(this.pos);
    if (!pts) return;
    this.path = L.pathFromPoints(pts);
    this.dist = 0;
  }

  launch(type, n) {
    const g = this.game;
    for (let i = 0; i < n; i++) this.spawnChild(type, i);
    const at = this.rig?.bay ? this.rig.bay.getWorldPosition(new THREE.Vector3()) : this.aimPoint.clone();
    if (this.def.shard) {
      g.fx.energyBurst(at, [4, 1.2, 5], 1.4);
      g.fx.sparks(at, 10, [4, 1.4, 5], 6);
      g.audio.play('heal', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
    } else if (ENEMIES[type].air) {
      g.fx.energyBurst(at, [4, 1.2, 0.5], 1.2);
      g.audio.play('enemy_rocket', { x: this.pos.x, z: this.pos.z, volume: 0.5 });
    } else {
      g.fx.energyBurst(at, [0.8, 3.5, 1.2], 1.4);
      for (let k = 0; k < 4; k++) g.fx.dust(_v.copy(this.pos).add(_n.set(rand(-1, 1), 0.2, rand(-1, 1))), 1.2);
      g.audio.play('heal', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
    }
  }

  /** Knock out every tower within r for t seconds (Colossus stomp, Herald pulse). */
  empBlast(r, t, color = [1.5, 2.6, 6]) {
    const g = this.game;
    g.fx.shockwave(this.pos, r, [color[0], color[1], color[2], 1], 0.7);
    g.fx.energyBurst(this.aimPoint, color, 3);
    g.audio.play('shield_break', { x: this.pos.x, z: this.pos.z, volume: 1 });
    g.audio.play('power_down', { x: this.pos.x, z: this.pos.z, volume: 0.7 });
    g.shake(0.45);
    g.empStructures(this.pos, r, t);
  }

  /** Boss phases at 66% and 33% health; each boss type reacts differently. */
  bossPhase() {
    const f = this.hp / this.maxHp;
    const phase = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
    if (phase <= (this.phase || 0)) return;
    this.phase = phase;
    const g = this.game;
    g.audio.play('boss_horn', { x: this.pos.x, z: this.pos.z, volume: 0.9 });
    g.fx.shockwave(this.pos, 6, this.def.shard ? [3.5, 1, 4.5, 1] : [4, 1.2, 0.6, 1], 0.6);
    g.fx.energyBurst(this.aimPoint, this.def.shard ? [4.5, 1.4, 5.5] : [5, 1.5, 0.6], 2.5);
    g.shake(0.35);
    switch (this.type) {
      case 'colossus':
        g.notify(phase === 1 ? 'The Colossus is stomping: its shockwave knocks out nearby towers!' : 'Colossus critical: rapid bombardment!', 'warn');
        this.empBlast(7, 4);
        this.stompT = 13;
        if (phase === 2) this.enraged = true;
        break;
      case 'dreadnought':
        g.notify(phase === 1 ? 'The Dreadnought is launching its drone wing!' : 'Dreadnought critical: it has opened every bomb bay!', 'warn');
        this.launch('hornet', phase === 1 ? 4 : 6);
        if (phase === 2) this.enraged = true;
        break;
      case 'matriarch':
        if (phase === 1) {
          g.notify('The Matriarch has burrowed to heal. Brace for a brood surge!', 'warn');
          this.setSubmerged(true, 5);
          this.matriarchDive = true;
        } else {
          g.notify('Matriarch enraged: the brood is pouring out!', 'warn');
          this.enraged = true;
          this.launch('brood', 2);
        }
        break;
      case 'herald':
        if (phase === 1) {
          g.notify('The Herald is singing: Choir pulses will knock out towers near it!', 'warn');
          this.pulseT = 2;
          this.launch('jammer', 2);
        } else {
          g.notify('The Herald is overloading its reactor. Stop it before it reaches the command post!', 'warn');
          this.enraged = true;
          this.launch('sapper', 4);
        }
        break;
      case 'tidebreaker':
        g.notify(phase === 1 ? 'The Tidebreaker is firing broadsides and launching skiffs!' : 'Tidebreaker critical: continuous broadsides!', 'warn');
        this.broadside();
        this.launch('skiff', phase === 1 ? 3 : 4);
        this.broadsideT = phase === 1 ? 14 : 9;
        if (phase === 2) this.enraged = true;
        break;
      case 'maelstrom':
        g.notify(phase === 1 ? 'The Maelstrom is pulsing an EMP and deploying hovercraft!' : 'Maelstrom critical: EMP storm!', 'warn');
        this.empBlast(6.5, 2.5);
        this.launch('hovercraft', 3);
        if (phase === 2) {
          this.enraged = true;
          this.pulseT = 4;
        }
        break;
      case 'leviathan':
        if (phase === 1) {
          g.notify('The Leviathan is launching its submarine pack. Only torpedoes reach it when it dives!', 'warn');
          this.launch('submarine', 2);
        } else {
          g.notify('Leviathan critical: it is emptying its missile silos!', 'warn');
          this.enraged = true;
          this.broadsideT = 5;
          this.launch('skiff', 4);
        }
        break;
      // ---- Afterlight bosses
      case 'choirmother':
        if (phase === 1) {
          g.notify('The Choirmother is singing: her brood pours out of the crystal!', 'warn');
          this.launch('splinter', 3);
        } else {
          g.notify('The Choirmother is singing a mending hymn: every shard near her is knitting back together!', 'warn');
          this.enraged = true;
          for (const o of g.enemies) if (o.alive && o !== this && Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 9) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.35);
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.06);
          g.fx.shockwave(this.pos, 9, [3, 1, 4, 1], 0.9);
          this.launch('wisp', 4);
        }
        break;
      case 'glassleviathan':
        g.notify(phase === 1 ? 'The Glass Leviathan is ringing: its shockwave knocks out nearby towers!' : 'Glass Leviathan critical: it is shedding gliders and ringing faster!', 'warn');
        this.empBlast(7, phase === 1 ? 3 : 3.5, [3.5, 1, 4.5]);
        this.stompT = phase === 1 ? 12 : 8;
        if (phase === 2) {
          this.enraged = true;
          this.launch('glider', 4);
        }
        break;
      case 'swarmqueen':
        if (phase === 1) {
          g.notify('The Swarm-Queen is shedding her shell: splinters everywhere!', 'warn');
          this.launch('splinter', 4);
        } else {
          g.notify('Swarm-Queen critical: she is calling the sky down!', 'warn');
          this.enraged = true;
          this.launch('wisp', 6);
        }
        break;
      case 'umbra':
        if (phase === 1) {
          g.notify('The Umbra is eclipsing everything beneath it: towers in its shadow fire at half rate!', 'warn');
          this.launch('wisp', 5);
        } else {
          g.notify('Umbra critical: its shadow is spreading!', 'warn');
          this.enraged = true;
          this.launch('wisp', 6);
        }
        break;
      default: {
        g.notify(phase === 1 ? 'The Behemoth is launching drone squadrons!' : 'Behemoth critical: it is overloading its main guns!', 'warn');
        this.launch('hornet', phase === 1 ? 3 : 4);
        if (phase === 2) this.enraged = true;
      }
    }
  }

  /** Per-frame boss abilities that keep running after a phase change. */
  updateBoss(dt) {
    const g = this.game;
    if (this.stompT !== undefined && this.stunT <= 0) {
      this.stompT -= dt;
      if (this.stompT <= 0) {
        this.stompT = this.enraged ? 9 : 13;
        this.empBlast(7, this.enraged ? 3 : 4, this.def.shard ? [3.5, 1, 4.5] : undefined);
      }
    }
    if (this.pulseT !== undefined) {
      this.pulseT -= dt;
      if (this.pulseT <= 0) {
        this.pulseT = this.type === 'maelstrom' ? 11 : this.enraged ? 8 : 11;
        this.empBlast(this.type === 'maelstrom' ? 6.5 : 8, this.type === 'maelstrom' ? 2 : 3, this.type === 'maelstrom' ? [1.5, 2.6, 6] : [1, 4, 1.6]);
      }
    }
    if (this.broadsideT !== undefined && !this.submerged) {
      this.broadsideT -= dt;
      if (this.broadsideT <= 0) {
        this.broadsideT = this.enraged ? 9 : 14;
        this.broadside();
      }
    }
    // the Matriarch knits itself back together when left alone
    if (this.def.regen && !(this.silencedT > 0) && this.hp < this.maxHp && (this.submerged || g.time - this.lastHitT > 3)) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * this.def.regen * dt * (this.submerged ? 1.8 : 1));
    }
    if (this.type === 'herald' && this.enraged) this.speedBoost = 1.6;
    if (this.type === 'matriarch' && this.enraged) this.speedBoost = 1.25;
    if (this.type === 'swarmqueen' && this.enraged) this.speedBoost = 1.3;
  }

  /** A Silencer's field: overlapping fields keep the strongest slow and vulnerability. Cloaks fail inside it. */
  silence(t, slow, vuln) {
    if (this.silencedT <= 0) {
      this.silenceSlow = slow;
      this.silenceVuln = vuln;
    } else {
      this.silenceSlow = Math.min(this.silenceSlow, slow);
      this.silenceVuln = Math.max(this.silenceVuln, vuln);
    }
    this.silencedT = Math.max(this.silencedT, t);
    if (this.cloaked) this.revealT = Math.max(this.revealT, t);
  }

  get shieldUp() {
    return this.shieldHp > 0 && this.alive;
  }

  /** Aegis carriers soak damage for everything inside their bubble. */
  absorb(amount) {
    this.shieldHp -= amount;
    this.lastShieldHit = this.game.time;
    if (this.bubble) this.bubble.material.uniforms.uHit.value = Math.min(1, this.bubble.material.uniforms.uHit.value + 0.35);
    if (this.shieldHp <= 0) {
      this.shieldHp = 0;
      this.shieldDown = this.def.shield.regen;
      const g = this.game;
      g.fx.energyBurst(this.aimPoint, [4, 1.2, 0.8], 2.2);
      g.fx.shockwave(this.pos, this.def.shield.radius * 1.3, [3, 1, 0.6, 0.9], 0.4);
      g.audio.play('shield_break', { x: this.pos.x, z: this.pos.z });
    }
  }

  get progress() {
    return this.dist / this.path.length;
  }
  get remaining() {
    return this.path.length - this.dist;
  }
  get targetable() {
    return this.alive && (!this.cloaked || this.revealT > 0) && !this.submerged && this.lit !== false;
  }
  get aimPoint() {
    return _w.set(this.pos.x, this.pos.y + (this.infantry ? 0.45 : this.rig ? this.rig.height * 0.5 : 0.5), this.pos.z);
  }

  setCloakVisual(on) {
    if (!this.rig) return;
    const m = on ? this.cloakMat : this.mat;
    this.rig.root.traverse((o) => {
      if (o.isMesh) {
        o.material = m;
        o.castShadow = !on;
      }
    });
    this.cloakVisual = on;
  }

  place(dt) {
    const L = this.game.level;
    L.samplePath(this.path, this.dist, _p, _d);
    // lateral lane offset (perpendicular to path)
    _p.x += -_d.z * this.lane;
    _p.z += _d.x * this.lane;
    if (this.air) {
      _p.y = Math.max(L.terrainHeight(_p.x, _p.z), 0) + this.altitude + Math.sin(this.walk * 0.7) * 0.15;
    } else if (this.naval) {
      // ships ride the swell
      _p.y = WATER_LEVEL + Math.sin(this.walk * 0.9 + this.id) * 0.05;
    } else {
      _p.y = L.groundHeight(_p.x, _p.z);
      if (this.def.hover) _p.y = Math.max(_p.y, -0.7) + 0.32 + Math.sin(this.walk * 2) * 0.05;
      // amphibious walkers wade through the shallows
      else if (this.def.wades && L.terrainHeight(_p.x, _p.z) < WATER_LEVEL) _p.y = WATER_LEVEL - 0.45;
    }
    if (dt > 0) this.vel.copy(_p).sub(this.pos).divideScalar(dt);
    this.pos.copy(_p);
    const targetYaw = Math.atan2(_d.x, _d.z);
    this.yaw = dt > 0 ? approachAngle(this.yaw, targetYaw, (this.infantry ? 8 : 3.2) * dt) : targetYaw;
  }

  damage(amount, warhead, source) {
    if (!this.alive || !(amount > 0) || (this.submerged && !(warhead === 'torpedo' && this.def.sub))) return 0;
    this.lastHitT = this.game.time;
    if (this.silencedT > 0) amount *= this.silenceVuln;
    const pr = this.protector;
    if (pr && pr.shieldUp && !(pr.silencedT > 0) && warhead !== 'fire' && warhead !== 'orbital') {
      pr.absorb(amount);
      if (Math.random() < 0.3) this.game.audio.play('shield_hit', { x: this.pos.x, z: this.pos.z, volume: 0.4 });
      return amount;
    }
    this.hp -= amount;
    this.flash = Math.min(1, this.flash + Math.min(0.6, (amount / this.maxHp) * 5));
    if (this.boss && this.hp > 0) this.bossPhase();
    if (this.cloaked) this.revealT = Math.max(this.revealT, 1.2);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(warhead, source);
    }
    return amount;
  }

  stopSounds() {
    this.sound?.stop(0.3);
    this.humLoop?.stop(0.3);
    this.sound = this.humLoop = null;
  }

  die(warhead, source) {
    this.stopSounds();
    if (this.bubble) {
      this.game.scene.remove(this.bubble);
      this.bubble.material.dispose();
      this.bubble = null;
    }
    this.alive = false;
    this.dying = true;
    this.deathT = 0;
    this.killedBy = warhead;
    const g = this.game, fx = g.fx;
    g.onEnemyKilled(this, source);
    if (this.cloakVisual) this.setCloakVisual(false);
    if (this.infantry) {
      this.fallDir = Math.random() < 0.5 ? 1 : -1;
      this.char = warhead === 'electric' || warhead === 'fire' || warhead === 'laser' ? 1 : 0;
      if (warhead === 'he' || warhead === 'bomb' || warhead === 'orbital') {
        this.fly = new THREE.Vector3(rand(-2, 2), rand(3, 6), rand(-2, 2));
      }
      if (warhead === 'electric') fx.energyBurst(this.aimPoint, [1.5, 2.6, 5], 0.6);
      g.audio.play('infantry_die', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
      return;
    }
    if (this.air && !this.def.shard) {
      this.fallVel = new THREE.Vector3(Math.sin(this.yaw) * this.speed, 0, Math.cos(this.yaw) * this.speed);
      this.spin = rand(2, 4) * (Math.random() < 0.5 ? -1 : 1);
      fx.explosion(this.aimPoint, 0.6, { debris: false, scorch: false });
      g.audio.play('explosion_small', { x: this.pos.x, z: this.pos.z });
      return;
    }
    const size = this.boss ? 2.4 : clamp(this.radius * 0.95, 0.7, 1.4);
    if (this.def.shard) {
      // the Shardborn do not burn: they shatter into falling glass and a last flash of light
      this.shatter = true;
      this.shatterGlass(size);
      g.audio.play(this.boss ? 'explosion_huge' : 'shield_break', { x: this.pos.x, z: this.pos.z, volume: this.boss ? 1 : 0.6 });
      if (this.boss) {
        this.bossBooms = 8;
        g.shake(1);
        g.screenFlash(0.5, [1, 0.6, 1]);
      }
      this.spawnRemains();
      return;
    }
    fx.explosion(this.aimPoint, size, { normal: g.level.terrainNormal(this.pos.x, this.pos.z) });
    g.audio.play(this.boss ? 'explosion_huge' : size > 1 ? 'explosion_large' : 'explosion_medium', { x: this.pos.x, z: this.pos.z });
    if (this.boss) {
      this.bossBooms = 8;
      g.shake(1);
      g.screenFlash(0.6);
    }
    // wreck: charred hull, turret knocked loose
    this.mat.userData.uniforms.uChar.value = 1;
    if (this.rig.turret && Math.random() < 0.6) {
      this.turretFly = new THREE.Vector3(rand(-1.5, 1.5), rand(4, 7), rand(-1.5, 1.5));
      this.turretSpin = new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    }
    this.spawnRemains();
  }

  /** what spills out when a unit dies: carried troops, cargo, split-offs */
  spawnRemains() {
    const g = this.game, fx = g.fx;
    if (this.remainsDone) return;
    this.remainsDone = true;
    if (this.def.carries) {
      const c = typeof this.def.carries === 'number' ? { type: 'conscript', n: this.def.carries } : this.def.carries;
      for (let i = 0; i < c.n; i++) {
        g.spawnEnemy(c.type, this.routeIdx, { dist: Math.max(0, this.dist - 0.4 - i * 0.35), lane: rand(-0.6, 0.6), hpMul: g.waveHpMul * 0.8, noElite: true });
      }
    }
    if (this.def.cargo && !this.selfDestruct) for (let i = 0; i < this.def.cargo.n; i++) this.spawnChild(this.def.cargo.type, i);
    // brood crawlers burst into broodlings; the Matriarch's death releases a last wave
    const sp = this.def.splits || (this.type === 'matriarch' ? { type: 'brood', n: 4 } : null);
    if (sp && !this.selfDestruct) {
      for (let i = 0; i < sp.n; i++) this.spawnChild(sp.type, i - 1);
      fx.energyBurst(this.aimPoint, this.def.shard ? [4, 1.2, 5] : [0.8, 3.5, 1.2], 1.2);
    }
  }

  /** Viper sappers ram a structure and blow up, damaging everything around them. */
  detonate() {
    const g = this.game, s = this.def.sapper;
    this.selfDestruct = true;
    this.bounty = 0;
    const at = _p.copy(this.pos).setY(this.pos.y + 0.5);
    g.fx.explosion(at, 1.5, { normal: g.level.terrainNormal(this.pos.x, this.pos.z) });
    g.fx.shockwave(this.pos, s.radius, [4, 1.6, 0.6, 1], 0.4);
    g.audio.play('explosion_large', { x: this.pos.x, z: this.pos.z });
    g.shakeAt(this.pos, 0.5);
    g.damageStructures(this.pos, s.radius, s.dmg * g.diff.enemyDmg * (this.elite ? 1.4 : 1));
    this.hp = 0;
    this.die('he', null);
  }

  update(dt) {
    const g = this.game;
    if (this.dying) return this.updateDeath(dt);
    this.flash = Math.max(0, this.flash - dt * 6);
    // status effects
    if (this.burn > 0) {
      this.burn -= dt;
      this.damage(this.burnDps * dt, 'fire', null);
      if (Math.random() < dt * 8 * g.fx.q) g.fx.fire(_v.copy(this.pos).add(_n.set(rand(-0.2, 0.2), this.infantry ? 0.4 : 0.6, rand(-0.2, 0.2))), this.infantry ? 0.5 : 0.8);
      if (!this.alive) return;
    }
    let spd = this.speed;
    if (this.slowT > 0) {
      this.slowT -= dt;
      spd *= 0.45;
    }
    if (this.silencedT > 0) {
      this.silencedT -= dt;
      spd *= this.silenceSlow;
      if (this.silencedT <= 0) this.silenceSlow = this.silenceVuln = 1;
    }
    if (this.stunT > 0) {
      this.stunT -= dt;
      spd = 0;
      if (Math.random() < dt * 10 * g.fx.q) g.fx.sparks(_v.copy(this.pos).add(_n.set(rand(-0.5, 0.5), rand(0.3, 1), rand(-0.5, 0.5))), 2, [1.5, 2.6, 6], 3);
    }
    if (this.def.siege && this.sieging) spd = 0;
    spd *= this.speedBoost || 1;
    const d = this.def;
    // Mole Borers tunnel and submarines dive: untargetable (bar torpedoes for subs) and a little faster
    const dive = d.burrow || d.sub;
    if (dive && this.stunT <= 0) {
      this.burrowT -= dt;
      if (this.burrowT <= 0) this.setSubmerged(!this.submerged, this.submerged ? dive.up : dive.down * (this.enraged ? 0.6 : 1));
      if (this.submerged) spd *= dive.speedMul ?? 1;
    }
    if (this.matriarchDive) {
      this.burrowT -= dt;
      spd *= 0.4;
      if (this.burrowT <= 0) {
        this.matriarchDive = false;
        this.setSubmerged(false, 0);
        this.launch('brood', 3);
      }
    }
    // carriers launch drones, the Matriarch births broodlings
    if (d.spawns && this.stunT <= 0 && !this.submerged && this.dist > 3) {
      this.spawnT -= dt * (this.enraged ? 1.7 : 1);
      if (this.spawnT <= 0) {
        this.spawnT = d.spawns.every;
        this.launch(d.spawns.type, d.spawns.n);
      }
    }
    if (this.boss) this.updateBoss(dt);
    this.dist += spd * dt;
    this.walk += dt * spd * (this.infantry ? 5.2 : 2.5);
    this.place(dt);
    if (this.dist >= this.path.length - (this.air ? 1.5 : 2.2)) {
      g.onEnemyLeak(this);
      this.alive = false;
      this.removeMe = true;
      this.dispose();
      return;
    }
    // cloak / reveal
    if (this.def.cloak) {
      this.revealT = Math.max(0, this.revealT - dt);
      this.scanReveal = (this.scanReveal || 0) - dt;
      if (this.scanReveal <= 0) {
        this.scanReveal = 0.25;
        if (g.isNearStructure(this.pos, 4.5)) this.revealT = Math.max(this.revealT, 0.5);
      }
      const want = this.revealT <= 0;
      if (want !== this.cloakVisual) this.setCloakVisual(want);
      if (this.cloakMat) this.cloakMat.uniforms.uReveal.value = damp(this.cloakMat.uniforms.uReveal.value, this.revealT > 0 ? 1 : 0, 8, dt);
    }
    if (d.sapper && this.stunT <= 0) {
      this.sapT = (this.sapT || 0) - dt;
      if (this.sapT <= 0) {
        this.sapT = 0.12;
        if (g.findStructureTarget(this.pos, d.sapper.trigger)) return this.detonate();
      }
    }
    if (this.stunT <= 0 && !this.submerged) this.updateWeapon(dt);
    if (this.def.heal && !(this.silencedT > 0)) this.updateHeal(dt);
    if (this.def.shield) this.updateShield(dt);
    this.updateVisual(dt);
    if (this.sound) {
      this.sound.setPosition(this.pos.x, this.pos.z);
      if (!this.infantry) this.sound.setVolume((this.stunT > 0 || this.sieging ? 0.25 : this.boss ? 1 : 0.55) * (this.cloaked && this.revealT <= 0 ? 0 : 1));
    }
    if (this.humLoop) {
      this.humLoop.setPosition(this.pos.x, this.pos.z);
      this.humLoop.setVolume(this.shieldUp ? 0.5 : 0);
    }
  }

  /** Foam wake behind anything moving on the water (fainter for a sub running under the surface). */
  wake(dt) {
    const g = this.game;
    if (this.stunT > 0 || this.sieging) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rate = (this.speed > 3 ? 18 : 10) * g.fx.q * (this.boss ? 2 : 1) * (this.submerged ? 0.4 : 1);
    if (Math.random() < dt * rate) {
      const back = this.radius * 0.9;
      const side = rand(-0.5, 0.5) * this.radius;
      g.fx.p.emit({ additive: false, pos: _v.set(this.pos.x - fx * back - fz * side, WATER_LEVEL + 0.03, this.pos.z - fz * back + fx * side), vel: _n.set(-fx * 0.3, 0, -fz * 0.3), size: this.radius * 0.5, size1: this.radius * (this.boss ? 2.2 : 1.6), life: rand(1.2, 2.2), cell: 6, stretch: -1, color: [0.9, 0.95, 1, this.submerged ? 0.25 : 0.55], color1: [0.85, 0.92, 1, 0], drag: 1.5 });
    }
    // bow spray
    if (!this.submerged && Math.random() < dt * rate * 0.5) g.fx.p.emit({ additive: false, pos: _v.set(this.pos.x + fx * this.radius * 0.9, WATER_LEVEL + 0.1, this.pos.z + fz * this.radius * 0.9), vel: _n.set(rand(-1, 1) + fx, rand(0.6, 1.4), rand(-1, 1) + fz), size: 0.25, size1: 0.6, life: 0.5, cell: 6, color: [0.95, 0.97, 1, 0.6], color1: [0.9, 0.95, 1, 0], gravity: 3 });
  }

  /** Tidebreaker broadside: shells every structure in reach. */
  broadside() {
    const g = this.game;
    const targets = g.buildings.filter((b) => b.alive && Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) < 14).slice(0, 6);
    targets.forEach((b, k) => g.weapons.after(k * 0.25, () => this.alive && g.enemyFire(this, b, { kind: 'mortar', range: 14, dmg: 45, rof: 1 })));
    g.shake(0.3);
    g.audio.play('mortar_fire', { x: this.pos.x, z: this.pos.z, volume: 1 });
  }

  setSubmerged(on, timer) {
    const g = this.game;
    this.submerged = on;
    this.burrowT = timer;
    if (on) this.target = null;
    if (this.naval) {
      // a boil of white water as the boat dives or breaks the surface
      for (let k = 0; k < (this.boss ? 16 : 7); k++) g.fx.p.emit({ additive: false, pos: _v.copy(this.pos).add(_n.set(rand(-1, 1) * this.radius, 0.05, rand(-1, 1) * this.radius)), vel: _n.set(rand(-0.6, 0.6), rand(0.6, 2), rand(-0.6, 0.6)), size: rand(0.4, 0.9), size1: rand(1.4, 2.4), life: rand(0.8, 1.4), cell: 6, color: [0.92, 0.96, 1, 0.75], color1: [0.85, 0.92, 1, 0], gravity: 2 });
      g.audio.play('impact_small', { x: this.pos.x, z: this.pos.z, volume: 0.5 });
      if (on && !this.boss && !g.sawSub) {
        g.sawSub = true;
        g.notify('Submarines are diving. Only Torpedo Batteries can hit them underwater.', 'warn');
      }
      return;
    }
    for (let k = 0; k < (this.boss ? 10 : 5); k++) g.fx.dust(_v.copy(this.pos).add(_n.set(rand(-1, 1) * this.radius, 0.2, rand(-1, 1) * this.radius)), this.boss ? 2 : 1.2);
    g.fx.debrisBurst?.(this.pos, this.boss ? 10 : 5);
    g.audio.play(on ? 'build_place' : 'explosion_small', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
  }

  updateHeal(dt) {
    const g = this.game, h = this.def.heal;
    this.healT -= dt;
    if (this.healT > 0) return;
    this.healT = 0.5;
    let n = 0;
    for (const e of g.enemies) {
      if (!e.alive || e.air || e.hp >= e.maxHp) continue;
      const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      if (d > h.radius) continue;
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * h.rate * 0.5 * (e === this ? 0.5 : 1));
      if (n++ < 4) {
        const from = this.muzzlePoint(0, new THREE.Vector3());
        g.fx.beam(from, e.aimPoint.clone(), new THREE.Color(0.6, 3, 1.2), 0.07, 0.4);
        g.fx.p.emit({ additive: true, pos: e.aimPoint, vel: _n.set(0, 1, 0), size: 0.5, size1: 0.1, life: 0.5, cell: 7, color: [0.6, 3, 1, 1], color1: [0, 1, 0.3, 0] });
      }
    }
    if (n > 0 && Math.random() < 0.35) g.audio.play('heal', { x: this.pos.x, z: this.pos.z, volume: 0.5 });
  }

  updateShield(dt) {
    const d = this.def.shield;
    if (this.shieldDown > 0) {
      this.shieldDown -= dt;
      if (this.shieldDown <= 0) {
        this.shieldHp = this.shieldMax * 0.6;
        this.game.audio.play('shield_up', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
      }
    } else if (this.game.time - (this.lastShieldHit || 0) > 3 && !(this.silencedT > 0)) {
      this.shieldHp = Math.min(this.shieldMax, this.shieldHp + this.shieldMax * 0.06 * dt);
    }
    const b = this.bubble;
    if (b) {
      b.position.copy(this.pos);
      b.position.y += 0.3;
      const u = b.material.uniforms;
      u.uHit.value = Math.max(0, u.uHit.value - dt * 4);
      const want = this.shieldUp ? 0.35 + 0.65 * (this.shieldHp / this.shieldMax) : 0;
      u.uStrength.value = damp(u.uStrength.value, want, 6, dt);
      b.visible = u.uStrength.value > 0.02;
    }
  }

  updateWeapon(dt) {
    const w = this.def.weapon;
    if (!w) return;
    const g = this.game;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.4;
      if (!this.target || !this.target.alive || this.target.pos.distanceTo(this.pos) > w.range + 1) {
        this.target = g.findStructureTarget(this.pos, w.range);
      }
    }
    this.cooldown -= dt;
    const t = this.target;
    if (this.def.siege) {
      this.siegeT -= dt;
      if (this.sieging && (this.siegeT <= 0 || !t || !t.alive)) {
        this.sieging = false;
        this.siegeT = 5; // drive on for a while before deploying again
      } else if (!this.sieging && this.siegeT <= 0 && t && t.alive) {
        this.sieging = true;
        this.siegeT = 8;
        if (!this.game.sawArtillery) {
          this.game.sawArtillery = true;
          this.game.say('artillery');
        }
      }
    }
    if (!t || !t.alive) {
      if (this.rig?.turret) this.rig.turret.rotation.y = damp(this.rig.turret.rotation.y, 0, 3, dt);
      return;
    }
    if (this.def.siege && !this.sieging) return;
    // aim turret
    let aligned = true;
    if (this.rig?.turret) {
      const want = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.yaw;
      const cur = this.rig.turret.rotation.y;
      this.rig.turret.rotation.y = approachAngle(cur, want, 3.5 * dt);
      aligned = Math.abs(angleDiff(this.rig.turret.rotation.y, want)) < 0.2;
    }
    if (this.cooldown <= 0 && aligned) {
      this.cooldown = (1 / w.rof) * rand(0.9, 1.1) * (this.enraged ? 0.5 : 1);
      if (this.cloaked) this.revealT = Math.max(this.revealT, 1.5);
      g.enemyFire(this, t, w);
    }
  }

  muzzlePoint(i = 0, out = new THREE.Vector3()) {
    if (this.rig && this.rig.muzzles.length) {
      this.rig.root.updateMatrixWorld(true);
      const m = this.rig.muzzles[i % this.rig.muzzles.length];
      return m.getWorldPosition(out);
    }
    return out.set(this.pos.x + Math.sin(this.yaw) * 0.35, this.pos.y + 0.6, this.pos.z + Math.cos(this.yaw) * 0.35);
  }

  updateVisual(dt) {
    const g = this.game;
    if (this.infantry) return;
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    // tunnelling: sink below the terrain and leave a churned dust trail
    this.sink = damp(this.sink, this.submerged ? (this.naval ? r.height * 0.9 + 0.2 : r.height + 0.5) : 0, this.naval ? 2.5 : 5, dt);
    if (this.sink > 0.01) {
      r.root.position.y -= this.sink;
      if (this.submerged && !this.naval && Math.random() < dt * (this.boss ? 30 : 14) * g.fx.q) g.fx.dust(_v.copy(this.pos).add(_n.set(rand(-0.5, 0.5) * this.radius, 0.1, rand(-0.5, 0.5) * this.radius)), this.boss ? 1.6 : 0.9, [0.45, 0.38, 0.3, 0.6]);
    }
    // rig-specific animation
    const t = g.time;
    if (r.rotors && !this.air) for (const ro of r.rotors) ro.rotation.y += dt * 26;
    if (r.stacks && Math.random() < dt * 6 * g.fx.q) for (const st of r.stacks) g.fx.smokePuff(st.getWorldPosition(_v), 0.6, [0.12, 0.12, 0.13, 0.5], 2.6, _n.set(0.2, 1.4, 0.1));
    if (this.naval || this.def.hover || (this.def.wades && this.pos.y < WATER_LEVEL)) this.wake(dt);
    if (r.dish) r.dish.rotation.y += dt * 1.6;
    if (r.drill) r.drill.rotation.z += dt * (this.submerged ? 26 : 9);
    if (r.core) r.core.rotation.y += dt * (this.enraged ? 2.4 : 0.7);
    if (r.rings) r.rings.rotation.y -= dt * (this.pulseT !== undefined ? 2.2 : 0.9);
    if (r.sacs) r.sacs.scale.setScalar(1 + Math.sin(t * (this.enraged ? 7 : 3.5)) * 0.06);
    // the Afterlight models animate themselves
    if (r.tick) r.tick(dt, { speed: this.stunT > 0 || this.sieging ? 0 : this.speed * (this.speedBoost || 1), t, sieging: !!this.sieging, enraged: !!this.enraged, phase: this.phase || 0, stunned: this.stunT > 0 });
    if (r.crawlLegs) {
      const k = this.walk * 2.2;
      for (const L of r.crawlLegs) L.g.rotation.x = Math.sin(k + L.phase) * 0.45 * (this.stunT > 0 ? 0 : 1);
    }
    if (this.mat) {
      const u = this.mat.userData.uniforms;
      u.uFlash.value = this.flash * 0.3;
      u.uRim.value = g.hover.enemy === this ? 1.1 : this.stunT > 0 ? 0.8 : this.elite ? 0.55 : 0.14;
      if (this.stunT > 0) u.uRimColor.value.setRGB(0.4, 0.8, 2.0);
      else if (this.silencedT > 0) {
        u.uRim.value = Math.max(u.uRim.value, 0.5);
        u.uRimColor.value.setRGB(1.3, 1.1, 2.6);
      } else if (this.elite) u.uRimColor.value.setRGB(1.6, 1.1, 0.3);
      else u.uRimColor.value.setRGB(1.0, 0.22, 0.12);
    }
    if (this.air) {
      const turn = angleDiff(this.lastYaw ?? this.yaw, this.yaw) / Math.max(dt, 1e-3);
      this.lastYaw = this.yaw;
      r.body.rotation.z = damp(r.body.rotation.z, clamp(-turn * 0.25, -0.5, 0.5), 4, dt);
      r.body.rotation.x = 0.12;
      if (r.rotors) for (const ro of r.rotors) ro.rotation.y += dt * 30;
      if (r.tailRotor) r.tailRotor.rotation.x += dt * 40;
      // engine glow trail
      if (this.type === 'hornet' && Math.random() < dt * 20 * g.fx.q) {
        g.fx.p.emit({ additive: true, pos: _v.copy(this.pos).addScaledVector(_d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), -0.5), size: 0.25, size1: 0.05, life: 0.25, cell: 0, color: [4, 1.6, 0.4, 1], color1: [1, 0.2, 0, 0] });
      }
      return;
    }
    // ships pitch and roll on the swell instead of following the terrain
    if (this.naval) {
      r.body.rotation.x = Math.sin(this.walk * 0.9 + this.id) * (this.boss ? 0.015 : 0.04);
      r.body.rotation.z = Math.sin(this.walk * 0.7 + this.id * 2) * (this.boss ? 0.02 : 0.05);
      for (const rc of r.recoil) rc.position.z = damp(rc.position.z, 0, 10, dt);
      return;
    }
    // terrain tilt
    const L = g.level;
    L.terrainNormal(this.pos.x, this.pos.z, _n);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const pitch = -Math.atan2(_n.x * fx + _n.z * fz, _n.y);
    const roll = Math.atan2(_n.x * fz - _n.z * fx, _n.y);
    r.body.rotation.x = damp(r.body.rotation.x, pitch * 0.8, 6, dt);
    r.body.rotation.z = damp(r.body.rotation.z, roll * 0.8, 6, dt);
    if (r.wheels) for (const w of r.wheels) w.rotation.x += this.speed * dt / 0.2;
    if (r.walker) {
      const s = Math.sin(this.walk * 1.6);
      r.legs.l.hip.rotation.x = s * 0.5;
      r.legs.r.hip.rotation.x = -s * 0.5;
      r.legs.l.knee.rotation.x = Math.max(0, -s) * 0.7;
      r.legs.r.knee.rotation.x = Math.max(0, s) * 0.7;
      r.body.position.y = Math.abs(Math.cos(this.walk * 1.6)) * 0.08;
      const step = Math.sign(Math.sin(this.walk * 1.6));
      if (step !== this.lastStep) {
        this.lastStep = step;
        g.audio.play('mech_step', { x: this.pos.x, z: this.pos.z, volume: this.boss ? 1 : 0.55 });
        if (this.boss) {
          g.shakeAt(this.pos, 0.12);
          for (let k = 0; k < 3; k++) g.fx.dust(_v.copy(this.pos).add(_n.set(rand(-1.2, 1.2), 0.1, rand(-1.2, 1.2))), 1.6);
        }
      }
      if (Math.abs(s) > 0.98 && Math.random() < 0.3) g.fx.dust(this.pos, 0.6);
    }
    for (const rc of r.recoil) rc.position.z = damp(rc.position.z, 0, 10, dt);
    // tread / tyre marks
    if (!this.def.hover && !r.glide && !r.walker && !r.crawlLegs && this.pos.y > WATER_LEVEL) {
      this.trackD = (this.trackD || 0) + this.speed * dt * (this.stunT > 0 || this.sieging ? 0 : 1);
      if (this.trackD > 0.55) {
        this.trackD = 0;
        g.fx.tracks.add(this.pos, this.yaw, r.treads ? r.radius * 1.15 : 0.95, _n);
      }
    }
    // dust from tracks
    if (r.glide && Math.random() < dt * 10 * g.fx.q) {
      // shards leave a glitter of light, not dust
      g.fx.p.emit({ additive: true, pos: _v.copy(this.pos).setY(this.pos.y + 0.25 + Math.random() * 0.4), size: 0.22, size1: 0.05, life: 0.7, cell: ATLAS.SOFTDOT, color: [3, 0.9, 4, 1], color1: [1, 0.2, 2, 0], vel: _n.set(0, 0.4, 0) });
    } else if (!this.def.hover && this.pos.y > WATER_LEVEL && Math.random() < dt * (this.speed > 3 ? 10 : 4) * g.fx.q * (this.boss ? 3 : 1)) {
      g.fx.dust(_v.copy(this.pos).addScaledVector(_d.set(fx, 0, fz), -this.radius * 0.8).setY(this.pos.y + 0.15), this.boss ? 1.6 : 0.7);
    }
    if (this.def.hover && this.pos.y > WATER_LEVEL + 0.4 && Math.random() < dt * 8 * g.fx.q) {
      g.fx.dust(_v.copy(this.pos).setY(this.pos.y - 0.2), 0.8, [0.6, 0.6, 0.6, 0.3]);
    }
    // damage smoke
    if (this.hp < this.maxHp * 0.4 && Math.random() < dt * 4 * g.fx.q) g.fx.smokePuff(_v.copy(this.pos).setY(this.pos.y + r.height * 0.8), 0.5, [0.15, 0.15, 0.15, 0.5], 1.6);
  }

  /** a burst of glass: stretched shards that fall and fade, a magenta flash, a ring of light */
  shatterGlass(size) {
    const g = this.game, fx = g.fx, at = this.aimPoint.clone();
    const n = Math.round((this.boss ? 70 : 22) * fx.q);
    for (let k = 0; k < n; k++) {
      const v = _n.set(rand(-1, 1), rand(0.6, 2), rand(-1, 1)).normalize().multiplyScalar(rand(3, 8) * (this.boss ? 1.6 : 1));
      const glass = k % 3 === 0;
      fx.p.emit({ additive: !glass, pos: _v.copy(at).add(_d.set(rand(-0.4, 0.4), rand(-0.3, 0.3), rand(-0.4, 0.4)).multiplyScalar(size)), vel: v, size: glass ? 0.22 : 0.16, size1: 0.05, life: rand(0.5, 1.1), cell: ATLAS.SOFTDOT, stretch: 0.06, gravity: 14, color: glass ? [0.95, 0.85, 1, 0.9] : [4, 1.2, 5, 1], color1: glass ? [0.8, 0.6, 1, 0] : [1.2, 0.3, 2, 0] });
    }
    fx.energyBurst(at, [4.5, 1.3, 5.5], size * 1.3);
    fx.shockwave(this.pos, 1.6 * size, [3, 0.9, 4, 1], 0.35);
    fx.lights.flash(at, 0xd85cff, 12, 5 + size * 3, 0.25);
  }

  updateDeath(dt) {
    const g = this.game;
    this.deathT += dt;
    if (this.shatter) {
      // shrink and lift away as the glass falls; bosses keep breaking apart a while longer
      const r = this.rig, life = this.boss ? 2.6 : 0.45;
      const k = clamp(1 - this.deathT / life, 0, 1);
      r.root.scale.setScalar(Math.max(0.001, k * k) * (this.elite ? 1.1 : 1));
      r.root.position.y = this.pos.y + (1 - k) * 0.6;
      if (this.bossBooms > 0 && Math.random() < dt * 5) {
        this.bossBooms--;
        this.shatterGlass(1.4);
        g.shake(0.3);
      }
      if (this.deathT > life) {
        this.removeMe = true;
        this.dispose();
      }
      return;
    }
    if (this.infantry) {
      this.fall = Math.min(1, this.deathT / 0.35);
      if (this.fly) {
        this.fly.y -= 18 * dt;
        this.pos.addScaledVector(this.fly, dt);
        const gy = g.level.groundHeight(this.pos.x, this.pos.z);
        if (this.pos.y < gy) {
          this.pos.y = gy;
          this.fly = null;
        }
      }
      if (this.char && this.deathT < 1.5 && Math.random() < dt * 8) g.fx.smokePuff(_v.copy(this.pos).setY(this.pos.y + 0.2), 0.3, [0.1, 0.1, 0.1, 0.4], 1.2);
      if (this.deathT > 2.5) this.sink = (this.deathT - 2.5) * 0.4;
      if (this.deathT > 3.5) this.removeMe = true;
      return;
    }
    const r = this.rig;
    if (this.air) {
      this.fallVel.y -= 9 * dt;
      this.pos.addScaledVector(this.fallVel, dt);
      this.yaw += this.spin * dt;
      r.root.position.copy(this.pos);
      r.root.rotation.y = this.yaw;
      r.body.rotation.x += dt * 0.6;
      if (Math.random() < dt * 30 * g.fx.q) g.fx.smokePuff(this.pos, 0.7, [0.1, 0.1, 0.1, 0.6], 2);
      if (Math.random() < dt * 20 * g.fx.q) g.fx.fire(this.pos, 0.7);
      const gy = g.level.terrainHeight(this.pos.x, this.pos.z);
      if (this.pos.y <= Math.max(gy, -0.7) + 0.2) {
        g.fx.explosion(this.pos, 1.1, { normal: g.level.terrainNormal(this.pos.x, this.pos.z) });
        g.audio.play('explosion_medium', { x: this.pos.x, z: this.pos.z });
        this.removeMe = true;
        this.dispose();
      }
      return;
    }
    if (this.bossBooms > 0 && Math.random() < dt * 6) {
      this.bossBooms--;
      g.fx.explosion(_v.copy(this.pos).add(_n.set(rand(-1.8, 1.8), rand(0.5, 2), rand(-1.8, 1.8))), rand(0.9, 1.6));
      g.audio.play('explosion_large', { x: this.pos.x, z: this.pos.z });
      g.shake(0.4);
    }
    if (this.turretFly && r.turret) {
      this.turretFly.y -= 20 * dt;
      r.turret.position.addScaledVector(this.turretFly, dt);
      r.turret.rotation.x += this.turretSpin.x * dt;
      r.turret.rotation.z += this.turretSpin.z * dt;
      if (r.turret.position.y < 0) {
        r.turret.position.y = 0;
        this.turretFly = null;
      }
    }
    if (this.naval) {
      // the wreck lists, burns briefly and slips under
      r.root.position.y = this.pos.y - this.deathT * (this.boss ? 0.35 : 0.55);
      r.body.rotation.z = damp(r.body.rotation.z, 0.5, 0.8, dt);
      r.body.rotation.x = damp(r.body.rotation.x, -0.25, 0.8, dt);
      if (this.deathT < 3) g.fx.burning(_v.copy(this.pos).setY(WATER_LEVEL + r.height * 0.4), this.boss ? 2 : 0.8, dt);
      if (Math.random() < dt * 10 * g.fx.q) g.fx.p.emit({ additive: false, pos: _v.copy(this.pos).add(_n.set(rand(-1, 1) * this.radius, 0, rand(-1, 1) * this.radius)).setY(WATER_LEVEL + 0.05), vel: _n.set(0, rand(0.4, 1), 0), size: 0.2, size1: 0.7, life: 0.8, cell: 6, color: [0.9, 0.95, 1, 0.6], color1: [0.9, 0.95, 1, 0] });
      if (this.deathT > (this.boss ? 8 : 5)) {
        this.removeMe = true;
        this.dispose();
      }
      return;
    }
    if (this.deathT < 7) g.fx.burning(_v.copy(this.pos).setY(this.pos.y + r.height * 0.6), this.boss ? 2 : 1 - this.deathT / 8, dt);
    if (this.deathT > 7) r.root.position.y = this.pos.y - (this.deathT - 7) * 0.5;
    if (this.deathT > 9) {
      this.removeMe = true;
      this.dispose();
    }
  }

  dispose() {
    this.stopSounds();
    if (this.bubble) {
      this.game.scene.remove(this.bubble);
      this.bubble.material.dispose();
      this.bubble = null;
    }
    if (this.rig) {
      this.game.scene.remove(this.rig.root);
      this.mat?.dispose();
      this.cloakMat?.dispose();
      this.rig = null;
    }
  }
}
