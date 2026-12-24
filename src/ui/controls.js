// Controls HUD (ENGINE): the virtual joystick (drawn here, driven by src/core/input.js), the USE button (+ the
// name of the thing), the desktop crosshair / "click to look" tip, and the first-time controls guide.
// Non-blocking everywhere: nothing here takes a touch except the USE button itself.
import { local } from '../core/util.js';

const SVG = (inner, vb = 32) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICONS = {
  Open: SVG('<path d="M9 27V6.5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1V27"/><path d="M9 27l9-2.5V8L9 5.5"/><circle cx="15.5" cy="16.5" r=".9" fill="currentColor"/><path d="M6 27h20"/>'),
  Read: SVG('<path d="M6 7.5c3.5-1.4 7-1.4 10 1 3-2.4 6.5-2.4 10-1V25c-3.5-1.4-7-1.4-10 1-3-2.4-6.5-2.4-10-1z"/><path d="M16 8.5V26"/><path d="M9 12h4M9 15.5h4M19 12h4M19 15.5h4"/>'),
  Look: SVG('<path d="M3.5 16S8 8.5 16 8.5 28.5 16 28.5 16 24 23.5 16 23.5 3.5 16 3.5 16z"/><circle cx="16" cy="16" r="4.2"/><circle cx="16" cy="16" r="1.2" fill="currentColor"/>'),
  Take: SVG('<path d="M10.5 17V9.5a1.7 1.7 0 0 1 3.4 0V15"/><path d="M13.9 14V7.5a1.7 1.7 0 0 1 3.4 0V15"/><path d="M17.3 14.5V9a1.7 1.7 0 0 1 3.4 0v6.5"/><path d="M20.7 13.5a1.7 1.7 0 0 1 3.4 0V19c0 4.5-3 8-7.5 8h-1c-3 0-4.6-1.3-6.2-3.6L6 18.6a1.8 1.8 0 0 1 2.8-2.2l1.7 1.8"/>'),
  Play: SVG('<path d="M12 23V8l13-3v15"/><circle cx="9" cy="23" r="3"/><circle cx="22" cy="20" r="3"/>'),
  Crank: SVG('<path d="M24.5 11.5A10 10 0 1 0 26 17"/><path d="M26 6.5v5.5h-5.5"/><circle cx="16" cy="16" r="2"/>'),
  Go: SVG('<path d="M6 16h18"/><path d="M18 9.5l6.5 6.5-6.5 6.5"/>'),
  Hide: SVG('<path d="M4 16s4.5-7.5 12-7.5S28 16 28 16s-4.5 7.5-12 7.5S4 16 4 16z"/><path d="M6 26L26 6"/>'),
  Climb: SVG('<path d="M10 4v24M22 4v24M10 9h12M10 15h12M10 21h12"/>'),
  Use: SVG('<path d="M12.5 18V7a2 2 0 0 1 4 0v8.5"/><path d="M16.5 13.5a2 2 0 0 1 4 0v3"/><path d="M20.5 15a2 2 0 0 1 4 0v4.5c0 4.3-3 7.5-7.5 7.5h-1.2c-2.8 0-4.4-1.2-6-3.4l-3.4-5a1.8 1.8 0 0 1 2.9-2.1l2.2 2.4"/>'),
};
const THUMB = '<svg viewBox="0 0 60 60"><defs><radialGradient id="thg" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#fff6e6" stop-opacity=".95"/><stop offset=".55" stop-color="#f2dcb8" stop-opacity=".55"/><stop offset="1" stop-color="#f2dcb8" stop-opacity="0"/></radialGradient></defs><circle cx="30" cy="30" r="27" fill="url(#thg)"/><circle cx="30" cy="30" r="13" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2"/></svg>';
const MOUSE = '<svg viewBox="0 0 48 64" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="6" width="32" height="50" rx="16"/><path d="M24 6v17M8 23h32"/><rect x="21.5" y="12" width="5" height="8" rx="2.5" fill="currentColor" stroke="none" opacity=".8"/></svg>';

