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
      <div class="logo small"><div class="logo-main">IRON PERIMETER</div><div class="logo-sub">AFTERLIGHT</div></div>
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
    const byMode = {
      defense: ['A tower only works inside a powered field. Relay Pylons carry the field outward.', 'Lumen Wells pay a steady income beside a gold Lumen deposit.', 'Flare (G) stuns everything around the Warden. Bulwark (B) shields the towers under it.'],
      convoy: ['Anything you sell while the Ark-Crawler is moving is packed up for a full refund.', 'The Shardborn cross open ground to hunt the Crawler. Build where they will converge.', 'The Crawler\u2019s own turrets fight. Its crew salvage Lumen at every stop.'],
      maze: ['On open ground your buildings are the walls. Make the walk long, and make it pass your guns.', 'You can never seal every way through: the field will not let you.', 'Beacons slow everything in their light. A slow maze is a long maze.'],
      dark: ['In the dark, towers can only target what stands in light.', 'Beacons light a wide circle. Lumen Wells, pylons and every tower lamp light a little.', 'Flare lights up the dark around the Warden for a few seconds. So does Sunfall.'],
      offense: ['Squads deploy only inside your power field. Push Relays up a lane to deploy closer.', 'Breakers out-range every Synod tower. Bastions and Aegis Plates keep the column alive.', 'The Synod regrows broken towers unless your squads hold the ground.'],
    };
    const era = !map ? [] : byMode[map.dark ? 'dark' : map.mode || 'defense'] || byMode.defense;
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
        <div class="logo"><div class="logo-main">IRON<br>PERIMETER</div><div class="logo-sub">AFTERLIGHT</div></div>
        <div class="menu">
          <button class="mbtn primary" data-a="campaign"><span>CAMPAIGN</span><small>Hold the light. Twenty operations</small></button>
          <button class="mbtn" data-a="help"><span>FIELD MANUAL</span><small>How to play</small></button>
          <button class="mbtn" data-a="settings"><span>SETTINGS</span><small>Graphics, audio, controls</small></button>
          ${this.app.installPrompt ? '<button class="mbtn" data-a="install"><span>INSTALL</span><small>Play offline as an app</small></button>' : ''}
        </div>
        <div class="title-foot">LANTERN CORPS · FIELD COMMAND NETWORK · BUILD ${this.app.version}</div>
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
          <div class="mc-info"><div class="mc-op">${m.op}</div><div class="mc-name">${m.name}</div><div class="mc-sub">${THEMES[m.theme].name} · ${m.mode === 'offense' ? 'assault' : m.waves + ' waves'}</div></div>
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
      el.querySelector('.br-meta').innerHTML = `<span>${THEMES[sel.theme].name}</span><span>${sel.mode === 'offense' ? 'UNTIL THE CORE FALLS' : sel.waves + ' WAVES'}</span><span>$${sel.startCredits} START</span><span>THREAT ${'▮'.repeat(threat)}${'▯'.repeat(5 - threat)}</span>`;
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
      : '<kbd>WASD</kbd>/arrows or screen edges: pan · Right/middle-drag: pan · Wheel: zoom · <kbd>Q</kbd>/<kbd>E</kbd>: rotate · <kbd>R</kbd> repair · <kbd>X</kbd> sell · <kbd>U</kbd> upgrade · <kbd>T</kbd> targeting · <kbd>Z</kbd> Sunfall · <kbd>V</kbd> Lantern Drop · <kbd>H</kbd> Warden · <kbd>G</kbd> Flare · <kbd>B</kbd> Bulwark · <kbd>F</kbd> speed · <kbd>P</kbd> pause · <kbd>Esc</kbd> menu. Touch: drag to pan, pinch to zoom/rotate, tap twice to place.';
    const el = h(`<div class="modal"><div class="panel dlg help">
      <div class="dlg-title">FIELD MANUAL</div>
      <div class="help-body">
        <section><h3>OBJECTIVE</h3><p>The Shardborn, pieces of the fallen Afterlight, hunt the Lumen that powers your base. Every one that reaches it costs <b>integrity</b>. Hold every wave, or in Countersong break the enemy's Core.</p></section>
        <section><h3>BUILDING</h3><p>${building}</p></section>
        <section><h3>THE GRID</h3><p>A tower only works inside a <b>powered field</b>: the Lantern's own, a <b>Lumen Reactor</b>'s (build one anywhere), or a <b>Relay Pylon</b>'s. A relay must stand inside a field that is already lit, so relays chain outward. Fields glow on the ground while you build. Lose a relay, or let a Dimmer sit on it, and everything it fed goes dark.</p></section>
        <section><h3>THE WARDEN</h3><p>Your own walker frame. ${touch ? 'Tap it (or its portrait) to select it, then tap the ground to move.' : 'Click it (or press <kbd>H</kbd>) to select it, then click or right-click the ground to move.'} It fights on its own and gains rank from kills. <b>Flare</b> ${touch ? '' : '(<kbd>G</kbd>) '}stuns and burns everything close and lights the dark. <b>Bulwark</b> ${touch ? '' : '(<kbd>B</kbd>) '}raises a dome that slows enemies and halves damage to defences inside it. If the frame falls, it is rebuilt at the Lantern.</p></section>
        <section><h3>ECONOMY</h3><p>Broken Shardborn pay a bounty. <b>Lumen Wells</b> beside gold Lumen deposits pay a steady income. Deploying a wave early ${early} pays a bonus.</p></section>
        <section><h3>TOWERS</h3><div class="help-towers">${['spark', 'lancer', 'halo', 'sunmortar', 'prism', 'sunspear', 'beacon'].map((t) => `<div><img src="${this.app.cameos[t]}"><b>${BUILDINGS[t].name}</b><span>${BUILDINGS[t].strong}</span></div>`).join('')}</div></section>
        <section><h3>MASTERIES</h3><p>Every tower upgrades to Mk II, then at Mk III you <b>choose one of two masteries</b>: Spark → Storm Repeater or <b>Starburst</b>, Lancer → Heavy or <b>Rail Lancer</b>, Halo → Crown or <b>Seraph Swarm</b>, Sun Mortar → Twin Sun or <b>Sunburst</b>, Arc Prism → Storm or <b>Stasis Prism</b>, Sunspear → Twin or <b>Refractor Spear</b>, Beacon → Lighthouse or <b>Flashpoint</b>. Towers earn Veteran and Elite ranks from kills.</p></section>
        <section><h3>KNOW THE SHARDBORN</h3><p><b>Motes</b> come in swarms; <b>Splinters</b> burst into three. <b>Wisps</b> fly. <b>Refractors</b> shield everything near them; <b>Choir Menders</b> heal. <b>Dimmers</b> jam towers and cut power fields. <b>Phasers</b> dive underground. <b>Siege Obelisks</b> stop and bombard from range. The Cantor Synod adds <b>Hymnal</b> carriers and <b>Zealot</b> walkers. A Beacon's light strips their tricks.</p></section>
        <section class="wide"><h3>FIVE WAYS TO FIGHT</h3><p><b>Starfall:</b> roads, towers and the grid. <b>The Long Haul:</b> the Lantern Core rides the Ark-Crawler Lodestar from stop to stop; anything sold while it moves is refunded in full, and the Shardborn cross open ground to hunt it. <b>Open Ground:</b> no roads; your buildings shape the path, but you can never seal it. <b>The Long Night:</b> only what stands in light can be targeted. <b>Countersong:</b> buy squads in the <b>ASSAULT</b> tab and send them up the lanes to break the Synod Core.</p></section>
        <section><h3>RESEARCH</h3><p>The <b>TECH</b> tab sells research for the current operation: Porcelain Glaze, Ground Lenses, Wide Fields, Fast Capacitors, Hot Lumen and Field Engineers. From Act II a mastered tower can take a fourth upgrade, the <b>Mk IV Overdrive</b>.</p></section>
        <section><h3>SUPPORT POWERS</h3><p><b>Sunfall</b> ${touch ? '' : '(<kbd>Z</kbd>) '}focuses the Lumen mirrors into a column of sunlight that burns and stuns everything in a circle. <b>Lantern Drop</b> ${touch ? '' : '(<kbd>V</kbd>) '}delivers three Bastion walkers onto a road to fight their way out.</p></section>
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
        <div><span>WAVES SURVIVED</span><b>${result.win ? game.waveIdx : Math.max(0, game.waveIdx - 1)}${game.offense ? '' : ' / ' + game.totalWaves}</b></div>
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
