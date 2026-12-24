// HOSTING: phone pairing for the standalone site (only when G.net.mode === 'peer').
// Over the lobby until the two phones are linked: "Host a game" → a big 4-letter code (HOUSE-ABCD);
// "Join a game" → a big letter keypad (no system keyboard). A stored pairing reconnects by itself.
// After pairing: a small chip (top left) shows the code and the link; in the game it only appears while
// the other phone is lost. Strings: G.story.ui.pair.* override the English fallbacks.
import { el } from './index.js';
import { CODE_ALPHA, CODE_LEN, CODE_PREFIX } from '../net/peer-room.js';
import { esc } from '../core/util.js';

export function createPairUI(G, ui, { install } = {}) {
  const P = () => G.net?.pairing;
  const tr = (k, fb) => { const v = String(k).split('.').reduce((o, x) => (o == null ? o : o[x]), G.story?.ui?.pair); return G.text ? G.text(v != null ? v : fb) : (v ?? fb); };
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('./hosting.css', import.meta.url).href;
  document.head.appendChild(css);

  let layer = null, view = null, typed = '', dismissed = false, lastKey = '';
  const chip = el('div', 'pair-chip');
  ui.root.appendChild(chip);

  function tap() { try { G.audio?.play?.('ui_tap', { private: true, volume: 0.5 }); } catch { } ui.unlockAudio?.(); }
  function ensureLayer() {
    if (layer) return layer;
    layer = el('div', 'layer pair-layer live');
    ui.root.appendChild(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => layer?.classList.add('show')));
    return layer;
  }
  function closeLayer() {
    if (!layer) return;
    const d = layer; layer = null; view = null; lastKey = '';
    d.classList.remove('show'); d.style.pointerEvents = 'none';
    setTimeout(() => d.remove(), 800);
  }
  const code = (c) => `<span class="pre">${CODE_PREFIX}</span>${esc(c || '')}`;

  // ------------------------------------------------------------------ views
  function render() {
    const s = P()?.state;
    const lobbyUp = !!G.ui?.lobby?.visible && !G.started;
    // the overlay: only in the lobby, until linked (or the player chose to look at the lobby anyway)
    const want = lobbyUp && !G.solo && !dismissed && s && !(s.status === 'paired' || (s.everPaired && s.link));
    if (!want) closeLayer();
    else {
      const v = view === 'keypad' && s.status === 'idle' ? 'keypad' : s.status === 'idle' ? 'choose' : s.role === 'host' ? 'hosting' : 'joining';
      const key = v + '|' + s.code;
      if (key !== lastKey) { lastKey = key; build(v, s); }
      update(v, s);
    }
    renderChip(s, lobbyUp);
  }

  function build(v, s) {
    const d = ensureLayer();
    view = v;
    d.innerHTML = '';
    const w = el('div', 'pw');
    d.appendChild(w);
    const btn = (cls, label, fn) => { const b = el('button', cls, label); b.addEventListener('click', (e) => { e.stopPropagation(); tap(); fn(); }); return b; };
    if (v === 'choose') {
      w.appendChild(el('h2', null, tr('title', 'Two phones, one house')));
      w.appendChild(el('p', 'sub', tr('sub', 'Pair the phones first. Both need the internet for a moment; after that they talk to each other directly.')));
      const ch = el('div', 'choices');
      const host = btn('big', '', () => { P()?.host(); render(); });
      host.innerHTML = `<span class="bt">${esc(tr('host', 'Host a game'))}</span><span class="bd">${esc(tr('hostDesc', 'This phone gets a code to show the other one.'))}</span>`;
      const join = btn('big', '', () => { view = 'keypad'; typed = ''; lastKey = ''; render(); });
      join.innerHTML = `<span class="bt">${esc(tr('join', 'Join a game'))}</span><span class="bd">${esc(tr('joinDesc', 'Type the code the other phone shows.'))}</span>`;
      ch.append(host, join);
      w.appendChild(ch);
      const row = el('div', 'row');
      row.appendChild(btn('btn ghost', tr('solo', 'Try alone'), () => { const sv = G.net?.lobby.view()?.save; G.net?.lobby.startSolo(sv?.exists ? 'continue' : 'new'); }));
      const ib = install?.offerButton?.();
      if (ib) row.appendChild(ib);
      w.appendChild(row);
    } else if (v === 'keypad') {
      w.appendChild(el('h2', null, tr('typeCode', 'Type the code')));
      w.appendChild(el('p', 'sub', tr('typeCodeSub', 'The other phone shows it after tapping Host a game.')));
      const slots = el('div', 'slots');
      slots.appendChild(Object.assign(el('span', 'pre'), { textContent: CODE_PREFIX }));
      for (let i = 0; i < CODE_LEN; i++) slots.appendChild(el('i'));
      w.appendChild(slots);
      const keys = el('div', 'keys');
      const half = CODE_ALPHA.length / 2;
      const press = (ch) => {
        if (ch === 'del') typed = typed.slice(0, -1);
        else if (typed.length < CODE_LEN) typed += ch;
        paintSlots();
        if (typed.length === CODE_LEN) setTimeout(() => { if (typed.length === CODE_LEN && view === 'keypad') { P()?.join(typed); render(); } }, 250);
      };
      [...CODE_ALPHA].forEach((ch, i) => {
        const b = el('button', null, ch);
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tap(); press(ch); });
        keys.appendChild(b);
        if (i === half - 1) { const del = el('button', 'del', tr('del', '⌫ Delete')); del.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tap(); press('del'); }); keys.appendChild(del); }
      });
      w.appendChild(keys);
      const row = el('div', 'row');
      row.appendChild(btn('btn ghost', tr('back', 'Back'), () => { view = null; typed = ''; lastKey = ''; render(); }));
      w.appendChild(row);
      paintSlots();
    } else if (v === 'hosting') {
      w.appendChild(el('p', 'sub', tr('showCode', 'On the other phone, tap Join a game and type:')));
      const c = el('div', 'code'); c.innerHTML = code(s.code);
      w.appendChild(c);
      w.appendChild(el('div', 'msg'));
      const row = el('div', 'row');
      row.appendChild(btn('btn ghost newcode hidden', tr('newCode', 'Use a new code'), () => { P()?.newCode(); lastKey = ''; render(); }));
      row.appendChild(btn('btn ghost', tr('cancel', 'Cancel'), () => { P()?.leave(); view = null; lastKey = ''; render(); }));
      row.appendChild(btn('btn ghost', tr('lookAround', 'Look at the lobby'), () => { dismissed = true; render(); }));
      w.appendChild(row);
    } else {   // joining
      w.appendChild(el('p', 'sub', tr('joiningTo', 'Joining')));
      const c = el('div', 'code'); c.innerHTML = code(s.code);
      w.appendChild(c);
      w.appendChild(el('div', 'msg'));
      const row = el('div', 'row');
      row.appendChild(btn('btn ghost', tr('otherCode', 'Type another code'), () => { P()?.leave(); view = 'keypad'; typed = ''; lastKey = ''; render(); }));
      row.appendChild(btn('btn ghost', tr('back', 'Back'), () => { P()?.leave(); view = null; lastKey = ''; render(); }));
      w.appendChild(row);
    }
  }
  function paintSlots() {
    if (!layer) return;
    [...layer.querySelectorAll('.slots i')].forEach((i, k) => { i.textContent = typed[k] || ''; i.classList.toggle('cur', k === typed.length); });
  }
  function message(s) {
    const age = Date.now() - (s.since || Date.now());
    const C = `<b>${CODE_PREFIX}${esc(s.code || '')}</b>`;
    const t = (k, fb) => esc(tr(k, fb)).replace('{code}', C);
    if (s.error === 'signal' && !s.link) return [t('errSignal', 'Can\u2019t reach the pairing service. Both phones need the internet (Wi-Fi or mobile data) to find each other. Trying again'), true, true];
    if (s.error === 'lib') return [t('errLib', 'The connection part of the game did not load. Check the internet and reload the page.'), true, false];
    if (s.error === 'webrtc') return [t('errWebrtc', 'This browser can\u2019t connect phone to phone. Open the game in Chrome.'), true, false];
    if (s.role === 'host') {
      if (s.error === 'taken') return [t('errTaken', 'Taking the code {code} back (after a restart this can take up to a minute)'), false, true];
      if (s.status === 'starting') return [t('starting', 'Getting a code'), false, true];
      if (s.status === 'reconnecting') return [t('hostReconnecting', 'Reconnecting'), false, true];
      return [t('waiting', 'Waiting for the other phone'), false, true];
    }
    if (s.error === 'nogame') return [t('errNoGame', 'No phone is hosting {code} right now. Check the letters on the other phone. Still looking'), true, true];
    if (s.status === 'reconnecting') return [t('joinReconnecting', 'Reconnecting to the other phone'), false, true];
    if (age > 20000) return [t('slow', 'Still connecting. If one phone is on Wi-Fi and the other on mobile data this can take a little longer'), false, true];
    return [t('connecting', 'Connecting'), false, true];
  }
  function update(v, s) {
    if (!layer || (v !== 'hosting' && v !== 'joining')) return;
    const m = layer.querySelector('.msg');
    if (m) {
      const [html, isErr, dots] = message(s);
      const key = html + isErr + dots;
      if (m.__k !== key) { m.__k = key; m.innerHTML = html; m.classList.toggle('err', isErr); m.classList.toggle('dots', dots); }
    }
    // a host code is only real once the pairing service has it
    layer.querySelector('.code')?.classList.toggle('dim', s.role === 'host' && !s.signal && !s.link);
    const nc = layer.querySelector('.newcode');
    if (nc) nc.classList.toggle('hidden', !(s.error === 'taken' && s.takenFor > 40000));
  }

  // ------------------------------------------------------------------ chip
  let downSince = 0;
  function renderChip(s, lobbyUp) {
    if (!s || !s.role || G.solo) { chip.classList.remove('show', 'live'); return; }
    const linked = s.link;
    if (linked) downSince = 0; else if (!downSince) downSince = Date.now();
    const lost = !linked && s.everPaired && Date.now() - downSince > 2500;
    // lobby: always once the overlay is gone; game: only while the link is lost
    const show = (lobbyUp && !layer) || (G.started && lost);
    chip.classList.toggle('show', show);
    chip.classList.toggle('live', show && lobbyUp);
    chip.classList.toggle('down', !linked);
    chip.classList.toggle('ingame', !lobbyUp);
    const key = [show, linked, s.code, lobbyUp, lost].join();
    if (chip.__k === key) return;
    chip.__k = key;
    const label = linked ? tr('chipLinked', 'Linked') : s.everPaired ? tr('chipLost', 'Other phone lost, reconnecting…') : tr('chipWaiting', 'Waiting for the other phone');
    chip.innerHTML = `<span class="lamp"></span><b>${CODE_PREFIX}${esc(s.code || '')}</b><span>${esc(label)}</span>`;
    if (lobbyUp) {
      const b = el('button', null, linked ? tr('chipLeave', 'unpair') : tr('chipShow', 'show code'));
      b.addEventListener('click', (e) => { e.stopPropagation(); tap(); if (linked) { P()?.leave(); dismissed = false; } else dismissed = false; lastKey = ''; render(); });
      chip.appendChild(b);
    }
  }

  const iv = setInterval(render, 300);
  G.bus.on('net:pairing', () => render());
  G.bus.on('game:start', () => render());
  render();
  return { render, get visible() { return !!layer; }, destroy() { clearInterval(iv); closeLayer(); chip.remove(); } };
}