// what to write on the USE button: the world's prompt starts with a verb, or the thing's id/name implies one
const VERB_WORDS = { open: 'Open', read: 'Read', look: 'Look', take: 'Take', pick: 'Take', crank: 'Crank', play: 'Play', go: 'Go', hide: 'Hide', climb: 'Climb', use: 'Use', lift: 'Lift', enter: 'Go',
  unlock: 'Unlock', listen: 'Listen', put: 'Put', send: 'Send', place: 'Put' };
export function verbFor(info) {
  if (!info) return 'Use';
  if (info.verb) return info.verb;
  const t = String(info.prompt || '').trim();
  const first = t.split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '');
  if (VERB_WORDS[first]) return VERB_WORDS[first];
  const s = (String(info.id || '') + ' ' + t).toLowerCase();
  if (/hide|wardrobe|under the bed/.test(s)) return 'Hide';
  if (/fuse.?board|generator|telephone|radio|switch/.test(s)) return 'Use';
  if (/ladder|attic_hatch/.test(s)) return 'Climb';
  if (/door|gate|hatch|safe|dumbwaiter|\bbox\b|_box|drawer|\bcar\b|trunk|cupboard|almirah/.test(s)) return 'Open';
  if (/letter|note|ledger|drawing|diary|card|warning|scratch|book|paper|writing|ledger/.test(s)) return 'Read';
  if (/\bkey|fuse|pendulum|\bring\b|ring_|under the water/.test(s)) return 'Take';
  if (/floorboard/.test(s)) return 'Lift';
  if (/piano|music|gramophone/.test(s)) return 'Play';
  return 'Look';
}
const ICON_FOR = { Lift: 'Take', Answer: 'Use', Unlock: 'Open', Listen: 'Play', Put: 'Take', Send: 'Go' };
// GAMEPLAY's prompts are short verb phrases ("Lift", "Unlock", "Put it back"); the world's are names ("Grandfather
// clock"). A short phrase goes on the button itself; anything longer gets a one-word verb + the text beside it.
export function labelFor(info) {
  const verb = verbFor(info);
  const p = String(info?.prompt || '').trim();
  if (p && p.length <= 7 && !/\s\S+\s/.test(p)) return { label: p, icon: verb, tag: '' };
  return { label: verb, icon: verb, tag: p && p.toLowerCase() !== verb.toLowerCase() ? p : '' };
}

