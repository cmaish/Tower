// Title, mission select/briefing, settings, pause, help and results screens.
import { MAPS, THEMES, ACTS } from '../world/maps.js';
import { DIFFICULTY, BUILDINGS, ENEMIES } from '../game/defs.js';
import { ICON } from './hud.js';
import { touchUI, fullscreenSupported } from '../core/util.js';

const h = (html) => {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstChild;
};

export class Menus {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
  }

  clear() {
    this.root.querySelectorAll('.screen, .modal').forEach((e) => e.remove());
  }

  click() {
    this.app.audio.play('ui_click');
  }

  bindHover(el) {
    el.querySelectorAll('button').forEach((b) => b.addEventListener('pointerenter', () => this.app.audio.play('ui_hover', { volume: 0.4 })));
  }

  // ------------------------------------------------------------------ loading
  /** Loading screen; with a map id its tip matches that operation's arsenal. */
  loading(mapId) {
    const el = h(`<div class="screen loading">
      <div class="logo small"><div class="logo-main">IRON PERIMETER</div><div class="logo-sub">VIRIDIUM FRONT</div></div>
      <div class="load-bar"><div class="load-fill"></div></div>
      <div class="load-text">Initialising</div>
      <div class="load-tip"></div>
    </div>`);
    this.root.appendChild(el);
    const common = [
      'Towers on high ground gain +15% range.',
      'Veteran and Elite towers deal more damage. Elite towers repair themselves.',
      'Deploying a wave early earns bonus credits.',
      touchUI()
        ? 'Pinch to zoom and twist two fingers to rotate the battlefield. Tap ✕ on the hint bar to cancel a placement.'
        : 'Right-click cancels placement. Hold Shift to place several structures.',
    ];
    const map = mapId && MAPS.find((m) => m.id === mapId);
    const naval = [
      'Submarines dive between attacks. Underwater, only Torpedo Batteries can hit them.',
      'Torpedoes run beneath hovercraft. Cover the lanes with Coilguns and Rail Batteries too.',
      'Assault Barges release two hovercraft when they sink.',
      'Storm Pylon lightning chains further across water.',
    ];
    const era = !map ? [] : map.arsenal === 'maritime'
      ? ['Storm Pylons and Pulse Lasers shut down entirely when power is low.', 'Tidal Generators must be built on the shoreline, next to water.', ...naval]
      : map.arsenal === 'vanguard'
      ? [
          'Storm Pylons and Pulse Lasers shut down entirely when power is low.',
          'Obsolete towers cannot be upgraded. Sell them for salvage, or keep them firing.',
          'Damaged towers can be repaired from the selection panel.',
          'Refineries that are already running keep paying for the whole operation. Protect them.',
          ...(map.lanes?.length ? naval : []),
        ]
      : [
          'Arc Coils and Lance Spires shut down entirely when power is low.',
          'Cloaked units are revealed when they move close to your structures.',
          'Inferno Projectors set targets ablaze. Burning damage keeps ticking.',
          'Extractors must be placed next to a Viridium crystal field.',
          'Hauler APCs release infantry when destroyed.',
        ];
    const tips = [...common, ...era, ...era];
    el.querySelector('.load-tip').textContent = 'TIP: ' + tips[Math.floor(Math.random() * tips.length)];
    return {
      set: (p, text) => {
        el.querySelector('.load-fill').style.width = `${Math.round(p * 100)}%`;
        if (text) el.querySelector('.load-text').textContent = text;
      },
      done: () => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 600);
      },
    };
  }

  // ------------------------------------------------------------------ title
  title() {
    this.clear();
    const el = h(`<div class="screen title">
      <div class="title-left">
        <div class="logo"><div class="logo-main">IRON<br>PERIMETER</div><div class="logo-sub">VIRIDIUM FRONT</div></div>
        <div class="menu">
          <button class="mbtn primary" data-a="campaign"><span>CAMPAIGN</span><small>Defend the Viridium front</small></button>
          <button class="mbtn" data-a="help"><span>FIELD MANUAL</span><small>How to play</small></button>
          <button class="mbtn" data-a="settings"><span>SETTINGS</span><small>Graphics, audio, controls</small></button>
          ${this.app.installPrompt ? '<button class="mbtn" data-a="install"><span>INSTALL</span><small>Play offline as an app</small></button>' : ''}
        </div>
        <div class="title-foot">PERIMETER COMMAND · TACTICAL DEFENCE NETWORK · BUILD ${this.app.version}</div>
      </div>
    </div>`);
    this.root.appendChild(el);
    this.bindHover(el);
    el.querySelectorAll('.mbtn').forEach((b) =>
      b.addEventListener('click', () => {
        this.click();
        const a = b.dataset.a;
        if (a === 'campaign') this.missions();
        if (a === 'help') this.help();
        if (a === 'settings') this.settings();
        if (a === 'install') this.app.install();
      })
    );
  }

  // ------------------------------------------------------------------ missions
  missions() {
    this.clear();
    const prog = this.app.progress;
    // operations unlock in order
    const isLocked = (m, i) => i > 0 && !prog[MAPS[i - 1].id]?.won && !this.app.settings.unlockAll;
    let sel = MAPS.find((m, i) => !prog[m.id]?.won && (i === 0 || prog[MAPS[i - 1].id]?.won)) || MAPS[0];
    let diff = this.app.settings.difficulty || 'veteran';
    const el = h(`<div class="screen missions">
      <div class="ms-head"><button class="btn back">‹ BACK</button><div class="ms-title">SELECT OPERATION</div></div>
      <div class="ms-body">
        <div class="ms-list"></div>
        <div class="ms-brief panel">
          <div class="br-op"></div>
          <div class="br-name"></div>
          <div class="br-meta"></div>
          <div class="br-rules"></div>
          <div class="br-from"></div>
          <div class="br-text"></div>
          <div class="br-intel"></div>
          <div class="br-diff"></div>
          <div class="br-actions">
            <label class="chk"><input type="checkbox" class="endless"> ENDLESS MODE</label>
            <button class="mbtn primary go"><span>BEGIN OPERATION</span></button>
          </div>
        </div>
      </div>
    </div>`);
    this.root.appendChild(el);
    const list = el.querySelector('.ms-list');
    const render = () => {
      list.innerHTML = '';
      MAPS.forEach((m, i) => {
        const act = ACTS.find((a) => a.from === i + 1);
        if (act) list.appendChild(h(`<div class="ms-act">${act.title}</div>`));
        const p = prog[m.id];
        const locked = isLocked(m, i);
        const stars = p?.stars || 0;
        const card = h(`<button class="ms-card ${m === sel ? 'on' : ''} ${locked ? 'locked' : ''} th-${m.theme}">
          <div class="mc-num">${String(i + 1).padStart(2, '0')}</div>
          <div class="mc-info"><div class="mc-op">${m.op}</div><div class="mc-name">${m.name}</div><div class="mc-sub">${THEMES[m.theme].name} · ${m.waves} waves</div></div>
          <div class="mc-stars">${[0, 1, 2].map((k) => `<i class="${k < stars ? 'on' : ''}">★</i>`).join('')}</div>
          ${locked ? '<div class="mc-lock">LOCKED</div>' : ''}
        </button>`);
        card.addEventListener('click', () => {
          if (locked) {
            this.app.audio.play('ui_error');
            return;
          }
          this.click();
          sel = m;
          render();
          brief();
        });
        list.appendChild(card);
      });
    };
    const brief = () => {
      el.querySelector('.br-op').textContent = sel.op;
      el.querySelector('.br-name').textContent = sel.name.toUpperCase();
      const threat = Math.max(1, Math.min(5, sel.difficulty));
      el.querySelector('.br-meta').innerHTML = `<span>${THEMES[sel.theme].name}</span><span>${sel.waves} WAVES</span><span>$${sel.startCredits} START</span><span>THREAT ${'▮'.repeat(threat)}${'▯'.repeat(5 - threat)}</span>`;
      const back = sel.revisits && MAPS.find((x) => x.id === sel.revisits);
      const notes = [...(back ? [['info', `Return to ${back.name}`]] : []), ...(sel.rules?.notes || [])];
      const rulesEl = el.querySelector('.br-rules');
      rulesEl.innerHTML = notes.map(([kind, text]) => `<span class="br-rule ${kind}">${kind === 'minus' ? '✕' : kind === 'plus' ? '+' : 'ℹ'} ${text}</span>`).join('');
      rulesEl.style.display = notes.length ? '' : 'none';
      el.querySelector('.br-from').innerHTML = sel.speaker ? `FROM: <b>${sel.speaker}</b>` : '';
      const intel = sel.intel || ['conscript', 'tank', 'behemoth'];
      const fresh = new Set(sel.newUnits || []);
      el.querySelector('.br-intel').innerHTML = `<span>INTEL:</span> ${intel.map((t) => `<img src="${this.app.cameos['e_' + t]}" title="${ENEMIES[t].name}${fresh.has(t) ? ' (new)' : ''}" class="${fresh.has(t) ? 'new' : ''}">`).join('')}${fresh.size ? `<em>NEW: ${[...fresh].map((t) => ENEMIES[t].name).join(', ')}</em>` : ''}${THEMES[sel.theme].storms ? '<em>⚡ ELECTRICAL STORMS</em>' : ''}`;
      const txt = el.querySelector('.br-text');
      clearInterval(this.typeT);
      const full = sel.briefing;
      const t0 = performance.now();
      txt.textContent = '';
      this.typeT = setInterval(() => {
        const i = Math.ceil((performance.now() - t0) / 6);
        txt.textContent = full.slice(0, i);
        if (i >= full.length) clearInterval(this.typeT);
      }, 16);
      el.querySelector('.br-diff').innerHTML = Object.entries(DIFFICULTY)
        .map(([k, d]) => `<button class="btn dbtn ${k === diff ? 'on' : ''}" data-d="${k}">${d.label.toUpperCase()}</button>`)
        .join('');
      el.querySelectorAll('.dbtn').forEach((b) =>
        b.addEventListener('click', () => {
          this.click();
          diff = b.dataset.d;
          this.app.settings.difficulty = diff;
          this.app.saveSettings();
          brief();
        })
      );
      el.querySelector('.endless').checked = false;
      el.querySelector('.endless').parentElement.style.display = prog[sel.id]?.won ? '' : 'none';
    };
    render();
    brief();
    // bring the selected operation into view by scrolling the list only (never the whole screen)
    const on = list.querySelector('.ms-card.on');
    if (on) {
      const lr = list.getBoundingClientRect(), cr = on.getBoundingClientRect();
      if (list.scrollHeight > list.clientHeight) list.scrollTop += cr.top - lr.top - (list.clientHeight - cr.height) / 2;
      if (list.scrollWidth > list.clientWidth) list.scrollLeft += cr.left - lr.left - (list.clientWidth - cr.width) / 2;
    }
    this.bindHover(el);
    el.querySelector('.back').addEventListener('click', () => {
      this.click();
      clearInterval(this.typeT);
      this.title();
    });
    el.querySelector('.go').addEventListener('click', () => {
      this.click();
      clearInterval(this.typeT);
      this.app.startMission(sel.id, diff, el.querySelector('.endless').checked);
    });
  }

  // ------------------------------------------------------------------ in-game briefing
  /** The operation's story as an incoming transmission; the game waits until BEGIN. */
  briefing(def, onBegin) {
    this.root.querySelectorAll('.modal.briefing').forEach((e) => e.remove());
    const back = def.revisits && MAPS.find((x) => x.id === def.revisits);
    const notes = [...(back ? [['info', `Return to ${back.name}`]] : []), ...(def.rules?.notes || [])];
    const el = h(`<div class="modal briefing"><div class="panel dlg brief-dlg">
      <div class="bd-signal"><i></i>INCOMING TRANSMISSION</div>
      <div class="bd-title"><span class="br-op">${def.op}</span><span class="bd-name">${def.name.toUpperCase()}</span></div>
      ${def.speaker ? `<div class="br-from">FROM: <b>${def.speaker}</b></div>` : ''}
      <div class="br-text bd-text" title="Tap to show the whole message"></div>
      ${notes.length ? `<div class="br-rules">${notes.map(([kind, text]) => `<span class="br-rule ${kind}">${kind === 'minus' ? '✕' : kind === 'plus' ? '+' : 'ℹ'} ${text}</span>`).join('')}</div>` : ''}
      <div class="dlg-actions"><button class="mbtn primary bd-begin"><span>BEGIN OPERATION</span></button></div>
    </div></div>`);
    this.root.appendChild(el);
    this.app.audio.play('radar_online', { volume: 0.5 });
    const txt = el.querySelector('.bd-text');
    const full = def.briefing;
    const t0 = performance.now();
    clearInterval(this.briefT);
    this.briefT = setInterval(() => {
      const i = Math.ceil((performance.now() - t0) / 9);
      txt.textContent = full.slice(0, i);
      txt.scrollTop = txt.scrollHeight;
      if (i >= full.length) clearInterval(this.briefT);
    }, 16);
    txt.addEventListener('click', () => {
      clearInterval(this.briefT);
      txt.textContent = full;
    });
    this.briefDone = () => {
      clearInterval(this.briefT);
      el.remove();
      this.briefDone = null;
      onBegin();
    };
    el.querySelector('.bd-begin').addEventListener('click', () => {
      this.click();
      this.closeBriefing();
    });
    return el;
  }

  closeBriefing() {
    this.briefDone?.();
  }

  // ------------------------------------------------------------------ settings
  settings(onClose) {
    const s = this.app.settings;
    const el = h(`<div class="modal"><div class="panel dlg settings">
      <div class="dlg-title">SETTINGS</div>
      <div class="set-grid">
        <div class="set-sec">GRAPHICS</div>
        <label>Quality<select data-k="quality">${['low', 'medium', 'high', 'ultra'].map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q.toUpperCase()}</option>`).join('')}</select></label>
        <label>Screen shake<input type="checkbox" data-k="shake" ${s.shake ? 'checked' : ''}></label>
        <label>Reduced flashes<input type="checkbox" data-k="noflash" ${s.flashes === false ? 'checked' : ''}></label>
        <label>Show FPS<input type="checkbox" data-k="fps" ${s.fps ? 'checked' : ''}></label>
        <div class="set-sec">AUDIO</div>
        ${[['master', 'Master'], ['music', 'Music'], ['sfx', 'Effects'], ['voice', 'Announcer']].map(([k, lbl]) => `<label>${lbl}<input type="range" min="0" max="100" data-k="vol_${k}" value="${Math.round((s.volumes[k] ?? 1) * 100)}"></label>`).join('')}
        <label>Announcer speech<input type="checkbox" data-k="speech" ${s.speech ? 'checked' : ''}></label>
        <div class="set-sec">CONTROLS</div>
        ${fullscreenSupported() ? `<label>Fullscreen on resume<input type="checkbox" data-k="autofs" ${s.autoFullscreen ? 'checked' : ''}></label>` : ''}
        ${touchUI() ? '' : `<label>Edge scrolling<input type="checkbox" data-k="edge" ${s.edgeScroll ? 'checked' : ''}></label>`}
      </div>
      <div class="dlg-actions"><button class="mbtn primary close"><span>DONE</span></button></div>
    </div></div>`);
    this.root.appendChild(el);
    el.querySelectorAll('[data-k]').forEach((inp) =>
      inp.addEventListener('input', () => {
        const k = inp.dataset.k;
        if (k === 'quality') {
          s.quality = inp.value;
          this.app.applyQuality();
        } else if (k.startsWith('vol_')) {
          s.volumes[k.slice(4)] = inp.value / 100;
          this.app.applyAudio();
        } else if (k === 'shake') s.shake = inp.checked ? 1 : 0;
        else if (k === 'noflash') s.flashes = !inp.checked;
        else if (k === 'fps') s.fps = inp.checked;
        else if (k === 'speech') {
          s.speech = inp.checked;
          this.app.applyAudio();
        } else if (k === 'autofs') {
          s.autoFullscreen = inp.checked;
          if (inp.checked) this.app.enterFullscreen();
        } else if (k === 'edge') {
          s.edgeScroll = inp.checked;
          if (this.app.input) this.app.input.edgeScroll = s.edgeScroll;
        }
        this.app.saveSettings();
      })
    );
    el.querySelector('.close').addEventListener('click', () => {
      this.click();
      el.remove();
      onClose && onClose();
    });
  }

  // ------------------------------------------------------------------ help
  help(onClose) {
    const touch = touchUI();
    const building = touch
      ? 'Tap a structure in the sidebar to see its stats, then tap a highlighted tile to preview it and tap the same tile again to deploy. Towers on <b>high ground</b> gain +15% range. Tap <b>✕</b> on the hint bar to cancel.'
      : 'Choose a structure from the sidebar (or press <kbd>1</kbd>–<kbd>0</kbd>) and click a highlighted tile. Towers on <b>high ground</b> gain +15% range. Hold <kbd>Shift</kbd> to place several. <kbd>Right-click</kbd> cancels.';
    const early = touch ? 'with the <b>DEPLOY</b> button' : 'with <kbd>Space</kbd>';
    const controls = touch
      ? 'Drag one finger to pan · pinch to zoom · twist two fingers to rotate · tap a structure for its panel · speed buttons at the top · the ☰ button pauses. With <b>Fullscreen on resume</b> on (Settings), the browser bars are hidden while you play.'
      : '<kbd>WASD</kbd>/arrows or screen edges: pan · Right/middle-drag: pan · Wheel: zoom · <kbd>Q</kbd>/<kbd>E</kbd>: rotate · <kbd>R</kbd> repair · <kbd>X</kbd> sell · <kbd>U</kbd> upgrade · <kbd>T</kbd> targeting · <kbd>Z</kbd> airstrike · <kbd>V</kbd> armour · <kbd>C</kbd> orbital · <kbd>F</kbd> speed · <kbd>P</kbd> pause · <kbd>Esc</kbd> menu. Touch: drag to pan, pinch to zoom/rotate, tap twice to place.';
    const el = h(`<div class="modal"><div class="panel dlg help">
      <div class="dlg-title">FIELD MANUAL</div>
      <div class="help-body">
        <section><h3>OBJECTIVE</h3><p>Crimson Legion forces advance along the roads toward your Command Center. Every unit that reaches it reduces <b>Perimeter Integrity</b>. Survive every assault wave to secure the sector.</p></section>
        <section><h3>BUILDING</h3><p>${building}</p></section>
        <section><h3>POWER</h3><p>Defences draw power. Build <b>Power Plants</b> to keep supply above demand (the vertical bar beside the build menu). When power is low every tower fires at half rate and <b>Arc Coils</b> and <b>Lance Spires</b> go offline.</p></section>
        <section><h3>ECONOMY</h3><p>Destroyed enemies pay a bounty. <b>Viridium Extractors</b> placed next to crystal fields generate steady income. Deploying a wave early ${early} pays a bonus.</p></section>
        <section><h3>TOWERS</h3><div class="help-towers">${['spark', 'lancer', 'halo', 'sunmortar', 'prism', 'sunspear', 'beacon'].map((t) => `<div><img src="${this.app.cameos[t]}"><b>${BUILDINGS[t].name}</b><span>${BUILDINGS[t].strong}</span></div>`).join('')}</div></section>
        <section><h3>SPECIALISATION</h3><p>Every defence upgrades twice. At the final level you <b>choose a specialisation</b>: Vulcan → Quad Mount or <b>Flak Battery</b>, Bulwark → Twin Heavy or <b>Railgun</b>, Hydra → Twin Pods or <b>Swarm Battery</b>, Inferno → Twin Nozzles or <b>Napalm Mortar</b>, Thumper → Twin Battery or <b>Cluster Shells</b>, Arc Coil → Storm Emitter or <b>EMP Coil</b>, Lance → Twin Lens or <b>Prism Splitter</b>.</p></section>
        <section><h3>VETERANCY</h3><p>Towers earn ranks through kills: <b>Veteran</b> (+15% damage) and <b>Elite</b> (+30% damage, self-repair). Set each tower's targeting priority in its panel.</p></section>
        <section><h3>KNOW YOUR ENEMY</h3><p><b>Menders</b> repair nearby units. <b>Aegis projectors</b> shield everything in their bubble until it bursts (fire ignores shields). <b>Mortar crawlers</b> stop to shell your towers from long range. Cloaked tanks appear only near your structures. In Act II: <b>Choir Jammers</b> slow nearby towers, <b>Viper Sappers</b> explode against your defences, <b>Mole Borers</b> tunnel out of reach, <b>Locust Carriers</b> launch drones and <b>Brood Crawlers</b> split into Broodlings.</p></section>
        <section class="wide"><h3>ACTS IV &amp; V</h3><p>Some operations start with structures already standing. Damaged ones can be repaired from the selection panel, and <b>obsolete</b> towers cannot be upgraded: keep them firing, or sell them for salvage and build modern ones. Refineries, drills and turbines that are already running pay for the whole operation, so protect them. In Act V the attacks barely pause between waves.</p><p>Two new towers come from Sato's work on the Choir. The <b>Silencer</b> deals no damage, but every machine in its field moves slower, takes more damage and loses its tricks: shields stop protecting and recharging, repairs and jamming stop, and cloaks fail. The <b>Requiem Cannon</b>, built from a Herald core, fires a slow beam that also strips a share of its target's maximum armour, and it hunts the strongest machine in range.</p></section>
        <section class="wide"><h3>ACT III · TIDEBREAK</h3><p>Twenty years later, at sea. Ships sail the marked sea lanes, hovercraft and Mudcrab walkers come ashore, and <b>submarines dive</b>: underwater they can only be hit by the <b>Torpedo Battery</b>, which you must build on the shoreline. Torpedoes run beneath hovercraft, so cover the lanes with Coilguns and Rail Batteries too. <b>Tidal Generators</b> earn income next to water, <b>Fusion Reactors</b> supply power, and <b>Storm Pylons</b> chain lightning further across water.</p></section>
        <section><h3>RESEARCH &amp; OVERDRIVE</h3><p>The <b>TECH</b> tab sells six research projects that last for the current operation: Armour Plating, Targeting Optics, Rapid Loaders, Improved Munitions, Field Engineers and Veteran Crews. The first operations offer some of them; from Operation 4 onward all six are available. From Operation Static Veil onward, a specialised tower can take a fourth upgrade, the <b>Mk IV Overdrive</b> (+30% damage, +15% fire rate, +10% range).</p></section>
        <section><h3>SUPPORT POWERS</h3><p><b>Airstrike</b> carpet-bombs a line. <b>Armoured Support</b> drops three Guardian tanks onto a road to push back the attack. Build an <b>Orbital Uplink</b> to unlock the <b>Orbital Strike</b>.</p></section>
        <section><h3>CONTROLS</h3><p>${controls}</p></section>
      </div>
      <div class="dlg-actions"><button class="mbtn primary close"><span>UNDERSTOOD</span></button></div>
    </div></div>`);
    this.root.appendChild(el);
    el.querySelector('.close').addEventListener('click', () => {
      this.click();
      el.remove();
      onClose && onClose();
    });
  }

  // ------------------------------------------------------------------ pause
  pause() {
    this.root.querySelectorAll('.modal.pause').forEach((e) => e.remove());
    const el = h(`<div class="modal pause"><div class="panel dlg">
      <div class="dlg-title">OPERATION PAUSED</div>
      <div class="menu">
        <button class="mbtn primary" data-a="resume"><span>RESUME</span></button>
        <button class="mbtn" data-a="settings"><span>SETTINGS</span></button>
        <button class="mbtn" data-a="help"><span>FIELD MANUAL</span></button>
        <button class="mbtn" data-a="restart"><span>RESTART OPERATION</span></button>
        <button class="mbtn danger" data-a="quit"><span>ABORT TO MENU</span></button>
      </div>
    </div></div>`);
    this.root.appendChild(el);
    this.bindHover(el);
    el.querySelectorAll('.mbtn').forEach((b) =>
      b.addEventListener('click', () => {
        this.click();
        const a = b.dataset.a;
        if (a === 'resume') this.app.togglePause(false);
        if (a === 'settings') this.settings();
        if (a === 'help') this.help();
        if (a === 'restart') this.app.restart();
        if (a === 'quit') this.app.quitToTitle();
      })
    );
    return el;
  }

  // ------------------------------------------------------------------ results
  results(game, result) {
    const s = game.stats;
    const mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
    const idx = MAPS.findIndex((m) => m.id === game.def.id);
    const nextMap = MAPS[idx + 1];
    const el = h(`<div class="modal results ${result.win ? 'win' : 'lose'}"><div class="panel dlg">
      <div class="res-banner">${result.win ? (game.def.finale ? game.def.finaleBanner || 'THE FRONT IS QUIET' : 'SECTOR SECURED') : 'PERIMETER FALLEN'}</div>
      <div class="res-sub">${game.def.op} · ${game.def.name} · ${DIFFICULTY[game.diffKey].label.toUpperCase()}</div>
      ${result.win ? `<div class="res-stars">${[0, 1, 2].map((k) => `<i class="${k < result.stars ? 'on' : ''}" style="animation-delay:${0.3 + k * 0.25}s">★</i>`).join('')}</div>` : ''}
      ${result.win && game.def.debrief ? `<div class="res-debrief">${game.def.debrief}</div>` : ''}
      <div class="res-stats">
        <div><span>WAVES SURVIVED</span><b>${result.win ? game.waveIdx : Math.max(0, game.waveIdx - 1)} / ${game.totalWaves}</b></div>
        <div><span>ENEMIES DESTROYED</span><b>${s.kills}</b></div>
        <div><span>STRUCTURES DEPLOYED</span><b>${s.built}</b></div>
        <div><span>STRUCTURES LOST</span><b>${s.lost}</b></div>
        <div><span>CREDITS EARNED</span><b>$${Math.round(s.earned).toLocaleString()}</b></div>
        <div><span>PERIMETER INTEGRITY</span><b>${game.integrity} / ${game.maxIntegrity}</b></div>
        <div><span>OPERATION TIME</span><b>${mins}:${String(secs).padStart(2, '0')}</b></div>
      </div>
      <div class="menu row">
        ${result.win && nextMap ? '<button class="mbtn primary" data-a="next"><span>NEXT OPERATION</span></button>' : ''}
        ${result.win ? '<button class="mbtn" data-a="endless"><span>CONTINUE · ENDLESS</span></button>' : ''}
        <button class="mbtn ${result.win ? '' : 'primary'}" data-a="retry"><span>${result.win ? 'REPLAY' : 'RETRY'}</span></button>
        <button class="mbtn" data-a="menu"><span>MAIN MENU</span></button>
      </div>
    </div></div>`);
    this.root.appendChild(el);
    this.bindHover(el);
    el.querySelectorAll('.mbtn').forEach((b) =>
      b.addEventListener('click', () => {
        this.click();
        const a = b.dataset.a;
        el.remove();
        if (a === 'next') this.app.startMission(nextMap.id, game.diffKey);
        if (a === 'retry') this.app.restart();
        if (a === 'menu') this.app.quitToTitle(true);
        if (a === 'endless') this.app.continueEndless();
      })
    );
  }
}
