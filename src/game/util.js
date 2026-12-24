// GAMEPLAY helpers: tolerant access to other modules (missing ids / sounds → no-op + one warning).
const warned = new Set();
export function warnOnce(key, ...msg) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn('[game]', ...msg);
}

export function makeHelpers(G) {
  const THREE = G.THREE;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const toV = (p) => {
    if (!p) return null;
    if (p.isVector3) return p.clone();
    if (Array.isArray(p)) return V(p[0], p[1], p[2]);
    if (typeof p === 'object' && 'x' in p) return V(p.x, p.y, p.z);
    return null;
  };
  const arr = (v) => (v ? [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)] : null);

  function anchor(id) {
    const a = G.world?.anchors?.get?.(id);
    if (!a) { warnOnce('anchor:' + id, `anchor "${id}" missing`); return null; }
    return a;
  }
  function anchorPos(id) { const a = anchor(id); return a ? toV(a.pos) : null; }
  function ia(id) { return G.world?.interactables?.get?.(id) || null; }
  function iaPos(id) {
    const i = ia(id);
    if (i?.pos) return toV(i.pos);
    if (i?.object3d) { const v = V(); i.object3d.getWorldPosition(v); return v; }
    return null;
  }
  function roomCenter(id) {
    const r = G.world?.rooms?.get?.(id);
    if (!r?.bounds) return null;
    const c = V(); r.bounds.getCenter(c); c.y = r.bounds.min.y; return c;
  }
  // best-effort position of a named place: interactable → anchor (quiet) → room centre
  function placePos(id) {
    return iaPos(id) || (G.world?.anchors?.get?.(id) ? toV(G.world.anchors.get(id).pos) : null) || roomCenter(id);
  }

  function call(obj, fn, ...args) {
    try {
      if (obj && typeof obj[fn] === 'function') return obj[fn](...args);
    } catch (e) { console.error('[game] ' + fn + ' threw', e); return undefined; }
    warnOnce('fn:' + fn, `missing ${fn}()`);
    return undefined;
  }
  const audio = {
    play(name, opts = {}) {
      const a = G.audio; if (!a?.play) return null;
      if (a.names && a.names.length && !a.names.includes(name)) { warnOnce('snd:' + name, `sound "${name}" not in bank`); }
      try { return a.play(name, opts); } catch (e) { return null; }
    },
    loop(name, opts = {}) { try { return G.audio?.loop?.(name, opts) || null; } catch (e) { return null; } },
    say(id, opts = {}) { try { return G.audio?.say?.(id, opts) || 0; } catch (e) { return 0; } },
    stinger(n) { try { G.audio?.stinger?.(n); } catch (e) { /* */ } },
    tension(v) { try { G.audio?.setTension?.(v); } catch (e) { /* */ } },
    heartbeat(v) { try { G.audio?.heartbeat?.(v); } catch (e) { /* */ } },
    muffle(v, ms) { try { G.audio?.muffle?.(v, ms); } catch (e) { /* */ } },
    chime(n, pos) {
      if (G.audio?.chime) { try { return G.audio.chime(n, pos); } catch (e) { /* */ } }
      for (let i = 0; i < n; i++) setTimeout(() => audio.play('clock_chime', { pos }), i * 2200);
    },
    thunder(near) { if (G.audio?.thunder) { try { G.audio.thunder(near); } catch (e) { /* */ } } else audio.play(near ? 'thunder_near' : 'thunder_far_' + (1 + Math.floor(Math.random() * 3))); },
  };
  const text = (s, extra) => {
    if (!s) return '';
    let out = s;
    if (extra) for (const k in extra) out = out.split('{' + k + '}').join(String(extra[k]));
    if (typeof G.text === 'function') return G.text(out);
    const st = G.story;
    if (st?.fill) return st.fill(out, ctxNames());
    return out;
  };
  function ctxNames() {
    const heirName = G.names?.heir || (G.local.role === 'heir' ? G.local.name : G.remote?.name) || 'Moyna';
    const spouseName = G.names?.spouse || (G.local.role === 'spouse' ? G.local.name : G.remote?.name) || 'your partner';
    const heirGender = G.genders?.heir || (G.local.role === 'heir' ? G.local.gender : G.remote?.gender) || 'f';
    const spouseGender = G.genders?.spouse || (G.local.role === 'spouse' ? G.local.gender : G.remote?.gender) || 'm';
    return { heirName, spouseName, heirGender, spouseGender };
  }
  const partnerRole = (r) => (r === 'heir' ? 'spouse' : 'heir');
  const nameOf = (role) => (role === 'heir' ? ctxNames().heirName : ctxNames().spouseName);

  return { THREE, V, toV, arr, anchor, anchorPos, ia, iaPos, placePos, roomCenter, call, audio, text, ctxNames, partnerRole, nameOf };
}

// dev time scale (?dev=1&ts=N, set by ENGINE as globalThis.__wthkTimeScale): game timers run N× faster
export const tscale = () => globalThis.__wthkTimeScale || 1;
export const later = (fn, ms = 0) => setTimeout(fn, ms / tscale());
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms / tscale()));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function shuffle(a, rnd = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