export function createControls(G, ui, hud, { lightBtn, el, tr }) {
  const S = () => G.story || {};
  const touchMode = () => (G.input?.device || 'touch') === 'touch';

  // ---------------------------------------------------------------- joystick
  const joy = el('div', 'joy rest');
  const ring = el('div', 'ring'), knob = el('div', 'knob');
  for (let i = 0; i < 4; i++) ring.appendChild(el('i', 'tick t' + i));
  joy.append(ring, knob);
  hud.appendChild(joy);
  let fadeT = null;
  function drawJoy(j) {
    if (!j) return;
    const R = j.R || 56;
    hud.style.setProperty('--R', R + 'px');
    if (j.active) {
      clearTimeout(fadeT); fadeT = null;
      joy.classList.remove('rest', 'fade'); joy.classList.add('on');
      joy.style.left = j.ox + 'px'; joy.style.top = j.oy + 'px'; joy.style.right = ''; joy.style.bottom = '';
      const dx = j.x - j.ox, dy = j.y - j.oy, d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      joy.classList.toggle('run', !!j.run);
      joy.classList.toggle('push', (j.mag || 0) > 0.05);
    } else if (joy.classList.contains('on')) {
      // let go: the stick fades where it was, then settles back faintly at its resting place
      joy.classList.remove('on', 'run', 'push'); joy.classList.add('fade');
      knob.style.transform = '';
      clearTimeout(fadeT);
      fadeT = setTimeout(() => { fadeT = null; joy.classList.remove('fade'); joy.classList.add('rest'); joy.style.left = ''; joy.style.top = ''; }, 260);
    }
  }

  // ---------------------------------------------------------------- USE button (+ the thing's name)
  const use = el('button', 'use-btn live');
  const useIcon = el('div', 'ic'), useVerb = el('span', 'vb');
  const useKey = el('kbd', 'key', 'E');
  use.append(useIcon, useVerb, useKey);
  use.setAttribute('aria-label', 'Use');
  const tag = el('div', 'use-tag');
  hud.append(tag, use);
  let useInfo = null, useShown = false, popT = null;
  use.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); e.preventDefault();
    ui.unlockAudio();
    use.classList.add('press'); setTimeout(() => use.classList.remove('press'), 160);
    G.player?.useFocused?.();
  });
  function verbLabel(v) { return G.text(S().ui?.verbs?.[v] || tr('verbs.' + v, v)); }
  function setUse(info) {
    useInfo = info || null;
    const show = !!useInfo;
    const lb = show ? labelFor(useInfo) : null;
    if (show) {
      useIcon.innerHTML = ICONS[ICON_FOR[lb.icon] || lb.icon] || ICONS.Use;
      useVerb.textContent = lb.label === lb.icon ? verbLabel(lb.label) : lb.label;
      use.setAttribute('aria-label', useVerb.textContent);
      useVerb.classList.toggle('long', useVerb.textContent.length > 5);
      tag.textContent = lb.tag;
      if (!useShown) {
        use.classList.remove('pop'); void use.offsetWidth; use.classList.add('pop');
        clearTimeout(popT); popT = setTimeout(() => use.classList.remove('pop'), 1900);
      }
    }
    useShown = show;
    use.classList.toggle('show', show);
    tag.classList.toggle('show', show && !!lb?.tag);
    G.bus.emit('ui:use', { id: useInfo?.id || null, verb: show ? verbFor(useInfo) : null });
    guide.onUse?.();
  }

  // ---------------------------------------------------------------- desktop: crosshair + "click to look"
  const xhair = el('div', 'xhair');
  const mtip = el('div', 'mouse-tip');
  hud.append(xhair, mtip);
  function deviceUI() {
    const touch = touchMode();
    hud.classList.toggle('touch', touch);
    hud.classList.toggle('desk', !touch);
    hud.classList.toggle('lefty', !!G.settings.lefty);
    const locked = !!G.input?.locked;
    xhair.classList.toggle('show', !touch && locked);
    const showTip = !touch && G.started && !locked && !G.local.inputLocked;
    mtip.textContent = G.input?.lockRefused ? tr('controls.dragTip', 'Drag with the mouse to look around') : tr('controls.clickTip', 'Click to look around · Esc frees the mouse');
    mtip.classList.toggle('show', showTip);
  }
  G.bus.on('input:device', () => { deviceUI(); guide.render?.(); });
  G.bus.on('input:lock', () => { deviceUI(); guide.render?.(); });
  G.bus.on('settings:change', deviceUI);
  G.bus.on('game:start', () => setTimeout(deviceUI, 50));
  let tipT = 0;
  G.onUpdate?.((dt) => { tipT -= dt; if (tipT <= 0) { tipT = 0.5; deviceUI(); } guide.tick?.(dt); });

  // ---------------------------------------------------------------- the first-time controls guide
  const guide = createGuide(G, ui, hud, { el, tr, lightBtn, use, joy, touchMode, getUse: () => useInfo });

  deviceUI();
  return { joy: drawJoy, setUse, get use() { return useInfo; }, guide, verbFor, refresh: deviceUI };
}

