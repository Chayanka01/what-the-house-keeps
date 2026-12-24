// Shared, host-authoritative state tree with dotted paths (ENGINE).
// The store itself is role-agnostic; net.js decides whether set() applies locally (host)
// or is forwarded to the host as an intent.

const split = (p) => (p ? String(p).split('.') : []);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function createStore(bus) {
  let root = {};
  const listeners = new Map();  // path → Set(fn)

  function getAt(path) {
    let o = root;
    for (const k of split(path)) {
      if (o == null || typeof o !== 'object') return undefined;
      o = o[k];
    }
    return o;
  }
  // returns old value
  function setAt(path, value) {
    const ks = split(path);
    if (!ks.length) { const old = root; root = value && typeof value === 'object' ? value : {}; return old; }
    let o = root;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
      o = o[ks[i]];
    }
    const k = ks[ks.length - 1];
    const old = o[k];
    if (value === null || value === undefined) delete o[k];
    else o[k] = value;
    return old;
  }
  function fire(path, value, old) {
    // exact path, every ancestor, and every descendant listener
    for (const [lp, set] of listeners) {
      let match = false, v = value;
      if (lp === '' || lp === path || path.startsWith(lp + '.')) { match = true; v = lp === path ? value : getAt(lp); }
      else if (lp.startsWith(path + '.')) { match = true; v = getAt(lp); }
      if (!match) continue;
      for (const fn of [...set]) { try { fn(v, path, old); } catch (e) { console.error(`[state] listener ${lp} threw`, e); } }
    }
    bus?.emit('state:change', { path, value });
  }

  const store = {
    get(path) { return path ? getAt(path) : root; },
    all() { return clone(root); },
    // apply locally and notify; returns true if changed
    apply(path, value) {
      const before = getAt(path);
      if (value !== null && value !== undefined && typeof value !== 'object' && before === value) return false;
      if ((value === null || value === undefined) && before === undefined) return false;
      const v = value === null || value === undefined ? undefined : (typeof value === 'object' ? clone(value) : value);
      const old = setAt(path, v);
      fire(path, v, old);
      return true;
    },
    // replace the whole tree (snapshot); notify listeners whose value changed
    replace(tree) {
      const prev = root;
      root = clone(tree) || {};
      for (const [lp, set] of listeners) {
        const getIn = (o) => { for (const k of split(lp)) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; };
        const a = getIn(prev), b = getIn(root);
        if (JSON.stringify(a) === JSON.stringify(b)) continue;
        for (const fn of [...set]) { try { fn(b, lp, a); } catch (e) { console.error(`[state] listener ${lp} threw`, e); } }
      }
      bus?.emit('state:change', { path: '', value: root });
    },
    on(path, fn) {
      path = path || '';
      let set = listeners.get(path);
      if (!set) listeners.set(path, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
  };
  return store;
}
