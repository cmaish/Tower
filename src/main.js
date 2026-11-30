import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/oxanium/latin-700.css';
import '@fontsource/oxanium/latin-800.css';
import './style.css';
import './core/fog.js';
import './models/afterlight.js';
import * as THREE from 'three';
import { Renderer } from './core/renderer.js';
import { Input } from './core/input.js';
import { makeTerrainDetail, makePanelTexture, makeParticleAtlas, makeScorchTexture } from './core/textures.js';
import { setPanelTexture, globalUniforms } from './core/materials.js';
import { AudioSystem } from './audio/audio.js';
import { Game } from './game/game.js';
import { MAPS, getMap } from './world/maps.js';
import { BUILDINGS, DEFENSES, SUPPORT } from './game/defs.js';
import { SQUADS } from './game/offense.js';
import { HUD } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { renderCameos } from './ui/cameos.js';
import { rand, touchUI, fullscreenSupported } from './core/util.js';

const VERSION = '1.0.0';
const LS_SETTINGS = 'ironperimeter.settings.v1';
const LS_PROGRESS = 'ironperimeter.progress.v1';

function load(key, def) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ? { ...def, ...v } : def;
  } catch {
    return def;
  }
}
function save(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

// Fullscreen API (prefixed on older Safari). iPhone Safari has none: there, installing to the
// home screen is the only way to hide the browser bars.
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

class App {
  constructor() {
    this.version = VERSION;
    this.params = new URLSearchParams(location.search);
    this.settings = load(LS_SETTINGS, {
      quality: isMobile ? 'medium' : 'high',
      volumes: { master: 0.85, music: 0.55, sfx: 0.9, voice: 0.9 },
      speech: true,
      shake: 1,
      flashes: true,
      fps: false,
      edgeScroll: true,
      difficulty: 'veteran',
    });
    if (this.settings.autoFullscreen === undefined) this.settings.autoFullscreen = true;
    if (this.params.get('q')) this.settings.quality = this.params.get('q');
    this.progress = load(LS_PROGRESS, {});
    this.canvas = document.getElementById('view');
    this.renderer = new Renderer(this.canvas);
    this.renderer.setQuality(this.settings.quality);
    this.audio = new AudioSystem();
    this.menus = new Menus(this);
    this.hud = new HUD(this);
    this.game = null;
    this.last = performance.now();
    this.fpsEl = document.createElement('div');
    this.fpsEl.className = 'fps';
    document.body.appendChild(this.fpsEl);
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 200));
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.installPrompt = e;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.game && this.mode === 'game' && !this.game.paused && this.game.phase === 'battle') this.togglePause(true, true);
    });
    // Leaving fullscreen mid-battle (Esc, the Android back gesture) pauses the game, so the
    // Resume tap that follows can put it straight back into fullscreen.
    const onFullscreenChange = () => {
      if (fsElement()) {
        this.inFullscreen = true;
        return;
      }
      if (!this.inFullscreen) return;
      this.inFullscreen = false;
      this.fsExitAt = performance.now();
      const g = this.game;
      if (this.settings.autoFullscreen && g && this.mode === 'game' && g.phase === 'battle' && !g.paused) this.togglePause(true);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    // iOS Safari ignores user-scalable=no; stop its page pinch-zoom so two-finger gestures reach the map.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    const unlock = () => {
      const was = this.audio.ready;
      this.audio.unlock();
      this.applyAudio();
      if (was) return;
      setTimeout(() => {
        if (!this.audio.ready) return;
        if (this.mode === 'game') this.audio.music.play('battle');
        else this.audio.music.play('menu');
      }, 50);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  saveSettings() {
    save(LS_SETTINGS, this.settings);
  }

  applyQuality() {
    this.renderer.setQuality(this.settings.quality);
    if (this.game) {
      this.game.env.setShadowSize(this.renderer.q.shadow);
      this.renderer.setScene(this.game.scene, this.game.cam.camera);
      this.renderer.setGrade(this.game.level.theme.grade);
    }
  }

  applyAudio() {
    const v = this.settings.volumes;
    this.audio.setVolumes({ master: v.master, sfx: v.sfx, music: v.music, voice: v.voice });
    this.audio.voice.setEnabled(!!this.settings.speech);
  }

  async boot() {
    const ld = this.menus.loading();
    const tick = () => new Promise((r) => setTimeout(r, 0));
    ld.set(0.05, 'Generating terrain textures');
    await tick();
    this.textures = {
      detail: makeTerrainDetail(512),
      atlas: makeParticleAtlas(),
      scorch: makeScorchTexture(256),
    };
    ld.set(0.25, 'Fabricating armour plating');
    await tick();
    setPanelTexture(makePanelTexture(512));
    ld.set(0.4, 'Rendering unit portraits');
    await tick();
    this.cameos = await renderCameos();
    ld.set(0.55, 'Deploying forward command');
    await tick();
    this.input = new Input(this.canvas, null, this.inputHandler());
    this.input.edgeScroll = this.settings.edgeScroll;
    if (this.params.get('map')) {
      await this.startMission(this.params.get('map'), this.params.get('diff') || 'veteran', false, ld, { brief: !!this.params.get('brief') });
    } else {
      await this.loadAttract((p, t) => ld.set(0.55 + p * 0.45, t));
      ld.done();
      this.showTitle();
    }
    requestAnimationFrame((t) => this.loop(t));
    window.__ready = true;
  }

  // ------------------------------------------------------------------ attract mode
  async loadAttract(progress) {
    this.disposeGame();
    const g = new Game(this, MAPS[0], 'recruit', { attract: true });
    await g.load(this.textures, progress);
    g.attract = true;
    g.credits = 1e9;
    g.countdown = 2;
    g.integrity = g.maxIntegrity = 9999;
    g.audio = this.silentAudio();
    g.say = () => {};
    g.notify = () => {};
    // place a representative defence
    const L = g.level;
    const types = ['vulcan', 'cannon', 'arc', 'lance', 'sam', 'howitzer', 'flame', 'vulcan', 'cannon', 'arc', 'vulcan', 'lance'];
    const spots = [];
    for (let j = 0; j < L.H; j++)
      for (let i = 0; i < L.W; i++) {
        if (!L.isBuildable(i, j)) continue;
        let near = false;
        for (let y = j - 1; y <= j + 1; y++) for (let x = i - 1; x <= i + 1; x++) if (L.roadTiles.has(L.idx(x, y)) && L.inside(x, y)) near = true;
        if (near) spots.push([i, j]);
      }
    let k = 0;
    for (let n = 0; n < 40 && k < types.length; n++) {
      const s = spots[(n * 7919 + 13) % spots.length];
      if (!L.isBuildable(s[0], s[1])) continue;
      const b = g.placeAt(types[k++], s[0], s[1]);
      if (b) {
        b.state = 'active';
        b.buildT = 1;
        b.setBuildProgress(1);
        const r = Math.random();
        b.tier = r < 0.35 ? 2 : r < 0.65 ? 1 : 0;
        if (b.tier === 2) b.spec = Math.random() < 0.6 ? 'b' : 'a';
        b.buildModel();
      }
    }
    for (let i = 0; i < 3; i++) {
      const pp = spots.find(([i2, j2]) => g.canPlace('power', i2, j2).ok);
      if (pp) {
        const b = g.placeAt('power', pp[0], pp[1]);
        if (b) {
          b.state = 'active';
          b.setBuildProgress(1);
        }
      }
    }
    g.fx.clear();
    g.diff = { ...g.diff, hp: 0.6, enemyDmg: 0.0 };
    g.onEnemyLeak = (e) => e.dispose && e.dispose();
    g.victory = () => {};
    // cinematic orbit
    const c = L.hqCenter.clone().multiplyScalar(0.25);
    let a = 0.6;
    g.cam.cinematic = {
      update(cam, dt) {
        a += dt * 0.035;
        const R = 46;
        cam.camera.position.set(c.x + Math.sin(a) * R, 21, c.z + Math.cos(a) * R);
        cam.camera.lookAt(c.x, 0, c.z);
        cam.target.set(c.x, 0, c.z);
      },
    };
    g.waves.forEach((w) => w.groups.forEach((gr) => (gr.count = Math.ceil(gr.count * 0.6))));
    this.game = g;
    this.mode = 'title';
    this.input.cam = g.cam;
    this.input.enabled = false;
  }

  silentAudio() {
    const a = this.audio;
    return {
      play: (n, o = {}) => {
        if (['explosion_large', 'explosion_medium', 'cannon', 'tesla_zap', 'laser_fire', 'artillery_fire'].includes(n)) a.play(n, { ...o, x: undefined, z: undefined, volume: (o.volume ?? 1) * 0.12 });
      },
      loop: () => null,
      setListener: () => {},
      music: { setIntensity: () => {}, sting: () => {} },
      voice: { say: () => '' },
    };
  }

  showTitle() {
    this.mode = 'title';
    document.body.classList.add('in-menu');
    document.body.classList.remove('in-game');
    this.menus.title();
    if (this.audio.ready) this.audio.music.play('menu');
  }

  // ------------------------------------------------------------------ missions
  /**
   * Enter fullscreen (and lock landscape where the browser allows it). Must run inside a user
   * gesture; everywhere it is refused (iPhone Safari, some embedded views) it does nothing.
   */
  enterFullscreen() {
    if (!this.settings.autoFullscreen || !fullscreenSupported() || fsElement()) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) return;
    try {
      Promise.resolve(req.call(el, { navigationUI: 'hide' }))
        .then(() => (isMobile ? screen.orientation?.lock?.('landscape') : null))
        .catch(() => {});
    } catch {
      /* refused */
    }
  }

  async startMission(mapId, diff, endless = false, existingLoader = null, { brief = true } = {}) {
    this.enterFullscreen();
    this.menus.clear();
    this.hud.unmount();
    const ld = existingLoader || this.menus.loading(mapId);
    this.mode = 'loading';
    this.disposeGame();
    const def = getMap(mapId);
    const g = new Game(this, def, diff, { endless });
    await g.load(this.textures, (p, t) => ld.set(existingLoader ? 0.55 + p * 0.45 : p, t));
    this.game = g;
    this.lastMission = { mapId, diff, endless };
    this.input.cam = g.cam;
    this.input.enabled = true;
    this.hud.mount(g, this.cameos);
    g.on('end', (r) => this.onEnd(r));
    ld.done();
    this.mode = 'game';
    document.body.classList.remove('in-menu');
    document.body.classList.add('in-game');
    this.audio.music.setTheme?.(g.level.theme.audio || def.theme);
    this.audio.music.play('battle');
    g.startAmbience();
    // intro: fly along the enemy approach route to the command centre
    const begin = () => {
      if (this.game !== g) return;
      g.introFlyover();
      setTimeout(() => g.say(g.commodore ? 'welcome_commodore' : 'welcome'), 600);
      const deployTip = touchUI() ? 'Tap DEPLOY to send the first wave early for bonus credits.' : 'Press SPACE to deploy the first wave early.';
      const kinds = new Set(g.level.routes.map((r) => r.kind));
      const where = kinds.has('sea') ? (kinds.has('land') ? 'the roads and sea lanes' : 'the sea lanes') : 'the roads';
      setTimeout(() => this.game === g && g.notify(`Build defences along ${where}. ${deployTip}`, 'info'), 2600);
    };
    // the campaign story plays as an incoming transmission before the operation starts
    // (not again on a restart of the same operation, in endless mode, or from a test URL)
    const showBrief = brief && !endless && !!def.briefing && this.lastBriefed !== mapId;
    this.lastBriefed = mapId;
    if (!showBrief) return begin();
    g.paused = true;
    this.briefingOpen = true;
    this.menus.briefing(def, () => {
      this.briefingOpen = false;
      if (this.game !== g) return;
      this.togglePause(false);
      begin();
    });
  }

  restart() {
    const m = this.lastMission;
    if (!m) return this.quitToTitle();
    this.menus.clear();
    this.startMission(m.mapId, m.diff, m.endless);
  }

  continueEndless() {
    this.enterFullscreen();
    const g = this.game;
    g.endless = true;
    g.phase = 'battle';
    g.countdown = 15;
    this.menus.clear();
    this.audio.music.play('battle');
  }

  async quitToTitle() {
    this.menus.clear();
    this.hud.unmount();
    this.lastBriefed = null;
    this.briefingOpen = false;
    const ld = this.menus.loading();
    await this.loadAttract((p, t) => ld.set(p, t));
    ld.done();
    this.showTitle();
  }

  onEnd(result) {
    const g = this.game;
    if (result.win) {
      const p = this.progress[g.def.id] || {};
      p.won = true;
      p.stars = Math.max(p.stars || 0, result.stars);
      this.progress[g.def.id] = p;
      save(LS_PROGRESS, this.progress);
    }
    this.menus.results(g, result);
  }

  togglePause(force, showMenu = true) {
    const g = this.game;
    if (!g || this.mode !== 'game') return;
    if (this.briefingOpen) return; // the briefing already holds the game
    const want = force ?? !g.paused;
    // Esc both exits fullscreen and reaches us as a key press; don't let it undo the pause.
    if (!want && performance.now() - (this.fsExitAt || 0) < 500) return;
    if (!want) this.enterFullscreen();
    g.paused = want;
    this.audio.setPaused?.(want);
    document.querySelectorAll('.modal.pause').forEach((e) => e.remove());
    if (want && showMenu) this.menus.pause();
    if (!want) document.querySelectorAll('.modal').forEach((e) => e.remove());
  }

  install() {
    if (!this.installPrompt) return;
    this.installPrompt.prompt();
    this.installPrompt = null;
  }

  disposeGame() {
    if (this.game) {
      this.game.dispose();
      this.game = null;
    }
  }

  onResize() {
    this.renderer.resize();
    if (this.game) {
      this.game.cam.camera.aspect = innerWidth / innerHeight;
      this.game.cam.camera.updateProjectionMatrix();
    }
    this.hud.resize();
  }

  // ------------------------------------------------------------------ input
  inputHandler() {
    const app = this;
    return {
      onClick: (x, y, e, type) => {
        if (type === 'touch') app.hud.hideTip();
        return app.mode === 'game' && !app.game?.skipIntro() && app.game?.click(x, y, e, type);
      },
      onRightClick: () => app.mode === 'game' && app.game?.rightClick(),
      onHover: (x, y) => app.mode === 'game' && app.game?.pointerMove(x, y),
      onTouchMove: () => {},
      canLeftDrag: () => app.mode === 'game' && !app.game?.placing,
      sidebarWidth: () => (app.mode === 'game' ? app.hud.sidebarWidth : 0),
      onKey: (e) => app.onKey(e),
    };
  }

  onKey(e) {
    const g = this.game;
    if (this.mode !== 'game' || !g) return;
    if (this.briefingOpen) {
      if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) {
        e.preventDefault();
        this.menus.closeBriefing();
      }
      return;
    }
    if (g.skipIntro()) return;
    if (e.code === 'Escape') {
      if (g.placing || g.mode) g.cancelModes();
      else if (g.selected) g.select(null);
      else if (g.heroSelected) g.selectHero(false);
      else this.togglePause();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Pause') return this.togglePause();
    if (g.paused) return;
    if (g.offense && this.hud.tab === 'assault') {
      const sq = Object.keys(SQUADS).find((t) => SQUADS[t].hotkey === e.key);
      if (sq) return g.startSquad(sq);
    }
    const all = [...g.arsenal.defense, ...g.arsenal.support];
    const hk = all.find((t) => BUILDINGS[t].hotkey === e.key);
    if (hk) {
      this.hud.tab = BUILDINGS[hk].cat === 'defense' ? 'defense' : 'support';
      this.hud.buildCameos();
      g.startPlacing(hk);
      return;
    }
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        g.callWave();
        break;
      case 'KeyF':
        g.setSpeed(g.speed >= 3 ? 1 : g.speed + 1);
        this.audio.play('ui_click');
        break;
      case 'KeyR':
        g.setMode('repair');
        break;
      case 'KeyX':
      case 'Delete':
        if (g.selected && e.code === 'Delete') g.sellBuilding(g.selected);
        else g.setMode('sell');
        break;
      case 'KeyU':
        if (g.selected) g.upgradeBuilding(g.selected);
        break;
      case 'KeyT':
        if (g.selected?.isDefense) {
          const modes = ['first', 'last', 'strong', 'close'];
          g.selected.targetMode = modes[(modes.indexOf(g.selected.targetMode) + 1) % 4];
          g.selected.target = null;
          this.hud.renderSelection(g.selected);
          this.audio.play('ui_click');
        }
        break;
      case 'KeyZ':
        g.setMode('air');
        break;
      case 'KeyC':
        g.setMode('orbital');
        break;
      case 'KeyV':
        g.setMode('reinf');
        break;
      case 'KeyH':
        // the Warden when there is one (pressing again while selected jumps home), else home
        if (g.hero?.alive && !g.heroSelected) g.selectHero(true, true);
        else g.cam.goal.set(g.level.hqCenter.x, 0, g.level.hqCenter.z);
        break;
      case 'KeyG':
        if (g.hero) this.audio.play(g.hero.castFlare() ? 'ui_click' : 'ui_error');
        break;
      case 'KeyB':
        if (g.hero) this.audio.play(g.hero.castBulwark() ? 'ui_click' : 'ui_error');
        break;
    }
  }

  // ------------------------------------------------------------------ loop
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const g = this.game;
    if (g && g.phase !== 'loading') {
      // a fault in the simulation or HUD must never stop the frame from rendering,
      // or the game looks frozen; log it once and carry on
      try {
        if (this.mode === 'game' || this.mode === 'title') {
          this.input.update(dt);
          g.update(dt);
          if (this.mode === 'game') this.hud.update(dt);
        }
      } catch (e) {
        if (!this.loopErr || this.loopErr !== e.message) console.error('[loop]', e);
        this.loopErr = e.message;
      }
      this.renderer.render(dt, now / 1000);
    }
    if (this.settings.fps) {
      this.fpsAcc = (this.fpsAcc || 0) + dt;
      this.fpsN = (this.fpsN || 0) + 1;
      if (this.fpsAcc > 0.5) {
        const info = this.renderer.renderer.info;
        this.fpsEl.textContent = `${Math.round(this.fpsN / this.fpsAcc)} FPS · ${info.render.calls} calls · ${Math.round(info.render.triangles / 1000)}k tris · x${this.renderer.dprScale.toFixed(2)}`;
        this.fpsAcc = 0;
        this.fpsN = 0;
      }
      this.fpsEl.style.display = 'block';
    } else this.fpsEl.style.display = 'none';
  }
}

const app = new App();
window.__app = app;
app.boot().catch((e) => {
  console.error(e);
  document.getElementById('ui').innerHTML = `<div class="fatal">Failed to start: ${e.message}<br><small>Your browser may not support WebGL2.</small></div>`;
});