// A coach-mark tour that never blocks: each step shows a small animated diagram where your thumb (or hand)
// goes and finishes when you have DONE it. Move (2 m) → Look (≈60°) → Torch → Use (waits until something usable
// is in front of you). Runs once in chapter 0 (remembered in localStorage), and from Settings → Controls.
function createGuide(G, ui, hud, { el, tr, lightBtn, use, joy, touchMode, getUse }) {
  const box = el('div', 'guide');
  const coach = el('div', 'coach');
  const art = el('div', 'art');
  const cap = el('div', 'cap');
  const capT = el('div', 'gt'), capS = el('div', 'gs'), dots = el('div', 'gd');
  cap.append(capT, capS, dots);
  coach.append(art, cap);
  box.appendChild(coach);
  hud.appendChild(box);

  const STEPS = ['move', 'look', 'light', 'use'];
  let active = false, step = -1, base = null, doneAnim = 0, shownT = 0, waitUseT = 0, shown = false, finishing = false;
  let usedAny = false, flashed = false;
  G.bus.on('interact', (e) => { if (e?.local) usedAny = true; });
  G.bus.on('flash', () => { flashed = true; });

  const thumbSide = (which) => {
    const lefty = !!G.settings.lefty;
    if (which === 'move') return lefty ? 'right' : 'left';
    return lefty ? 'left' : 'right';
  };
  function texts(k) {
    const T = touchMode();
    const u = getUse();
    const verb = u ? String(ui.controls?.verbFor?.(u) || 'use').toLowerCase() : 'use';
    const L = (key, fb) => tr('guide.' + key, fb);
    switch (k) {
      case 'move': return T ? [L('moveT', 'Move'), L('move', `Put your ${thumbSide('move')} thumb down here and slide it`)]
        : [L('moveT', 'Move'), L('moveKeys', 'W A S D, or the arrow keys')];
      case 'look': return T ? [L('lookT', 'Look around'), L('look', `Drag your ${thumbSide('look')} thumb across the screen`)]
        : [L('lookT', 'Look around'), G.input?.locked ? L('lookMouse', 'Move the mouse. Esc frees it.') : G.input?.lockRefused ? L('lookDrag', 'Hold the mouse button and drag') : L('lookClick', 'Click the picture, then move the mouse')];
      case 'light': return T ? [L('lightT', 'Your torch'), L('light', 'Tap LIGHT to switch it on and off')] : [L('lightT', 'Your torch'), L('lightKey', 'Press F to switch it on and off')];
      case 'use': return u ? (T ? [L('useT', 'Use things'), L('use', 'Tap USE to {verb}').replace('{verb}', verb)] : [L('useT', 'Use things'), L('useKey', 'Press E to {verb} (or click it)').replace('{verb}', verb)])
        : [L('useT', 'Use things'), L('useWait', 'Things you can use sparkle softly. Walk up to one.')];
      case 'done': return [L('doneT', 'You\'re ready'), L('done', 'Settings → Controls shows this again.')];
    }
    return ['', ''];
  }
  function artFor(k) {
    const T = touchMode();
    if (k === 'move') return T ? `<div class="g-joy"><div class="g-ring"></div><div class="g-thumb move">${THUMB}</div></div>`
      : '<div class="g-keys"><kbd class="k-w">W</kbd><kbd class="k-a">A</kbd><kbd class="k-s">S</kbd><kbd class="k-d">D</kbd></div>';
    if (k === 'look') return T ? `<div class="g-look"><i class="ch l"></i><div class="g-trail"></div><div class="g-thumb look">${THUMB}</div><i class="ch r"></i></div>`
      : `<div class="g-mouse"><i class="ch l"></i><div class="m">${MOUSE}</div><i class="ch r"></i></div>`;
    if (k === 'light') return T ? '' : '<div class="g-keys one"><kbd>F</kbd></div>';
    if (k === 'use') return T ? '' : '<div class="g-keys one"><kbd>E</kbd></div>';
    if (k === 'done') return '<div class="g-check"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16.5l5.5 5.5L24 10.5"/></svg></div>';
    return '';
  }
  function render() {
    if (!active) return;
    const k = finishing ? 'done' : STEPS[step];
    const [t, s] = texts(k);
    capT.textContent = t; capS.textContent = s;
    dots.innerHTML = STEPS.map((_, i) => `<i class="${i < step || finishing ? 'ok' : i === step ? 'cur' : ''}"></i>`).join('');
    const T = touchMode();
    const key = k + (T ? ':t' : ':d') + (G.settings.lefty ? ':l' : '');
    if (art.dataset.key !== key) { art.dataset.key = key; art.innerHTML = artFor(k); }
    coach.className = 'coach at-' + k + (T ? ' touch' : ' desk') + (G.settings.lefty ? ' lefty' : '') + (k === 'use' && !getUse() ? ' wait' : '');
    for (const c of [...hud.classList]) if (c.startsWith('gstep-')) hud.classList.remove(c);
    hud.classList.add('gstep-' + k);
    lightBtn.classList.toggle('coach-ring', k === 'light');
    use.classList.toggle('coach-ring', k === 'use');
    joy.classList.toggle('coach-ring', k === 'move' && T);
  }
  function metrics() {
    return { walked: G.player?.walked || 0, looked: G.input?.stats?.looked || 0 };
  }
  function isDone(k) {
    const m = metrics();
    if (k === 'move') return m.walked - base.walked >= 2;
    if (k === 'look') return m.looked - base.looked >= 1.0;
    if (k === 'light') return flashed;
    if (k === 'use') return usedAny;
    return false;
  }
  function start(opts = {}) {
    if (active && !opts.restart) return;
    active = true; finishing = false; step = 0; base = metrics(); shownT = 0; waitUseT = 0;
    usedAny = false; flashed = false; shown = true;
    if (ui.hintText && ui.isControlHint?.(ui.hintText)) ui.setHint(null);
    box.classList.add('show');
    coach.classList.remove('done');
    render();
    G.bus.emit('ui:guide', { open: true });
  }
  function stop(remember = true) {
    if (!active) return;
    active = false;
    box.classList.remove('show');
    lightBtn.classList.remove('coach-ring'); use.classList.remove('coach-ring'); joy.classList.remove('coach-ring');
    for (const c of [...hud.classList]) if (c.startsWith('gstep-')) hud.classList.remove(c);
    if (remember) local.set('wthk.guided', 1);
    G.bus.emit('ui:guide', { open: false });
  }
  function advance() {
    coach.classList.add('done');
    doneAnim = 0.75;
  }
  function tick(dt) {
    if (!active) return;
    shownT += dt;
    if (doneAnim > 0) {
      doneAnim -= dt;
      if (doneAnim <= 0) {
        coach.classList.remove('done');
        if (finishing) { stop(true); return; }
        step++;
        while (step < STEPS.length && isDone(STEPS[step])) step++;   // already done it on the way (looked while walking)
        if (step >= STEPS.length) { finishing = true; doneAnim = 2.6; coach.classList.add('final'); render(); setTimeout(() => coach.classList.remove('final'), 2600); return; }
        render();
      }
      return;
    }
    // hide while a panel/note/cutscene is up; come back after
    const busy = G.local.inputLocked || G.cam.override || G.local.state === 'cutscene' || G.ui?.faded;
    box.classList.toggle('show', !busy);
    if (busy) return;
    const k = STEPS[step];
    if (isDone(k)) { advance(); return; }
    if (k === 'use' && !getUse()) {
      // nothing to use nearby yet: the step waits quietly; after 75 s without anything it bows out
      waitUseT += dt;
      if (waitUseT > 75) stop(true);
    }
  }
  function onUse() { if (active && STEPS[step] === 'use' && doneAnim <= 0) render(); }

  // chapter 0, a fresh game: GAMEPLAY's 'tutorial' fx (sent as the picture fades in). Fallback: 6 s after start.
  let armed = false;
  const want = () => !local.get('wthk.guided') && (G.state?.get?.('chapter') ?? 0) === 0;
  let pending = false;
  G.bus.on('fx:tutorial', () => {
    if (!want() || active) return;
    pending = true;   // GAMEPLAY's own control hints are held back from now on (ui.setHint)
    if (ui.hintText && ui.isControlHint?.(ui.hintText)) ui.setHint(null);
    setTimeout(() => { pending = false; if (want() && !active) start(); }, 3200);   // after the 3 s fade-in
  });
  G.bus.on('game:start', (e) => {
    if (armed || e?.mode === 'rejoin') return;
    armed = true;
    setTimeout(() => { if (want() && !active && G.started && !shown) start(); }, 9000);
  });
  G.bus.on('game:again', () => stop(false));

  return {
    start: () => start({ restart: true }), stop, tick, render, onUse,
    get active() { return active; }, get shown() { return shown || pending; }, get step() { return active ? (finishing ? 'done' : STEPS[step]) : null; },
  };
}
