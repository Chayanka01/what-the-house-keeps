// Small shared helpers (ENGINE).
export const params = new URLSearchParams(location.search);
export const flag = (k) => params.has(k) && params.get(k) !== '0' && params.get(k) !== 'false';

function store(kind) {
  let s = null;
  try { s = window[kind]; s.setItem('__t', '1'); s.removeItem('__t'); } catch { s = null; }
  const mem = new Map();
  return {
    get(k, def = null) {
      try { const v = s ? s.getItem(k) : mem.get(k); return v == null ? def : JSON.parse(v); } catch { return def; }
    },
    set(k, v) {
      try { const j = JSON.stringify(v); s ? s.setItem(k, j) : mem.set(k, j); } catch { /* full or blocked */ }
    },
    del(k) { try { s ? s.removeItem(k) : mem.delete(k); } catch { } },
  };
}
export const local = store('localStorage');
export const session = store('sessionStorage');

export function withTimeout(p, ms, label = 'op') {
  let t;
  return Promise.race([
    Promise.resolve(p).finally(() => clearTimeout(t)),
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${label} timed out after ${ms} ms`)), ms); }),
  ]);
}
// dev time scale (G.timeScale mirrors it): UI waits and game timers run faster in tests (?dev=1&ts=4)
export const timeScale = () => globalThis.__wthkTimeScale || 1;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms / timeScale()));
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export function angleDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
export function randomId(n = 10) {
  const a = 'abcdefghijkmnopqrstuvwxyz23456789';
  let s = '';
  const r = crypto.getRandomValues(new Uint8Array(n));
  for (let i = 0; i < n; i++) s += a[r[i] % a.length];
  return s;
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// JSON with every non-ASCII char escaped → byte length == string length.
export function asciiJSON(v) {
  return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
// Camera/avatar yaw for a WORLD anchor. Anchors carry rotY = Object3D.rotation.y of a model whose front
// is +z; a camera (yaw 0 looks down -z) facing the same way needs rotY + PI. WORLD also sets anchor.yaw.
export const anchorYaw = (a) => (a ? (Number.isFinite(a.yaw) ? a.yaw : (a.rotY || 0) + Math.PI) : 0);
export const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
