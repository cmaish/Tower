// In-battle HUD: sidebar, top bar, selection panel, tooltips, messages, overlay canvas.
import * as THREE from 'three';
import { BUILDINGS, DEFENSES, SUPPORT, ENEMIES, RANKS, ARMOR_LABEL, totalCost } from '../game/defs.js';
import { formatCredits, clamp, touchUI } from '../core/util.js';
import { TECH } from '../game/tech.js';
import { T, TILE } from '../world/level.js';
import { HERO } from '../game/hero.js';
import { SQUADS, SQUAD_LIST } from '../game/offense.js';

export const ICON = {
  wrench: '<svg viewBox="0 0 24 24"><path d="M21.7 6.3a6 6 0 0 1-7.9 7.3L6.4 21a2.1 2.1 0 0 1-3-3l7.4-7.4a6 6 0 0 1 7.3-7.9l-3.5 3.5 2.1 2.1z" fill="currentColor"/></svg>',
  sell: '<svg viewBox="0 0 24 24"><path d="M12 2v20M17 6.5c-1-1.5-3-2.3-5-2.3-2.8 0-4.6 1.4-4.6 3.4 0 4.8 10 2.6 10 7.6 0 2.2-2.1 3.6-5.2 3.6-2.3 0-4.4-.9-5.5-2.6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',
  ff: '<svg viewBox="0 0 24 24"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z" fill="currentColor"/></svg>',
  fff: '<svg viewBox="0 0 24 24"><path d="M1 6l7 6-7 6zM8.5 6l7 6-7 6zM16 6l7 6-7 6z" fill="currentColor"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="currentColor"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4M4.6 4.6l2.8 2.8M16.6 16.6l2.8 2.8M4.6 19.4l2.8-2.8M16.6 7.4l2.8-2.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" fill="currentColor"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 3l8 9h-5v9H9v-9H4z" fill="currentColor"/></svg>',
  skull: '<svg viewBox="0 0 24 24"><path d="M12 2C7 2 3.5 5.6 3.5 10.2c0 2.8 1.3 4.6 3 5.6V19c0 1 .8 1.8 1.8 1.8h7.4c1 0 1.8-.8 1.8-1.8v-3.2c1.7-1 3-2.8 3-5.6C20.5 5.6 17 2 12 2zm-3.5 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill="currentColor"/></svg>',
  air: '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M12 5C6.5 5 2.7 9 1.5 12c1.2 3 5 7 10.5 7s9.3-4 10.5-7C21.3 9 17.5 5 12 5zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg>',
  crystal: '<svg viewBox="0 0 24 24"><path d="M12 1l4 7-4 15-4-15zM5 7l3 3-2 9-3-7zM19 7l2 5-3 7-2-9z" fill="currentColor"/></svg>',
  ammo: '<svg viewBox="0 0 24 24"><path d="M5 9c0-3 1.5-6 2.5-6S10 6 10 9v12H5zM14 9c0-3 1.5-6 2.5-6S19 6 19 9v12h-5z" fill="currentColor"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="M4 9l8-5 8 5v4l-8-5-8 5zM4 16l8-5 8 5v4l-8-5-8 5z" fill="currentColor"/></svg>',
  dart: '<svg viewBox="0 0 24 24"><path d="M3 21l7-2 11-11-5-5L5 14zM14 5l5 5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3 21l3-6 3 3z" fill="currentColor"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M2 12c2.5-5 5-5 7 0s4.5 5 7 0 4.5-5 6-2" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 2v4M12 18v4" stroke="currentColor" stroke-width="2"/></svg>',
  plane: '<svg viewBox="0 0 24 24"><path d="M2 13l20-8-6 16-4-6z" fill="currentColor"/></svg>',
  burst: '<svg viewBox="0 0 24 24"><path d="M12 1l2.2 6.3L20.5 5l-3 6 5.5 2-6 2.4 2.5 6.1-6-3-3.5 5.5-1-6.4L3 18.6l3.4-5.4L1 10l6.4-.9L6 3l5 3.6z" fill="currentColor"/></svg>',
};

const TARGET_MODES = [
  ['first', 'FIRST'],
  ['last', 'LAST'],
  ['strong', 'STRONG'],
  ['close', 'CLOSE'],
];

