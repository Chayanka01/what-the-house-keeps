// HOSTING: standalone-site extras (never used inside the Claude artifact):
//  - adds <link rel="manifest"> so Android Chrome can install the game (full screen, landscape, own icon)
//  - "Add to Home screen" helper card: one-tap Install when Chrome offers it, else 2-step instructions
//  - full screen + landscape lock on the first tap (and the first tap after coming back to the page)
//  - registers sw.js (network-first offline copy) on https origins
import { el } from './index.js';
import { local } from '../core/util.js';

const isInstalled = () => {
  try { return matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; }
};
const isAndroid = () => /Android/i.test(navigator.userAgent || '');
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isTouch = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };

export function createInstall(G, ui) {
  const tr = (k, fb) => { const v = String(k).split('.').reduce((o, x) => (o == null ? o : o[x]), G.story?.ui?.install); return G.text ? G.text(v != null ? v : fb) : (v ?? fb); };
  const iconUrl = new URL('../../icons/icon-192.png', import.meta.url).href;

  // manifest (relative → works from a GitHub Pages subpath)
  if (!document.querySelector('link[rel="manifest"]')) {
    const l = document.createElement('link');
    l.rel = 'manifest'; l.href = new URL('../../manifest.webmanifest', import.meta.url).href;
    document.head.appendChild(l);
  }

  // Chrome's own install prompt, when it offers one
  let deferred = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; G.bus.emit('install:available', {}); });
  addEventListener('appinstalled', () => { deferred = null; local.set('wthk.installed', 1); G.bus.emit('install:done', {}); });

  // full screen + landscape from the first tap (browsers only allow it from a gesture); again after the page
  // comes back from the background (Chrome leaves full screen when the screen sleeps)
  let armed = !isInstalled();
  const goFull = () => {
    if (!armed) return;
    armed = false;
    if (document.fullscreenElement || isInstalled()) { lockLandscape(); return; }
    try {
      const de = document.documentElement;
      const p = de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen?.();
      if (p && p.then) p.then(lockLandscape).catch(() => { });
    } catch { }
  };
  function lockLandscape() { try { const p = screen.orientation?.lock?.('landscape'); if (p && p.catch) p.catch(() => { }); } catch { } }
  addEventListener('pointerup', goFull, true);
  addEventListener('click', goFull, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !document.fullscreenElement) armed = true; });
  if (isInstalled()) lockLandscape();

  // service worker: a network-first offline copy (only https, never inside the artifact; ?sw=0 turns it off,
  // ?sw=1 allows it on http://localhost for tests)
  try {
    const q = new URLSearchParams(location.search);
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const allowed = q.get('sw') !== '0' && 'serviceWorker' in navigator && (isLocal ? q.get('sw') === '1' : location.protocol === 'https:');
    if (allowed) navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url).href, { scope: new URL('../../', import.meta.url).href })
      .then((r) => { G.hostingSW = r; navigator.serviceWorker.ready.then((x) => x.active?.postMessage('precache')).catch(() => { }); }).catch((e) => console.info('[install] no service worker:', e?.message || e));
  } catch { }

  let card = null;
  function closeCard() { if (!card) return; const d = card; card = null; d.classList.remove('show'); d.style.pointerEvents = 'none'; setTimeout(() => d.remove(), 600); }
  const api = {
    get installed() { return isInstalled(); },
    get canPrompt() { return !!deferred; },
    // worth offering? a phone/tablet browser tab (not the installed app)
    shouldOffer() { return !isInstalled() && (isTouch() || !!deferred || isAndroid() || isIOS()); },
    async prompt() {
      if (!deferred) return false;
      const e = deferred; deferred = null;
      try { e.prompt(); const r = await e.userChoice; return r?.outcome === 'accepted'; } catch { return false; }
    },
    // a small button for the pairing screen (null when not worth offering)
    offerButton() {
      if (!api.shouldOffer()) return null;
      const b = el('button', 'btn ghost install-link', tr('offer', 'Play full screen: add it to your Home screen'));
      b.addEventListener('click', (e) => { e.stopPropagation(); api.show(); });
      return b;
    },
    show() {
      if (card) return;
      const d = el('div', 'layer a2hs live');
      card = d;
      const box = el('div', 'box');
      const img = new Image(); img.src = iconUrl; img.alt = '';
      const txt = el('div');
      txt.appendChild(el('h3', null, tr('title', 'Add the house to your Home screen')));
      const ol = el('ol');
      if (isIOS()) {
        ol.appendChild(Object.assign(el('li'), { innerHTML: tr('ios1', 'Tap the <b>Share</b> button (the square with an arrow).') }));
        ol.appendChild(Object.assign(el('li'), { innerHTML: tr('ios2', 'Tap <b>Add to Home Screen</b>, then open the game from its new icon.') }));
      } else {
        ol.appendChild(Object.assign(el('li'), { innerHTML: tr('android1', 'Tap Chrome\u2019s menu <span class="dots3"><i></i><i></i><i></i></span> (top right).') }));
        ol.appendChild(Object.assign(el('li'), { innerHTML: tr('android2', 'Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Install</b>. Open the game from its new icon.') }));
      }
      txt.appendChild(ol);
      txt.appendChild(el('p', 'why', tr('why', 'From the icon it opens full screen and sideways, with no browser bar. Do it on both phones.')));
      const foot = el('div', 'foot');
      if (deferred) {
        const inst = el('button', 'btn primary', tr('installNow', 'Install now'));
        inst.addEventListener('click', async (e) => { e.stopPropagation(); const ok = await api.prompt(); if (ok) closeCard(); });
        foot.appendChild(inst);
      }
      const ok = el('button', 'btn', tr('close', 'Got it'));
      ok.addEventListener('click', (e) => { e.stopPropagation(); closeCard(); });
      foot.appendChild(ok);
      txt.appendChild(foot);
      box.append(img, txt);
      d.appendChild(box);
      d.addEventListener('click', (e) => { if (e.target === d) closeCard(); });
      ui.root.appendChild(d);
      requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('show')));
    },
    close: closeCard,
  };
  return api;
}
