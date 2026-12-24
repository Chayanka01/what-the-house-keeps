// UI (ENGINE): HUD, note viewer, cards, subtitles, fades, choice, piano, keypad, crank, ledger, endings,
// settings, toasts, vibration. All narrative text comes from G.story and is filled with G.text().
import { createLobby } from './lobby.js';
import { createControls } from './controls.js';
import { local, sleep, timeScale } from '../core/util.js';

export const PIANO_COLORS = ['#b8432f', '#d0782c', '#d8b23a', '#5f8f3e', '#2f8a83', '#3563a8', '#5b3f93', '#a2436f'];

const ICON_TORCH = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M11 13h10l-2 4v9a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-9z"/><path d="M11 13l-1-3h12l-1 3"/><path d="M16 4v3M9.5 5.5l1.6 2.4M22.5 5.5l-1.6 2.4" stroke-linecap="round"/><circle cx="16" cy="20" r="1.2" fill="currentColor"/></svg>';
const ICON_GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';
const ICON_CRANK = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2"><circle cx="24" cy="24" r="6"/><path d="M24 24 L38 14"/><circle cx="38" cy="14" r="3.5" fill="currentColor"/><circle cx="24" cy="24" r="17" stroke-dasharray="3 5" opacity=".5"/></svg>';

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function createUI(G) {
  const root = document.getElementById('ui') || document.body.appendChild(Object.assign(el('div'), { id: 'ui' }));
  const S = () => G.story || {};
  const tr = (key, fb) => {
    const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), S().ui);
    return G.text(v != null ? v : fb);
  };
  const play = (name, o = {}) => { try { G.audio?.play?.(name, { private: true, ...o }); } catch { } };

  // ---------------------------------------------------------------- settings application
  function applySettings() {
    const s = G.settings;
    G.post.userGamma = Math.pow(2, (0.5 - (s.brightness ?? 0.5)) * 1.1);
    document.documentElement.style.setProperty('--sub-size', { s: '17px', m: '20px', l: '25px' }[s.subtitleSize] || '20px');
    try { G.audio?.setVolumes ? G.audio.setVolumes({ master: s.volume }) : G.audio?.setMaster?.(s.volume); } catch { }
    local.set('wthk.settings', s);
    G.bus.emit('settings:change', s);
  }

  // ---------------------------------------------------------------- HUD
  const hud = el('div', 'hud off');
  const lightBtn = el('button', 'light-btn live');
  lightBtn.innerHTML = ICON_TORCH;
  lightBtn.appendChild(el('span', null, tr('hud.light', 'LIGHT')));
  lightBtn.setAttribute('aria-label', 'Torch');
  lightBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); ui.unlockAudio(); G.flashlight?.toggle(); });
  const gear = el('button', 'gear-btn live');
  gear.innerHTML = ICON_GEAR;
  gear.setAttribute('aria-label', 'Settings');
  gear.addEventListener('click', (e) => { e.stopPropagation(); ui.settings(); });
  const hint = el('div', 'hint');
  const subs = el('div', 'subs');
  const toastEl = el('div', 'toast');
  // the hiding cue (Rintu's count): big, centred, says exactly what to do and how long is left
  const cue = el('div', 'hidecue');
  const cueHead = el('div', 'ch'), cueMsg = el('div', 'cm'), cueDots = el('div', 'cd');
  cue.append(cueHead, cueMsg, cueDots);
  hud.append(subs, hint, cue, lightBtn, gear);
  root.append(hud, toastEl);
  G.bus.on('flash', ({ on }) => lightBtn.classList.toggle('on', !!on));

  let hintText = null, focusText = null, hintTimer = null, cueOn = false;
  function renderHint() {
    // the thing in front of you is named beside the USE button now (src/ui/controls.js), not on the hint line
    const t = hintText;
    hint.classList.remove('focus');
    if (t) { hint.textContent = t; hint.classList.add('show'); } else hint.classList.remove('show');
  }

  // ---------------------------------------------------------------- generic layers
  function layer(cls, live = true) {
    const d = el('div', 'layer ' + cls + (live ? ' live' : ''));
    root.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('show')));
    return d;
  }
  async function closeLayer(d, ms = 600) {
    if (!d || !d.parentNode) return;
    d.classList.remove('show');
    d.style.pointerEvents = 'none';
    await sleep(ms);
    d.remove();
  }

  // fade
  const fadeEl = el('div', 'layer fade');
  root.appendChild(fadeEl);
  let fadeState = false;

  // ---------------------------------------------------------------- subtitles
  function speakerName(who) {
    if (!who) return '';
    const names = S().ui?.speakers || {};
    if (names[who]) return G.text(names[who]);
    if (who === 'heir') return G.names.heir || 'Moyna';
    if (who === 'spouse') return G.names.spouse || '';
    return who.charAt(0).toUpperCase() + who.slice(1);
  }

  const CONTROL_HINTS = ['tut_look', 'tut_walk', 'tut_use', 'tut_light'];
  const isControlHint = (text) => { const h = S().hints || {}; const t = G.text(text); return CONTROL_HINTS.some((k) => h[k] && G.text(h[k]) === t); };

  // ---------------------------------------------------------------- choice state
  let choiceLayer = null;

  const ui = {
    PIANO_COLORS,
    el, tr,
    root,
    unlockAudio() {
      if (ui._unlocked) return;
      ui._unlocked = true;
      try { G.audio?.unlock?.(); } catch (e) { console.warn(e); }
    },
    showHUD(b) { hud.classList.toggle('off', !b); },
    setHint(text, opts = {}) {
      // the controls guide shows the controls itself: GAMEPLAY's timed ch0 control hints would only repeat it
      if (text && ui.controls?.guide && (ui.controls.guide.active || ui.controls.guide.shown || local.get('wthk.guided')) && isControlHint(text)) return;
      hintText = text ? G.text(text) : null;
      clearTimeout(hintTimer);
      if (hintText && opts.ms) hintTimer = setTimeout(() => { hintText = null; renderHint(); }, opts.ms);
      renderHint();
    },
    get hintText() { return hintText; },
    // {head, msg, n, of, mood: 'ok'|'warn'|'', light: true → pulse the torch button} or null to hide
    hideCue(o) {
      if (!o) { cue.classList.remove('show'); lightBtn.classList.remove('nag'); if (cueOn) { cueOn = false; renderHint(); } return; }
      if (!cueOn) { cueOn = true; renderHint(); }
      cueHead.textContent = o.head ? G.text(o.head) : '';
      cueMsg.textContent = o.msg ? G.text(o.msg) : '';
      if (o.of) {
        if (cueDots.childElementCount !== o.of) { cueDots.textContent = ''; for (let i = 0; i < o.of; i++) cueDots.appendChild(el('i')); }
        [...cueDots.children].forEach((d, i) => d.classList.toggle('on', i < (o.n || 0)));
        cueDots.style.display = '';
      } else cueDots.style.display = 'none';
      cue.classList.toggle('ok', o.mood === 'ok');
      cue.classList.toggle('warn', o.mood === 'warn');
      lightBtn.classList.toggle('nag', !!o.light);
      cue.classList.add('show');
    },
    setFocusPrompt(text) { focusText = text || null; renderHint(); },
    toast(text, ms = 2600) {
      toastEl.textContent = G.text(text);
      toastEl.classList.add('show');
      clearTimeout(ui._toastT);
      ui._toastT = setTimeout(() => toastEl.classList.remove('show'), ms);
    },
    vibrate(pattern = 120) {
      if (G.settings.vibrate === false) return;
      try { navigator.vibrate?.(pattern); } catch { }
    },
    fade(toBlack = true, ms = 800) {
      fadeEl.style.transitionDuration = (ms / timeScale()) + 'ms';
      fadeState = !!toBlack;
      fadeEl.classList.toggle('show', fadeState);
      return sleep(ms);
    },
    get faded() { return fadeState; },
    subtitle(text, opts = {}) {
      let who = opts.who, whisper = !!opts.whisper;
      if (text && typeof text === 'object') {
        const line = S().lines?.[text.lineId];
        if (!line) return;
        who = who || line.who; text = line.text; whisper = whisper || !!line.whisper;
      }
      if (!text) return;
      const ms = opts.ms || Math.min(8500, 1800 + String(text).length * 65);
      const name = speakerName(who);
      // the same line again while it is still up (a repeated call in the rain): keep the one, refresh its timer
      const key = name + '|' + G.text(text);
      const same = [...subs.children].find((c) => c._key === key && c.classList.contains('show'));
      if (same) { clearTimeout(same._t); same._t = setTimeout(() => { same.classList.remove('show'); setTimeout(() => same.remove(), 400); }, ms / timeScale()); return; }
      const d = el('div', 'sub' + (whisper ? ' whisper' : ''));
      d._key = key;
      if (name) d.appendChild(el('span', 'who', name));
      d.appendChild(document.createTextNode(G.text(text)));
      subs.appendChild(d);
      while (subs.children.length > 2) subs.firstChild.remove();
      requestAnimationFrame(() => d.classList.add('show'));
      d._t = setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 400); }, ms / timeScale());
    },
    async showCard(title, sub, ms = 4500, opts = {}) {
      if (!opts.keepChoice) ui.closeChoice();
      const d = layer('card' + (opts.cls ? ' ' + opts.cls : ''), false);
      d.appendChild(el('div', 't', G.text(title || '')));
      if (sub) d.appendChild(el('div', 's', G.text(sub)));
      d.appendChild(el('div', 'rule'));
      await sleep(ms);
      await closeLayer(d, 1400);
    },
    showNote(id) {
      const n = S().notes?.[id];
      if (!n) { console.warn('[ui] unknown note', id); return Promise.resolve(); }
      const role = G.local.role;
      const body = (role === 'heir' && n.bodyHeir) || (role === 'spouse' && n.bodySpouse) || n.body || '';
      const style = ['handwriting', 'typed', 'scrawl', 'child'].includes(n.style) ? n.style : 'handwriting';
      const d = layer('note-layer');
      const paper = el('div', 'paper ' + style);
      if (n.title) paper.appendChild(el('div', 'title', G.text(n.title)));
      paper.appendChild(el('div', 'body', G.text(body)));
      d.appendChild(paper);
      const x = el('button', 'note-close', tr('note.close', 'CLOSE'));
      d.appendChild(x);
      d.appendChild(el('div', 'note-tip', tr('note.tip', 'Tap anywhere to put it down')));
      play('paper', { volume: 0.7 });
      const prevLock = G.local.inputLocked;
      G.local.inputLocked = true;
      G.bus.emit('ui:note', { id, open: true });
      return new Promise((res) => {
        let opened = performance.now();
        const close = (e) => {
          if (performance.now() - opened < 350) return;
          if (e && paper.contains(e.target) && paper.scrollHeight > paper.clientHeight + 4 && e.target !== x) return; // let long notes scroll
          d.removeEventListener('click', close);
          G.local.inputLocked = prevLock && G.local.inputLocked;
          if (!prevLock) G.local.inputLocked = false;
          G.bus.emit('ui:note', { id, open: false });
          closeLayer(d, 500).then(res);
        };
        d.addEventListener('click', close);
        x.addEventListener('click', (e) => { opened = 0; close(e); });
      });
    },
    choice({ title, sub, options = [], private: priv = true } = {}) {
      ui.closeChoice();
      const d = layer('panel-layer choice');
      choiceLayer = d;
      const box = el('div');
      box.appendChild(el('h2', null, G.text(title || '')));
      if (sub) box.appendChild(el('div', 'sub2', G.text(sub)));
      const opts = el('div', 'opts');
      box.appendChild(opts);
      d.appendChild(box);
      if (priv) d.appendChild(el('div', 'private', tr('choice.private', 'Only you can see this')));
      G.local.inputLocked = true;
      return new Promise((resolve) => {
        let done = false;
        for (const o of options) {
          const b = el('button', 'opt');
          const fill = el('div', 'fill');
          b.append(fill, el('span', null, G.text(o.label || o.id)), el('div', 'h', tr('choice.hold', 'hold')));
          let t0 = 0, raf = 0;
          const tick = () => {
            const k = Math.min(1, (performance.now() - t0) / 1300);
            fill.style.height = (k * 100) + '%';
            if (k >= 1 && !done) {
              done = true;
              play('sting_choice');
              ui.vibrate(60);
              box.innerHTML = '';
              box.appendChild(el('div', 'locked', tr('choice.locked', 'Your choice is made.')));
              G.bus.emit('choice:made', { id: o.id });
              resolve(o.id);
              setTimeout(() => { if (choiceLayer === d) ui.closeChoice(); }, 90000);
              return;
            }
            if (!done) raf = requestAnimationFrame(tick);
          };
          const down = (e) => { e.preventDefault(); if (done) return; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
          // a held press counts by time, not frames (a busy phone may not paint during the hold)
          const up = () => { cancelAnimationFrame(raf); if (!done && t0 && performance.now() - t0 >= 1300) { tick(); return; } t0 = 0; if (!done) fill.style.height = '0'; };
          b.addEventListener('pointerdown', down);
          b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
          opts.appendChild(b);
        }
      });
    },
    closeChoice() {
      if (!choiceLayer) return;
      const d = choiceLayer; choiceLayer = null;
      G.local.inputLocked = false;
      closeLayer(d, 700);
    },
    piano(open = true) {
      if (!open) { ui._piano?.close(); return null; }
      if (ui._piano) return ui._piano;
      const colors = S().ui?.pianoColors || PIANO_COLORS;
      const d = layer('piano');
      const keys = el('div', 'keys');
      d.appendChild(keys);
      const close = el('button', 'btn close', tr('piano.close', 'Step away'));
      d.appendChild(close);
      G.local.inputLocked = true;
      for (let i = 0; i < 8; i++) {
        const k = el('div', 'key');
        k.style.background = `linear-gradient(180deg, ${colors[i]}, ${colors[i]}cc 70%, #0008)`;
        k.appendChild(el('div', 'dot'));
        k.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation();
          k.classList.add('down'); setTimeout(() => k.classList.remove('down'), 160);
          play('piano_' + (i + 1));
          G.bus.emit('piano:key', { key: i + 1, color: colors[i] });
        });
        keys.appendChild(k);
      }
      const api = {
        close() {
          if (ui._piano !== api) return;
          ui._piano = null; G.local.inputLocked = false;
          G.bus.emit('piano:close', {});
          closeLayer(d, 400);
        },
      };
      close.addEventListener('click', () => api.close());
      ui._piano = api;
      G.bus.emit('piano:open', {});
      return api;
    },
    keypad({ title, digits = 4, help } = {}) {
      const d = layer('panel-layer keypad');
      const box = el('div', 'box');
      const left = el('div');
      left.appendChild(el('div', 'ttl', G.text(title || '')));
      const disp = el('div', 'disp', '·'.repeat(digits));
      left.appendChild(disp);
      if (help) left.appendChild(el('div', 'help', G.text(help)));
      const grid = el('div', 'grid');
      box.append(left, grid);
      d.appendChild(box);
      G.local.inputLocked = true;
      let val = '';
      return new Promise((res) => {
        const finish = (v) => { G.local.inputLocked = false; closeLayer(d, 400); res(v); };
        const render = () => { disp.textContent = (val + '·'.repeat(digits)).slice(0, digits); };
        for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '×', '0', '←']) {
          // the two odd keys say what they do (a beginner reads × and ← as "wrong" and "back")
          const b = k === '×' ? el('button', 'k-x', tr('keypadCancel', 'Step away')) : k === '←' ? el('button', 'k-del', tr('keypadErase', 'Erase')) : el('button', null, k);
          if (k === '×') b.setAttribute('aria-label', 'Leave the keypad');
          if (k === '←') b.setAttribute('aria-label', 'Erase the last number');
          b.addEventListener('click', () => {
            play('safe_click', { volume: 0.6 });
            if (k === '×') return finish(null);
            if (k === '←') { val = val.slice(0, -1); render(); return; }
            if (val.length < digits) { val += k; render(); }
            if (val.length === digits) setTimeout(() => finish(val), 350);
          });
          grid.appendChild(b);
        }
      });
    },
    crankButton(show = true) {
      if (!show) { if (ui._crank) { const c = ui._crank; ui._crank = null; c._el.remove(); if (c.held) { c.held = false; G.bus.emit('crank:hold', { down: false }); c._fns.forEach((f) => f(false)); } } return null; }
      if (ui._crank) return ui._crank;
      const b = el('button', 'crank live');
      b.innerHTML = ICON_CRANK;
      b.appendChild(el('span', null, tr('crank.label', 'HOLD')));
      hud.appendChild(b);
      const api = { held: false, _el: b, _fns: new Set(), onChange(fn) { api._fns.add(fn); return () => api._fns.delete(fn); } };
      const set = (v) => {
        if (api.held === v) return;
        api.held = v; b.classList.toggle('held', v);
        G.bus.emit('crank:hold', { down: v });
        api._fns.forEach((f) => { try { f(v); } catch (e) { console.error(e); } });
      };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { } set(true); });
      b.addEventListener('pointerup', () => set(false));
      b.addEventListener('pointercancel', () => set(false));
      b.addEventListener('lostpointercapture', () => set(false));
      ui._crank = api;
      return api;
    },
    showLedger(entries = []) {
      const d = layer('panel-layer ledger');
      const book = el('div', 'book');
      const head = el('div', 'head');
      head.appendChild(el('h2', null, tr('ledger.title', 'The Ledger')));
      const seenCount = entries.filter((e) => e.seenBy).length;
      head.appendChild(el('div', 'sum', G.text(tr('ledger.summary', '{n} of {total} were seen').replace('{n}', seenCount).replace('{total}', entries.length))));
      const rows = el('div', 'rows');
      entries.forEach((e, i) => {
        const g = S().ghosts?.[e.id] || {};
        const r = el('div', 'row' + (e.seenBy ? '' : ' none'));
        r.appendChild(el('div', 'n', String(i + 1).padStart(2, '0')));
        r.appendChild(el('div', 'nm', G.text(e.name || g.name || '—')));
        r.appendChild(el('div', 'ds', G.text(e.desc || g.desc || '')));
        let sb;
        if (e.seenBy === 'both') sb = tr('ledger.both', 'seen by both of you');
        else if (e.seenBy === 'heir' || e.seenBy === 'spouse') sb = tr('ledger.by', 'seen by {who}').replace('{who}', G.names[e.seenBy] || (e.seenBy === 'heir' ? 'Moyna' : ''));
        else sb = tr('ledger.none', 'seen by no one');
        r.appendChild(el('div', 'sb', G.text(sb)));
        rows.appendChild(r);
      });
      const foot = el('div', 'foot');
      const done = el('button', 'btn', tr('ledger.close', 'Close the ledger'));
      foot.appendChild(done);
      book.append(head, rows, foot);
      d.appendChild(book);
      G.local.inputLocked = true;
      return new Promise((res) => done.addEventListener('click', () => { G.local.inputLocked = false; closeLayer(d, 700).then(res); }));
    },
    async showEnding(id) {
      ui.closeChoice();
      const e = S().endings?.[id];
      if (!e) { console.warn('[ui] unknown ending', id); return; }
      const d = layer('ending');
      G.local.inputLocked = true;
      const skip = el('div', 'skip', tr('ending.tap', 'tap to continue'));
      d.appendChild(skip);
      let advance = null;
      d.addEventListener('click', () => advance && advance());
      const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms / timeScale()); advance = () => { clearTimeout(t); r(); }; });
      const show = async (text, sub, ms, cls = 'ec') => {
        const c = el('div', cls);
        c.appendChild(document.createTextNode(G.text(text)));
        if (sub) c.appendChild(el('div', 'es', G.text(sub)));
        d.insertBefore(c, skip);
        await sleep(60); c.classList.add('show');
        await wait(ms);
        c.classList.remove('show'); await sleep(1400); c.remove();
      };
      let music = null;
      if (e.music) { try { music = G.audio?.loop?.(e.music, { volume: 0.9, fadeMs: 2500 }) || null; } catch { music = null; } }
      ui._endingMusic = music;
      await sleep(1200);
      if (e.title) await show(e.title, e.sub, 4200, 'ec et');
      for (const card of e.cards || []) {
        if (typeof card === 'string') await show(card, null, Math.max(3800, card.length * 70));
        else {
          if (card.voice) { try { G.audio?.say?.(card.voice, {}); } catch { } }
          await show(card.text || '', card.sub, card.ms || Math.max(3800, (card.text || '').length * 70));
        }
      }
      G.local.inputLocked = false;
      // the ending screen stays black (a backdrop for the Ledger); it no longer takes taps
      ui._endingLayer = d;
      d.style.pointerEvents = 'none';
      skip.textContent = '';
      return d;
    },
    // the last screen: The End + Play again (back to the lobby; the finished game is not offered as Continue)
    endScreen() {
      const d = layer('panel-layer endscreen');
      const box = el('div', 'box');
      box.appendChild(el('h2', null, tr('theEnd', 'The End')));
      const again = el('button', 'btn', tr('playAgain', 'Play again'));
      box.appendChild(again);
      d.appendChild(box);
      G.local.inputLocked = true;
      return new Promise((res) => again.addEventListener('click', () => { G.bus.emit('game:again', {}); res('again'); }));
    },
    closeEnding() { if (ui._endingLayer) { closeLayer(ui._endingLayer, 1200); ui._endingLayer = null; } try { ui._endingMusic?.stop?.(4000); } catch { } ui._endingMusic = null; },
    settings() {
      if (ui._settings) return;
      const d = layer('panel-layer settings');
      ui._settings = d;
      const box = el('div', 'box');
      box.appendChild(el('h3', null, tr('settings.title', 'Settings')));
      const row = (label, ctl) => { const r = el('div', 'rowx'); r.append(el('div', null, label), ctl); box.appendChild(r); };
      const slider = (key, min, max, step) => {
        const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = G.settings[key];
        i.addEventListener('input', () => { G.settings[key] = +i.value; applySettings(); });
        return i;
      };
      const seg = (vals, get, set) => {
        const s = el('div', 'seg');
        for (const [v, label] of vals) {
          const b = el('button', get() === v ? 'sel' : '', label);
          b.addEventListener('click', () => { set(v); [...s.children].forEach((c) => c.classList.toggle('sel', c === b)); });
          s.appendChild(b);
        }
        return s;
      };
      row(tr('settings.volume', 'Volume'), slider('volume', 0, 1, 0.01));
      row(tr('settings.brightness', 'Brightness'), slider('brightness', 0, 1, 0.01));
      row(tr('settings.subtitles', 'Subtitles'), seg([['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], () => G.settings.subtitleSize, (v) => { G.settings.subtitleSize = v; applySettings(); }));
      row(tr('settings.vibration', 'Vibration'), seg([[true, 'On'], [false, 'Off']], () => G.settings.vibrate !== false, (v) => { G.settings.vibrate = v; applySettings(); if (v) ui.vibrate(40); }));
      row(tr('settings.quality', 'Picture'), seg([['low', 'Low'], ['med', 'Medium'], ['high', 'High']], () => G.quality.tier, (v) => G.quality.setTier(v)));
      if (G.settings.lookSpeed == null) G.settings.lookSpeed = 1;
      row(tr('settings.lookSpeed', 'Look speed'), slider('lookSpeed', 0.4, 2.2, 0.05));
      row(tr('settings.stick', 'Move stick'), seg([[false, tr('settings.stickLeft', 'Left thumb')], [true, tr('settings.stickRight', 'Right thumb')]], () => !!G.settings.lefty, (v) => { G.settings.lefty = v; applySettings(); }));
      const foot = el('div', 'foot');
      const fs = el('button', 'btn', tr('settings.fullscreen', 'Full screen'));
      fs.addEventListener('click', () => ui.fullscreen());
      const ctl = el('button', 'btn', tr('settings.controls', 'Controls'));
      ctl.addEventListener('click', () => { ui._settings = null; closeLayer(d, 400); if (G.started) setTimeout(() => ui.controls?.guide?.start(), 450); });
      const close = el('button', 'btn primary', tr('settings.close', 'Back'));
      close.addEventListener('click', () => { ui._settings = null; closeLayer(d, 400); });
      foot.append(fs, ctl, close);
      box.appendChild(foot);
      d.appendChild(box);
      d.addEventListener('click', (e) => { if (e.target === d) { ui._settings = null; closeLayer(d, 400); } });
    },
    fullscreen() {
      try {
        const de = document.documentElement;
        const p = de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen?.();
        if (p && p.then) p.then(() => { try { screen.orientation?.lock?.('landscape').catch(() => { }); } catch { } }).catch(() => { });
      } catch { }
    },
  };

  // unlock audio on the first gesture anywhere
  const unlockOnce = () => { ui.unlockAudio(); removeEventListener('pointerdown', unlockOnce, true); removeEventListener('keydown', unlockOnce, true); };
  addEventListener('pointerdown', unlockOnce, true);
  addEventListener('keydown', unlockOnce, true);

  // ---------------------------------------------------------------- built-in fx handlers
  const fx = (name, fn) => { if (!G.fxHandlers[name]) G.fxHandlers[name] = fn; };
  fx('card', (d) => ui.showCard(d.title, d.sub, d.ms));
  fx('subtitle', (d) => ui.subtitle(d.lineId ? { lineId: d.lineId } : d.text, d));
  fx('say', (d) => {
    let dur = 0;
    try { dur = G.audio?.say?.(d.id, { pos: d.pos, private: d.private }) || 0; } catch { }
    const line = S().lines?.[d.id];
    if (line && d.subtitle !== false) ui.subtitle(line.text, { who: line.who, ms: Math.max(2200, dur * 1000 + 700), whisper: d.private });
  });
  fx('note', (d) => ui.showNote(d.id));
  fx('fade', (d) => ui.fade(d.black !== false, d.ms));
  fx('toast', (d) => ui.toast(d.text, d.ms));
  fx('hint', (d) => ui.setHint(d.text, d));
  fx('vibrate', (d) => ui.vibrate(d.pattern ?? 120));
  fx('sound', (d) => { try { G.audio?.play?.(d.name, d); } catch { } });
  fx('stinger', (d) => { try { G.audio?.stinger?.(d.name); } catch { } });
  fx('lightning', (d) => { try { G.world?.lightning?.(d.intensity ?? 1); G.audio?.thunder?.(!!d.near); } catch { } });
  fx('power', (d) => { try { G.world?.setPower?.(!!d.on); G.audio?.setPower?.(!!d.on); } catch { } });
  fx('rain', (d) => { try { G.world?.setRain?.(d.v ?? 1); G.audio?.setWeather?.({ rain: d.v ?? 1 }); } catch { } });
  fx('ending', (d) => ui.showEnding(d.id));
  fx('ledger', (d) => ui.showLedger(d.entries || []));

  // controls HUD: joystick, USE button, crosshair, controls guide (src/ui/controls.js)
  ui.controls = createControls(G, ui, hud, { lightBtn, el, tr });
  ui.setUse = (info) => ui.controls.setUse(info);
  ui.controlsGuide = () => ui.controls.guide.start();
  ui.isControlHint = isControlHint;

  applySettings();
  ui.lobby = createLobby(G, ui);
  return ui;
}