export class HUD {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
    this.tab = 'defense';
    this.shownCredits = 0;
    this.floats = [];
    this.msgs = [];
  }

  mount(game, cameos) {
    this.game = game;
    this.cameos = cameos;
    this.shownCredits = game.credits;
    // per-level state must not leak from the previous operation: a stale selection threw every
    // frame (freezing the renderer) and a stale radar image showed the last map's terrain
    this.selB = null;
    this.radarBase = null;
    this.floats = [];
    this.msgs = [];
    this.lastWaveIdx = undefined;
    this.lastSpawning = undefined;
    this.cameoEls = [];
    this.techEls = [];
    this.squadEls = [];
    if (game.offense) this.tab = 'assault';
    else if (this.tab === 'assault') this.tab = 'defense';
    clearTimeout(this.tipT);
    const el = document.createElement('div');
    el.id = 'hud';
    el.innerHTML = `
      <canvas class="overlay"></canvas>
      <div class="topbar">
        <div class="panel wavebox">
          <div class="wb-row">
            <div class="wb-title">WAVE <b class="wave-n">0</b><span class="wave-t">/${game.totalWaves}</span></div>
            <div class="wb-timer"><span class="wave-label">FIRST CONTACT</span> <b class="wave-count">--</b></div>
            <button class="btn btn-call" title="Deploy next wave now for bonus credits (Space)">${ICON.play}<span>DEPLOY</span></button>
          </div>
          <div class="wave-preview"></div>
        </div>
        <div class="panel integrity" title="Perimeter integrity — enemies reaching the command center reduce it">
          <div class="int-label">${ICON.shield}<span>PERIMETER</span><b class="int-val"></b></div>
          <div class="int-bar"><div class="int-fill"></div></div>
        </div>
        <div class="panel speed">
          <button class="btn sp" data-s="0" title="Pause (P)">${ICON.pause}</button>
          <button class="btn sp" data-s="1" title="Normal speed">${ICON.play}</button>
          <button class="btn sp" data-s="2" title="Fast (F)">${ICON.ff}</button>
          <button class="btn sp" data-s="3" title="Very fast">${ICON.fff}</button>
        </div>
      </div>
      <div class="sidebar">
        <div class="sb-head">
          <div class="radar"><canvas width="220" height="150"></canvas><div class="radar-static"></div><div class="radar-label">TACTICAL</div></div>
          <div class="credits"><span class="cr-sym">$</span><span class="cr-val">0</span></div>
        </div>
        <div class="sb-main">
          <div class="powerbar" title="Power: supply vs demand">
            <div class="pw-track"><div class="pw-supply"></div><div class="pw-demand"></div></div>
            <div class="pw-icon">${ICON.bolt}</div>
          </div>
          <div class="build">
            <div class="tabs">
              ${game.offense ? '<button class="tab" data-tab="assault">ASSAULT</button>' : ''}
              <button class="tab" data-tab="defense">DEFENCE</button>
              <button class="tab" data-tab="support">SUPPORT</button>
              <button class="tab" data-tab="tech">TECH</button>
            </div>
            <div class="cameos"></div>
            <div class="powers">
              <button class="power-btn" data-p="air" title="Sunfall (Z): the Lumen mirrors burn and stun everything in a circle"><img src="${cameos.air}" alt=""><div class="pw-charge"></div><span class="pl">SUNFALL</span><span class="ps"></span></button>
              <button class="power-btn" data-p="reinf" title="Lantern Drop (V): three Bastion walkers dropped onto a road, fighting their way out"><img src="${cameos.reinf}" alt=""><div class="pw-charge"></div><span class="pl">LANTERN DROP</span><span class="ps"></span></button>
            </div>
          </div>
        </div>
        <div class="tools">
          <button class="btn tool" data-tool="repair" title="Repair mode (R)">${ICON.wrench}</button>
          <button class="btn tool" data-tool="sell" title="Sell mode (X)">${ICON.sell}</button>
          <button class="btn tool" data-tool="menu" title="Menu (Esc)">${ICON.menu}</button>
        </div>
      </div>
      <div class="msglog"></div>
      ${game.hero ? `<div class="heropanel">
        <button class="hp-portrait" title="Select the Warden (H)"><img src="${cameos.hero || ''}" alt=""><span class="hp-lv">1</span><div class="hp-dead"><b>REDEPLOY</b><span class="hp-rt"></span></div></button>
        <div class="hp-body">
          <div class="hp-name"><b>WARDEN</b><span class="hp-state">READY</span></div>
          <div class="hp-bar hp-health"><div class="hp-fill"></div><span class="hp-num"></span></div>
          <div class="hp-bar hp-xp"><div class="hp-fill"></div></div>
          <div class="hp-abil">
            <button class="hab" data-a="flare" title="Flare (G): a burst of light that damages and stuns everything near the Warden">${ICON.sun}<span>FLARE</span><kbd>G</kbd><i class="hab-cd"></i></button>
            <button class="hab" data-a="bulwark" title="Bulwark (B): a shield dome that slows enemies inside it and halves damage to defences under it">${ICON.shield}<span>BULWARK</span><kbd>B</kbd><i class="hab-cd"></i></button>
          </div>
        </div>
      </div>` : ''}
      <div class="selpanel panel hidden"></div>
      <div class="tooltip hidden"></div>
      <div class="pw-low hidden">${ICON.bolt} LOW POWER</div>
      <div class="bossbar hidden"><div class="bb-name"></div><div class="bb-track"><div class="bb-fill"></div></div></div>
      <div class="modehint hidden"><span class="mh-text"></span><button class="btn mh-cancel" aria-label="Cancel">✕</button></div>
    `;
    this.root.appendChild(el);
    this.el = el;
    const $ = (s) => el.querySelector(s);
    this.$ = $;
    this.overlay = $('.overlay');
    this.octx = this.overlay.getContext('2d');
    this.radar = $('.radar canvas');
    this.rctx = this.radar.getContext('2d');
    // build cameos
    this.buildCameos();
    // touch has no right-click or Esc, so the hint bar carries its own cancel button
    $('.mh-cancel').addEventListener('click', () => {
      this.app.audio.play('ui_click');
      this.hideTip();
      game.cancelModes();
    });
    el.querySelectorAll('.tab').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab;
        this.app.audio.play('ui_click');
        this.buildCameos();
      })
    );
    el.querySelectorAll('.sp').forEach((b) =>
      b.addEventListener('click', () => {
        const s = +b.dataset.s;
        this.app.audio.play('ui_click');
        if (s === 0) this.app.togglePause();
        else {
          if (game.paused) this.app.togglePause(false);
          game.setSpeed(s);
        }
      })
    );
    $('.btn-call').addEventListener('click', () => {
      game.callWave();
    });
    el.querySelectorAll('.tool').forEach((b) =>
      b.addEventListener('click', () => {
        const t = b.dataset.tool;
        if (t === 'menu') return this.app.togglePause(true, true);
        game.setMode(t);
      })
    );
    el.querySelectorAll('.power-btn').forEach((b) =>
      b.addEventListener('click', () => {
        const p = b.dataset.p;
        if (game.powerLocked(p)) return game.setMode(p);
        if (p === 'orbital' && !game.powers.hasUplink) {
          game.notify('Build an Orbital Uplink to unlock the Orbital Strike.', 'warn');
          this.app.audio.play('ui_error');
          return;
        }
        game.setMode(p);
      })
    );
    // radar click to move camera
    const radarMove = (e) => {
      const r = this.radar.getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
      const L = game.level, b = L.bounds;
      game.cam.goal.set(b.minX + u * (b.maxX - b.minX), 0, b.minZ + v * (b.maxZ - b.minZ));
    };
    this.radar.addEventListener('pointerdown', (e) => {
      radarMove(e);
      this.radarDrag = true;
    });
    window.addEventListener('pointermove', (e) => this.radarDrag && radarMove(e));
    window.addEventListener('pointerup', () => (this.radarDrag = false));

    game.on('message', (m) => this.message(m));
    game.on('float', (f) => this.floats.push({ ...f, t: 0 }));
    game.on('select', (b) => this.renderSelection(b));
    game.on('choose', (b) => {
      if (this.selB !== b) this.renderSelection(b);
      const c = this.el.querySelector('.sp-choose');
      if (c) {
        c.classList.remove('nudge');
        requestAnimationFrame(() => c.classList.add('nudge'));
      }
      this.app.audio.play('ui_open');
    });
    game.on('mode', () => this.renderMode());
    if (game.hero) {
      el.classList.add('has-hero');
      $('.hp-portrait').addEventListener('click', () => {
        this.app.audio.play('ui_click');
        game.selectHero(!game.heroSelected, true);
      });
      el.querySelectorAll('.hab').forEach((b) =>
        b.addEventListener('click', () => {
          const ok = b.dataset.a === 'flare' ? game.hero.castFlare() : game.hero.castBulwark();
          this.app.audio.play(ok ? 'ui_click' : 'ui_error');
        })
      );
      game.on('hero', () => this.renderHero(true));
    }
    game.on('wave', () => this.renderPreview());
    this.renderPreview();
    this.resize();
    this.radarBoot = 0;
    this.app.audio.play('radar_online', { volume: 0.6 });
  }

  unmount() {
    this.el?.remove();
    this.el = null;
    this.game = null;
    this.selB = null;
    this.radarBase = null;
  }

  resize() {
    if (!this.overlay) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.overlay.width = innerWidth * dpr;
    this.overlay.height = innerHeight * dpr;
    this.overlay.style.width = innerWidth + 'px';
    this.overlay.style.height = innerHeight + 'px';
    this.dpr = dpr;
  }

  get sidebarWidth() {
    const sb = this.el?.querySelector('.sidebar');
    return sb ? sb.getBoundingClientRect().width : 0;
  }

  // ------------------------------------------------------------------ cameos
  buildCameos() {
    const box = this.$('.cameos');
    box.innerHTML = '';
    this.el.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === this.tab));
    box.classList.toggle('tech', this.tab === 'tech');
    if (this.tab === 'tech') return this.buildTech(box);
    this.squadEls = [];
    if (this.tab === 'assault') return this.buildSquads(box);
    const list = this.tab === 'defense' ? this.game.arsenal.defense : this.game.arsenal.support;
    for (const type of list) {
      const def = BUILDINGS[type];
      const b = document.createElement('button');
      b.className = 'cameo';
      b.dataset.type = type;
      b.innerHTML = `<img src="${this.cameos[type]}" alt="" draggable="false"><span class="c-name">${def.short}</span><span class="c-cost">$${def.tiers[0].cost}</span><span class="c-key">${def.hotkey}</span>${this.game.grid ? '' : `<span class="c-pow ${def.power < 0 ? 'gen' : ''}">${ICON.bolt}${Math.abs(def.power)}</span>`}<div class="c-lock"></div>`;
      b.addEventListener('click', () => {
        this.game.startPlacing(type);
        // touch has no hover, so a tap shows the stats card for a few seconds
        if (touchUI() && this.game.placing === type) {
          this.showTip(type, b, true);
          clearTimeout(this.tipT);
          this.tipT = setTimeout(() => this.hideTip(), 4500);
        }
      });
      b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.showTip(type, b));
      b.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.hideTip());
      if (this.game.isLocked(type)) {
        b.classList.add('banned');
        b.dataset.ban = this.game.rules.lock[type].label || 'OFFLINE';
      }
      box.appendChild(b);
    }
    this.cameoEls = [...box.querySelectorAll('.cameo')];
    this.techEls = [];
  }

  /** ASSAULT tab (Countersong): squads to deploy onto a lane inside the power field */
  buildSquads(box) {
    for (const type of SQUAD_LIST) {
      const def = SQUADS[type];
      const b = document.createElement('button');
      b.className = 'cameo';
      b.dataset.squad = type;
      b.title = `${def.name}: ${def.desc}`;
      b.innerHTML = `<img src="${this.cameos['s_' + type] || ''}" alt="" draggable="false"><span class="c-name">${def.short}</span><span class="c-cost">$${def.cost}</span><span class="c-key">${def.hotkey}</span>`;
      b.addEventListener('click', () => this.game.startSquad(type));
      box.appendChild(b);
    }
    this.cameoEls = [];
    this.techEls = [];
    this.squadEls = [...box.querySelectorAll('.cameo')];
  }

  /** TECH tab: one-off research projects. Touch needs a second tap to confirm a purchase. */
  buildTech(box) {
    const g = this.game;
    const list = g.tech.available;
    for (const t of list) {
      const b = document.createElement('button');
      b.className = 'techcard';
      b.dataset.k = t.key;
      b.innerHTML = `<i class="tc-ic">${ICON[t.icon] || ICON.up}</i><span class="tc-n">${t.name}</span><b class="tc-c">$${t.cost}</b>`;
      b.addEventListener('click', () => {
        if (g.tech.has(t.key)) return;
        if (touchUI() && !b.classList.contains('armed')) {
          this.techEls.forEach((x) => x.classList.remove('armed'));
          b.classList.add('armed');
          this.showTechTip(t, b, true);
          clearTimeout(this.tipT);
          this.tipT = setTimeout(() => {
            b.classList.remove('armed');
            this.hideTip();
          }, 4000);
          this.app.audio.play('ui_click');
          return;
        }
        b.classList.remove('armed');
        this.hideTip();
        if (g.tech.buy(t.key)) this.updateTech();
      });
      b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.showTechTip(t, b));
      b.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && this.hideTip());
      box.appendChild(b);
    }
    const more = TECH.filter((t) => t.minOp > (g.def.n || 1)).length;
    if (more) {
      const n = document.createElement('div');
      n.className = 'tech-more';
      n.textContent = `${more} more project${more > 1 ? 's' : ''} unlock in later operations`;
      box.appendChild(n);
    }
    this.cameoEls = [];
    this.techEls = [...box.querySelectorAll('.techcard')];
    this.updateTech();
  }

  updateTech() {
    const g = this.game;
    for (const b of this.techEls || []) {
      const t = TECH.find((x) => x.key === b.dataset.k);
      const own = g.tech.has(t.key);
      b.classList.toggle('owned', own);
      b.classList.toggle('poor', !own && g.credits < t.cost);
      const c = b.querySelector('.tc-c');
      const txt = own ? 'DONE' : b.classList.contains('armed') ? 'BUY?' : `$${t.cost}`;
      if (c.textContent !== txt) c.textContent = txt;
    }
  }

  showTechTip(t, anchor, fromTap = false) {
    if (!fromTap && touchUI()) return;
    const tip = this.$('.tooltip');
    const own = this.game.tech.has(t.key);
    tip.innerHTML = `<div class="tt-head"><b>${t.name}</b><span>${own ? 'RESEARCHED' : '$' + t.cost}</span></div>
      <div class="tt-desc">${t.desc}</div>
      <div class="tt-air">${own ? 'ACTIVE FOR THIS OPERATION' : touchUI() ? 'TAP AGAIN TO RESEARCH' : 'CLICK TO RESEARCH · LASTS THIS OPERATION'}</div>`;
    tip.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, r.left - tr.width - 12) + 'px';
    tip.style.top = clamp(r.top - 10, 8, innerHeight - tr.height - 8) + 'px';
  }

  showTip(type, anchor, fromTap = false) {
    if (!fromTap && touchUI()) return;
    const def = BUILDINGS[type];
    const t0 = def.tiers[0];
    const tip = this.$('.tooltip');
    const rows = [];
    if (t0.slow) rows.push(['Slows', `${Math.round((1 - t0.slow) * 100)}%`], ['Damage taken', `+${Math.round((t0.vuln - 1) * 100)}%`], ['Field', `${t0.range}`]);
    else if (t0.dmg) rows.push(['Damage', `${t0.dmg}${t0.pct ? ` + ${Math.round(t0.pct * 100)}% max` : ''}${def.salvo ? ` ×${t0.salvo}` : ''}`], ['Rate', `${t0.rof}/s`], ['Range', `${t0.range}${def.minRange ? ` (min ${def.minRange})` : ''}`]);
    if (t0.output) rows.push(['Power output', `+${t0.output}`]);
    if (t0.income) rows.push(['Income', `$${t0.income} / ${t0.interval}s`]);
    if (t0.charge) rows.push(['Strike charge', `${t0.charge}s`]);
    rows.push(['Power', def.power < 0 ? `+${-def.power}` : `-${def.power}`], ['Armour', def.hp]);
    tip.innerHTML = `<div class="tt-head"><b>${def.name}</b><span>$${t0.cost}</span></div>
      <div class="tt-desc">${def.desc}</div>
      <div class="tt-stats">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      ${def.strong ? `<div class="tt-sw"><div class="good">▲ ${def.strong}</div><div class="bad">▼ ${def.weak}</div></div>` : ''}
      <div class="tt-air">${def.cat === 'defense' ? (def.air ? (def.ground ? 'TARGETS: GROUND + AIR' : 'TARGETS: AIR') : 'TARGETS: GROUND ONLY') : ''}</div>`;
    tip.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, r.left - tr.width - 12) + 'px';
    tip.style.top = clamp(r.top - 10, 8, innerHeight - tr.height - 8) + 'px';
  }
  hideTip() {
    clearTimeout(this.tipT);
    this.$?.('.tooltip')?.classList.add('hidden');
  }

  // ------------------------------------------------------------------ preview
  renderPreview() {
    const g = this.game;
    const box = this.$('.wave-preview');
    const s = g.nextWaveSummary();
    const w = g.nextWave;
    box.innerHTML = s
      .map(({ type, count }) => {
        const d = ENEMIES[type];
        return `<div class="wp-item ${d.air ? 'air' : ''} ${d.boss ? 'boss' : ''}" title="${d.name} — ${ARMOR_LABEL[d.armor]}${d.cloak ? ' (cloaked)' : ''}"><img src="${this.cameos['e_' + type]}" alt=""><b>${count}</b>${d.air ? `<i>${ICON.air}</i>` : ''}</div>`;
      })
      .join('') + (w && w.tags.includes('boss') ? '<div class="wp-tag boss">BOSS</div>' : '') + (w && w.tags.includes('stealth') ? '<div class="wp-tag">CLOAKED</div>' : '');
  }

  // ------------------------------------------------------------------ selection panel
  renderSelection(b) {
    const p = this.$('.selpanel');
    if (!b) {
      p.classList.add('hidden');
      this.selB = null;
      return;
    }
    this.selB = b;
    const def = b.def;
    const tiers = b.maxTier + 1;
    const next = b.nextUpgrade;
    this.selSig = this.upgradeSig(b);
    const choose = b.choosingSpec;
    const targeting = b.isDefense
      ? `<div class="sp-target"><span>TARGET</span>${TARGET_MODES.map(([k, l]) => `<button class="btn tm ${b.targetMode === k ? 'on' : ''}" data-m="${k}">${l}</button>`).join('')}</div>`
      : '';
    p.innerHTML = `
      <img class="sp-img" src="${this.cameos[b.type]}" alt="">
      <div class="sp-body">
        <div class="sp-head"><b>${def.name}</b>${b.tier >= 2 && def.specs ? `<span class="sp-spec">${b.stats.label.toUpperCase()}</span>` : ''}<span class="sp-tier">${'◆'.repeat(b.tier + 1)}${'◇'.repeat(tiers - b.tier - 1)}</span><span class="sp-rank r${b.rank}">${b.rank ? RANKS[b.rank].name.toUpperCase() : ''}</span></div>
        <div class="sp-hp"><div class="sp-hpfill"></div><span class="sp-hptext"></span></div>
        <div class="sp-stats"></div>
        ${targeting}
        ${choose ? `<div class="sp-choose">${def.specs.map((sp) => `<button class="btn spec" data-k="${sp.key}" title="${sp.blurb}"><span class="sc-l">${sp.label.toUpperCase()}</span><span class="sc-b">${sp.blurb}</span><b>$${sp.cost}</b></button>`).join('')}</div>` : ''}
        <div class="sp-actions">
          ${choose ? '' : `<button class="btn act up" ${next ? '' : 'disabled'}>${ICON.up}<span>${next ? `${next.label || 'UPGRADE'} <b>$${next.cost}</b>` : b.state === 'building' ? 'DEPLOYING…' : b.obsolete ? 'OBSOLETE' : 'MAX LEVEL'}</span></button>`}
          <button class="btn act rep">${ICON.wrench}<span>REPAIR</span></button>
          <button class="btn act sell">${ICON.sell}<span>SELL <b class="sell-v">$${b.sellValue}</b></span></button>
        </div>
      </div>`;
    p.classList.remove('hidden');
    p.querySelector('.up')?.addEventListener('click', () => this.game.upgradeBuilding(b));
    p.querySelectorAll('.spec').forEach((el) => el.addEventListener('click', () => this.game.upgradeBuilding(b, el.dataset.k)));
    p.querySelector('.rep').addEventListener('click', () => this.game.toggleRepair(b));
    p.querySelector('.sell').addEventListener('click', () => this.game.sellBuilding(b));
    p.querySelectorAll('.tm').forEach((t) =>
      t.addEventListener('click', () => {
        b.targetMode = t.dataset.m;
        b.target = null;
        this.app.audio.play('ui_click');
        this.renderSelection(b);
      })
    );
    this.updateSelection(true);
  }

  upgradeSig(b) {
    const n = b.nextUpgrade;
    return `${b.state}|${b.tier}|${b.choosingSpec ? 'c' : ''}|${n ? n.label + n.cost : ''}`;
  }

  updateSelection(force) {
    const b = this.selB;
    if (!b) return;
    if (!b.alive) return this.renderSelection(null);
    const p = this.$('.selpanel');
    const f = b.hp / b.maxHp;
    p.querySelector('.sp-hpfill').style.width = `${f * 100}%`;
    p.querySelector('.sp-hpfill').className = 'sp-hpfill ' + (f > 0.5 ? 'g' : f > 0.25 ? 'y' : 'r');
    p.querySelector('.sp-hptext').textContent = `${Math.ceil(b.hp)} / ${b.maxHp}`;
    const s = b.stats;
    const st = [];
    if (b.state === 'building') st.push(['STATUS', 'DEPLOYING']);
    if (s.slow) st.push(['SLOW', `${Math.round((1 - s.slow) * 100)}%`], ['DMG TAKEN', `+${Math.round((s.vuln - 1) * 100)}%`], ['RANGE', b.range.toFixed(1) + (b.highGround ? ' ▲' : '')]);
    else if (s.dmg) st.push(['DPS', b.dpsLabel], ['RANGE', b.range.toFixed(1) + (b.highGround ? ' ▲' : '')], ['KILLS', b.kills]);
    if (s.output) st.push(['OUTPUT', `+${s.output}`]);
    if (s.income) st.push(['INCOME', `$${s.income}/${s.interval}s`]);
    if (s.charge) st.push(['CHARGE', `${Math.round(this.game.orbitalCharge * 100)}%`]);
    if (this.game.grid ? b.isDefense && !b.powered : b.def.needsPower && this.game.lowPower) st.push(['POWER', 'OFFLINE']);
    if (b.empT > 0) st.push(['EMP', 'OFFLINE']);
    else if (b.jammed) st.push(['SIGNAL', 'JAMMED']);
    const html = st.map(([k, v]) => `<div><span>${k}</span><b class="${v === 'OFFLINE' || v === 'JAMMED' ? 'warn' : ''}">${v}</b></div>`).join('');
    const sEl = p.querySelector('.sp-stats');
    if (sEl.innerHTML !== html) sEl.innerHTML = html;
    const up = p.querySelector('.up');
    if (up) {
      if (b.canUpgrade) up.classList.toggle('poor', this.game.credits < b.upgradeCost);
      up.disabled = !b.canUpgrade;
    }
    // the upgrade button's label depends on build state and tier (DEPLOYING -> next upgrade -> spec
    // choice -> MAX LEVEL); redraw the panel whenever that changes, not only on reselect
    if (this.upgradeSig(b) !== this.selSig) return this.renderSelection(b);
    p.querySelectorAll('.spec').forEach((el) => el.classList.toggle('poor', this.game.credits < b.specCost(el.dataset.k)));
    p.querySelector('.rep').classList.toggle('on', b.repairing);
    p.querySelector('.rep').disabled = b.hp >= b.maxHp && !b.repairing;
    p.querySelector('.sell-v').textContent = `$${b.sellValue}`;
    const rk = p.querySelector('.sp-rank');
    const rt = b.rank ? RANKS[b.rank].name.toUpperCase() : '';
    if (rk.textContent !== rt) {
      rk.textContent = rt;
      rk.className = `sp-rank r${b.rank}`;
    }
  }

  renderMode() {
    const g = this.game;
    this.el.querySelectorAll('.tool').forEach((t) => t.classList.toggle('on', g.mode === t.dataset.tool));
    this.el.querySelectorAll('.power-btn').forEach((t) => t.classList.toggle('on', g.mode === t.dataset.p));
    this.cameoEls?.forEach((c) => c.classList.toggle('on', g.placing === c.dataset.type));
    this.squadEls?.forEach((c) => c.classList.toggle('on', g.mode === 'squad' && g.squadType === c.dataset.squad));
    const hint = this.$('.modehint');
    let txt = '';
    const touch = touchUI();
    const act = touch ? 'tap' : 'click';
    if (g.placing) txt = touch ? `Tap a tile to preview, tap again to deploy ${BUILDINGS[g.placing].name}` : `Deploy ${BUILDINGS[g.placing].name} — Left click to place · Shift to place multiple · Right click to cancel`;
    else if (g.mode === 'sell') txt = `SELL MODE — ${act} a structure to decommission it`;
    else if (g.mode === 'repair') txt = `REPAIR MODE — ${act} a structure to toggle repairs`;
    else if (g.mode === 'air') txt = 'SUNFALL — select target area';
    else if (g.mode === 'orbital') txt = 'ORBITAL STRIKE — select target area';
    else if (g.mode === 'reinf') txt = 'LANTERN DROP — select a drop point on a road';
    else if (g.mode === 'squad') txt = `DEPLOY ${SQUADS[g.squadType].name.toUpperCase()} — ${act} a lane inside your power field · Shift to deploy more`;
    hint.querySelector('.mh-text').textContent = txt;
    hint.classList.toggle('hidden', !txt);
    if (!g.placing && touch) this.hideTip(); // desktop tooltips follow the mouse instead
    document.body.dataset.mode = g.mode || (g.placing ? 'place' : '');
  }

  // ------------------------------------------------------------------ messages
  message(m) {
    const log = this.$('.msglog');
    if (!log) return;
    const d = document.createElement('div');
    d.className = 'msg ' + (m.kind || 'eva');
    d.innerHTML = `<span class="msg-tag">${m.kind === 'warn' ? '!' : m.kind === 'good' ? '+' : '›'}</span><span class="msg-text"></span>`;
    log.appendChild(d);
    // typewriter
    const tEl = d.querySelector('.msg-text');
    const t0 = performance.now();
    const type = () => {
      if (!d.isConnected) return;
      const n = Math.ceil((performance.now() - t0) / 14);
      tEl.textContent = m.text.slice(0, n);
      if (n < m.text.length) setTimeout(type, 16);
    };
    type();
    setTimeout(() => d.classList.add('fade'), 5500);
    setTimeout(() => d.remove(), 6500);
    while (log.children.length > 5) log.firstChild.remove();
  }

  // ------------------------------------------------------------------ per-frame
  /** the Warden's panel: health, experience, level, ability cooldown sweeps, redeploy timer */
  renderHero(force) {
    const h = this.game.hero, $ = this.$, el = $('.heropanel');
    if (!el) return;
    $('.hp-health .hp-fill').style.width = `${(h.hp / h.maxHp) * 100}%`;
    $('.hp-xp .hp-fill').style.width = `${h.xpToNext * 100}%`;
    const hpTxt = h.alive ? `${Math.ceil(h.hp)}` : '';
    if (this.lastHeroHp !== hpTxt) $('.hp-num').textContent = this.lastHeroHp = hpTxt;
    el.classList.toggle('dead', !h.alive);
    el.classList.toggle('sel', this.game.heroSelected);
    el.classList.toggle('hurt', h.alive && h.hp < h.maxHp * 0.35);
    if (!h.alive) $('.hp-rt').textContent = `${Math.ceil(h.respawnT)}s`;
    if (force || this.lastHeroLv !== h.level) {
      $('.hp-lv').textContent = h.level;
      $('.hp-xp').title = h.level >= 5 ? 'Maximum rank' : `Rank ${h.level}: ${Math.round(h.xpToNext * 100)}% to rank ${h.level + 1}`;
      this.lastHeroLv = h.level;
    }
    const state = !h.alive ? 'DOWN' : h.path.length ? 'MOVING' : h.target ? 'ENGAGING' : 'HOLDING';
    if (this.lastHeroState !== state) {
      const s = $('.hp-state');
      s.textContent = this.lastHeroState = state;
      s.dataset.s = state;
    }
    for (const b of el.querySelectorAll('.hab')) {
      const a = b.dataset.a, cd = h.cd[a], max = HERO[a].cd;
      b.style.setProperty('--cd', (cd / max).toFixed(3));
      b.classList.toggle('ready', h.alive && cd <= 0);
      b.disabled = !h.alive;
      b.querySelector('.hab-cd').textContent = cd > 0 ? Math.ceil(cd) : '';
    }
  }

  update(dt) {
    const g = this.game;
    if (!g || !this.el) return;
    const $ = this.$;
    // credits ticker (C&C style counting)
    const diff = g.credits - this.shownCredits;
    if (Math.abs(diff) >= 1) {
      const step = Math.sign(diff) * Math.max(1, Math.min(Math.abs(diff), Math.ceil(Math.abs(diff) * dt * 6), 9999));
      this.shownCredits += step;
      this.tickT = (this.tickT || 0) + dt;
      if (this.tickT > 0.05) {
        this.tickT = 0;
        this.app.audio.play('credits_tick', { volume: 0.25 });
      }
    } else this.shownCredits = g.credits;
    const cv = formatCredits(Math.max(0, this.shownCredits));
    if (this.lastCv !== cv) {
      $('.cr-val').textContent = cv;
      this.lastCv = cv;
    }
    // power bar
    const maxP = Math.max(100, g.supply, g.demand) * 1.15;
    $('.pw-supply').style.height = `${(g.supply / maxP) * 100}%`;
    $('.pw-demand').style.bottom = `${(g.demand / maxP) * 100}%`;
    $('.powerbar').classList.toggle('low', g.lowPower);
    $('.pw-low').classList.toggle('hidden', !g.lowPower);
    $('.powerbar').title = `Power ${g.supply} supply / ${g.demand} demand`;
    // wave
    $('.wave-n').textContent = g.waveIdx;
    const next = g.nextWave;
    const spawning = g.spawnQueue.length > 0;
    let label, val;
    if (!next) {
      label = g.endless ? 'NEXT WAVE' : 'FINAL WAVE';
      val = g.endless ? '--' : `${g.enemies.filter((e) => e.alive).length} LEFT`;
    } else if (spawning) {
      label = 'INCOMING';
      val = '';
    } else {
      label = g.waveIdx === 0 ? 'FIRST CONTACT' : 'NEXT WAVE';
      const c = Math.max(0, Math.ceil(g.countdown));
      val = `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`;
    }
    const cvy = g.convoy;
    if (cvy) label = cvy.moving ? 'CRAWLER MOVING' : cvy.pending ? 'CLEAR THE STOP' : `STOP ${cvy.stop + 1}/${cvy.stopAt.length} · ${label}`;
    $('.wave-label').textContent = label;
    $('.wave-count').textContent = val;
    $('.btn-call').disabled = !next || spawning;
    $('.btn-call').classList.toggle('pulse', !!next && !spawning && g.countdown > 3);
    if (this.lastWaveIdx !== g.waveIdx || this.lastSpawning !== spawning) {
      this.lastWaveIdx = g.waveIdx;
      this.lastSpawning = spawning;
      this.renderPreview();
    }
    // integrity
    const fi = g.integrity / g.maxIntegrity;
    $('.int-fill').style.width = `${fi * 100}%`;
    $('.int-fill').className = 'int-fill ' + (fi > 0.6 ? 'g' : fi > 0.3 ? 'y' : 'r');
    $('.int-val').textContent = `${g.integrity}/${g.maxIntegrity}`;
    if (g.hero) this.renderHero();
    // speed buttons
    this.el.querySelectorAll('.sp').forEach((b) => b.classList.toggle('on', g.paused ? b.dataset.s === '0' : +b.dataset.s === g.speed));
    // cameo affordability
    if (this.techEls?.length) this.updateTech();
    for (const c of this.squadEls || []) c.classList.toggle('poor', g.credits < SQUADS[c.dataset.squad].cost);
    for (const c of this.cameoEls) {
      const def = BUILDINGS[c.dataset.type];
      c.classList.toggle('poor', g.credits < def.tiers[0].cost);
      const locked = !!def.unique && g.buildings.some((b) => b.type === c.dataset.type);
      c.classList.toggle('locked', locked);
    }
    // powers
    const pw = g.powers;
    const setP = (key, st, unlocked) => {
      const btn = this.el.querySelector(`.power-btn[data-p="${key}"]`);
      if (!btn) return;
      if (g.powerLocked(key)) {
        btn.classList.add('locked');
        btn.classList.remove('ready');
        const ps = btn.querySelector('.ps');
        const lbl = g.rules.lockPowers?.[key]?.label || 'OFFLINE';
        if (ps.textContent !== lbl) ps.textContent = lbl;
        btn.querySelector('.pw-charge').style.height = '100%';
        return;
      }
      const f = st.ready ? 1 : st.charge / st.time;
      btn.querySelector('.pw-charge').style.height = `${(1 - f) * 100}%`;
      btn.classList.toggle('ready', st.ready && unlocked);
      btn.classList.toggle('locked', !unlocked);
      const ps = btn.querySelector('.ps');
      const txt = !unlocked ? 'NEEDS UPLINK' : st.ready ? 'READY' : `${Math.ceil(st.time - st.charge)}s`;
      if (ps.textContent !== txt) ps.textContent = txt;
    };
    setP('air', pw.air, true);
    setP('reinf', pw.reinf, true);
    setP('orbital', pw.orbital, pw.hasUplink);
    // boss bar
    // (in Countersong the bar tracks the Synod Core, or the Crown, unless a boss is walking)
    const boss = g.enemies.find((e) => e.boss && e.alive) || (g.offense?.core.alive ? g.offense.core : null);
    const bb = $('.bossbar');
    bb.classList.toggle('hidden', !boss);
    if (boss) {
      const nm = boss.def.name.toUpperCase();
      if (this.lastBossName !== nm) $('.bb-name').textContent = this.lastBossName = nm;
      $('.bb-fill').style.width = `${(boss.hp / boss.maxHp) * 100}%`;
    }
    this.updateSelection();
    this.drawRadar(dt);
    this.drawOverlay(dt);
  }

  // ------------------------------------------------------------------ radar
  drawRadar(dt) {
    const g = this.game, L = g.level, ctx = this.rctx;
    const W = this.radar.width, H = this.radar.height;
    this.radarBoot = Math.min(1, this.radarBoot + dt * 0.8);
    if (!this.radarBase) {
      // static terrain image
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      const tw = W / L.W, th = H / L.H;
      for (let j = 0; j < L.H; j++)
        for (let i = 0; i < L.W; i++) {
          const t = L.type[L.idx(i, j)], e = L.elev[L.idx(i, j)];
          let col = e === 1 ? '#25415c' : '#182c42';
          if (L.theme.snow) col = e === 1 ? '#6f8aa6' : '#56708c';
          else if (L.theme.tree === 'dead') col = e === 1 ? '#3c4458' : '#2d3446';
          if (t === T.ROAD) col = '#5a6c86';
          if (t === T.WATER) col = L.theme.frozen ? '#9fb8c8' : '#0b3858';
          if (t === T.BRIDGE) col = '#71839c';
          if (t === T.CRYSTAL) col = '#e0a83e';
          if (t === T.TREE) col = L.theme.snow ? '#3a5068' : '#0e1c2c';
          if (t === T.MOUNTAIN) col = '#3d4a60';
          if (t === T.HQ) col = '#f1ede4';
          x.fillStyle = col;
          x.fillRect(Math.floor(i * tw), Math.floor(j * th), Math.ceil(tw), Math.ceil(th));
        }
      this.radarBase = c;
      this.radarScale = [tw, th];
    }
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = this.radarBoot;
    ctx.drawImage(this.radarBase, 0, 0);
    const b = L.bounds;
    const toR = (x, z) => [((x - b.minX) / (b.maxX - b.minX)) * W, ((z - b.minZ) / (b.maxZ - b.minZ)) * H];
    for (const bd of g.buildings) {
      const [x, y] = toR(bd.pos.x, bd.pos.z);
      const s = bd.size * this.radarScale[0] * 0.8;
      ctx.fillStyle = bd.hp / bd.maxHp < 0.35 ? '#ffc24a' : '#7ff0ff';
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    for (const f of g.friendlies) {
      if (!f.alive) continue;
      const [x, y] = toR(f.pos.x, f.pos.z);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    const blink = Math.sin(performance.now() / 120) > 0;
    for (const e of g.enemies) {
      if (!e.alive || (e.cloaked && e.revealT <= 0) || e.lit === false) continue;
      const [x, y] = toR(e.pos.x, e.pos.z);
      ctx.fillStyle = e.boss ? (blink ? '#ffd6f6' : '#d85cff') : e.air ? '#ffa8f2' : '#ec5cff';
      const s = e.boss ? 5 : e.infantry ? 2 : 3;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    // camera frustum footprint
    const cam = g.cam.camera;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      const p = g.groundPoint((x * 0.5 + 0.5) * innerWidth, (-y * 0.5 + 0.5) * innerHeight) || new THREE.Vector3(g.cam.target.x, 0, g.cam.target.z);
      return toR(p.x, p.z);
    });
    ctx.strokeStyle = 'rgba(205,246,255,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ overlay
  project(v, out) {
    const p = v.clone().project(this.game.cam.camera);
    out[0] = (p.x * 0.5 + 0.5) * innerWidth;
    out[1] = (-p.y * 0.5 + 0.5) * innerHeight;
    return p.z < 1;
  }

  drawOverlay(dt) {
    const g = this.game, ctx = this.octx, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (this.app.settings.hideOverlay) return;
    const P = [0, 0];
    const tmp = new THREE.Vector3();
    // enemy health pips
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const hovered = g.hover.enemy === e;
      if (e.submerged || (e.hp >= e.maxHp && !hovered && !e.boss)) continue;
      if ((e.cloaked && e.revealT <= 0) || e.lit === false) continue;
      tmp.copy(e.pos).setY(e.pos.y + (e.infantry ? 1.05 : (e.rig?.height || 1) + 0.45));
      if (!this.project(tmp, P)) continue;
      const w = e.boss ? 90 : e.infantry ? 16 : 30;
      this.pips(ctx, P[0] - w / 2, P[1], w, e.boss ? 6 : 4, e.hp / e.maxHp, e.boss ? 24 : e.infantry ? 4 : 8, true);
      if (e.elite) this.chevrons(ctx, P[0] - w / 2 - 7, P[1] + 2, 2);
      if (e.protector && e.protector.shieldUp) {
        ctx.fillStyle = 'rgba(255,120,80,0.9)';
        ctx.fillRect(P[0] - w / 2, P[1] - 3, w * (e.protector.shieldHp / e.protector.shieldMax), 2);
      }
      if (hovered) {
        ctx.font = '600 12px Rajdhani, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(8,4,20,0.72)';
        const label = (e.elite ? 'ELITE ' : '') + e.def.name.toUpperCase();
        const tw = ctx.measureText(label).width + 10;
        ctx.fillRect(P[0] - tw / 2, P[1] - 22, tw, 16);
        ctx.fillStyle = '#f2a8ff';
        ctx.fillText(label, P[0], P[1] - 10);
        ctx.fillStyle = '#bbb';
        ctx.font = '500 11px "Share Tech Mono", monospace';
        ctx.fillText(`${Math.ceil(e.hp)} HP · ${ARMOR_LABEL[e.armor]}`, P[0], P[1] + 16);
      }
    }
    // buildings: hp, chevrons, selection brackets, repair, offline
    const t = performance.now() / 1000;
    for (const b of g.buildings) {
      const sel = g.selected === b, hov = g.hover.building === b;
      tmp.copy(b.pos).setY(b.pos.y + b.topY + 0.25);
      if (!this.project(tmp, P)) continue;
      const damaged = b.hp < b.maxHp;
      const w = 34 * b.size;
      if (sel || hov || damaged) this.pips(ctx, P[0] - w / 2, P[1], w, 4, b.hp / b.maxHp, 6 * b.size);
      if (b.rank > 0) this.chevrons(ctx, P[0] + w / 2 + 6, P[1] + 2, b.rank);
      if (b.repairing && Math.sin(t * 6) > -0.3) this.icon(ctx, P[0], P[1] - 16, 'wrench');
      if ((g.grid ? (b.isDefense || b.def.grid) && b.gridOn === false : b.def.needsPower && g.lowPower) && b.state === 'active' && Math.sin(t * 5) > 0) this.icon(ctx, P[0], P[1] - 16, 'bolt');
      if (sel) this.brackets(ctx, b);
      if (b.state === 'building') {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(P[0] - w / 2, P[1] + 8, w, 3);
        ctx.fillStyle = '#7fe0ff';
        ctx.fillRect(P[0] - w / 2, P[1] + 8, w * clamp(b.buildT, 0, 1), 3);
      }
    }
    // floating texts
    ctx.textAlign = 'center';
    for (let i = 0; i < this.floats.length; i++) {
      const f = this.floats[i];
      f.t += dt;
      if (f.t > 1.4) {
        this.floats.splice(i--, 1);
        continue;
      }
      tmp.copy(f.pos).setY(f.pos.y + f.t * 1.2);
      if (!this.project(tmp, P)) continue;
      const a = f.t < 1 ? 1 : 1 - (f.t - 1) / 0.4;
      ctx.globalAlpha = a;
      ctx.font = f.kind === 'rank' ? '700 14px Rajdhani, sans-serif' : '700 13px "Share Tech Mono", monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(f.text, P[0] + 1, P[1] + 1);
      ctx.fillStyle = f.kind === 'income' ? '#ffe2a0' : f.kind === 'rank' ? '#fff0c4' : '#ffc24a';
      ctx.shadowColor = 'rgba(255,176,40,0.85)';
      ctx.shadowBlur = 8;
      ctx.fillText(f.text, P[0], P[1]);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
    if (this.floats.length > 60) this.floats.splice(0, this.floats.length - 60);
  }

  pips(ctx, x, y, w, h, f, n, enemy = false) {
    // ours in Lantern cyan, theirs in Shard magenta; both turn gold, then threat pink, as they break
    const col = f > 0.5 ? (enemy ? '#e070ff' : '#5fe8ff') : f > 0.25 ? '#ffc24a' : '#ff4f8b';
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    const gap = 1, pw = (w - gap * (n - 1)) / n;
    const lit = Math.ceil(f * n);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < lit ? col : 'rgba(80,80,80,0.6)';
      ctx.fillRect(x + i * (pw + gap), y, pw, h);
    }
  }

  chevrons(ctx, x, y, rank) {
    ctx.strokeStyle = rank === 2 ? '#ffd24a' : '#e8e8e8';
    ctx.lineWidth = 2;
    for (let i = 0; i < rank; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 4, y + i * 4);
      ctx.lineTo(x, y - 3 + i * 4);
      ctx.lineTo(x + 4, y + i * 4);
      ctx.stroke();
    }
  }

  icon(ctx, x, y, kind) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kind === 'bolt' ? '#ff4f8b' : '#7fe8ff';
    ctx.beginPath();
    if (kind === 'bolt') {
      ctx.moveTo(1, -7);
      ctx.lineTo(-4, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-1, 7);
      ctx.lineTo(4, -1);
      ctx.lineTo(0, -1);
    } else {
      ctx.rotate(-0.8);
      ctx.rect(-1.5, -2, 3, 9);
      ctx.arc(0, -4, 3.5, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  brackets(ctx, b) {
    // project footprint box corners → screen bbox
    const s = b.size * TILE * 0.5;
    const pts = [];
    const P = [0, 0];
    const v = new THREE.Vector3();
    for (const y of [0, b.topY]) for (const dx of [-s, s]) for (const dz of [-s, s]) {
      v.set(b.pos.x + dx, b.pos.y + y, b.pos.z + dz);
      this.project(v, P);
      pts.push([P[0], P[1]]);
    }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) + 8, y1 = Math.max(...ys);
    const L = Math.min(14, (x1 - x0) * 0.25);
    ctx.strokeStyle = '#f0f0f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      ctx.moveTo(cx + sx * L, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * L);
    }
    ctx.stroke();
  }
}
