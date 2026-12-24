// HOSTING: the `db` capability surface that src/net/saves.js uses (doc(path).get/set/update/delete/onSnapshot),
// backed by this phone's localStorage, for the standalone site (no server of ours).
// Two phones keep one save between them: when a phone writes `saves/*` the copy is mirrored to the other phone
// over the peer link (room.sys 'db'); when the phones pair they swap their copies and each keeps the newer one
// (by savedAt). The game host writes, so in play the host's copy wins; both phones can offer Continue.

const KEY = 'wthk.db:';
const SEG_RE = /^[A-Za-z0-9_\-.~:@+]+$/;
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function createLocalDb({ room = null, mirror = /^saves\// } = {}) {
  let ls = null;
  try { ls = window.localStorage; ls.setItem('__wthk_t', '1'); ls.removeItem('__wthk_t'); } catch { ls = null; }
  const mem = new Map();
  const read = (path) => { try { const j = ls ? ls.getItem(KEY + path) : mem.get(path); return j ? JSON.parse(j) : null; } catch { return null; } };
  const write = (path, rec) => {
    const j = rec ? JSON.stringify(rec) : null;
    try { if (ls) { if (j) ls.setItem(KEY + path, j); else ls.removeItem(KEY + path); } else if (j) mem.set(path, j); else mem.delete(path); }
    catch (e) { throw Object.assign(new Error('storage full or blocked: ' + (e?.message || e)), { code: 'quota_exceeded' }); }
  };
  const listeners = new Map();          // path → Set(fn)
  const changeFns = new Set();          // fn(path, origin) — any change (local or from the other phone)
  function changed(path, origin) {
    const set = listeners.get(path);
    if (set) for (const fn of [...set]) setTimeout(() => fn(), 0);
    for (const fn of [...changeFns]) { try { fn(path, origin); } catch (e) { console.error(e); } }
  }
  const checkPath = (path) => {
    const segs = String(path).split('/');
    if (!segs.length || segs.length % 2 || segs.some((s) => !s || s === '.' || s === '..' || !SEG_RE.test(s))) throw new TypeError(`invalid document path "${path}"`);
  };
  const stamp = (data) => +(data && data.savedAt) || 0;
  const snap = (path, rec) => {
    const data = rec ? clone(rec.data) : undefined;
    return Object.freeze({ id: path.split('/').pop(), exists: !!rec, data: () => clone(data), metadata: Object.freeze({ fromCache: true, hasPendingWrites: false }) });
  };

  // ---------------------------------------------------------------- mirroring over the peer link
  function push(path, rec) { if (room?.sys && mirror.test(path)) room.sys.send('db', { path, rec }); }
  function adopt(path, rec, why) {
    if (typeof path !== 'string' || !mirror.test(path)) return;
    try { checkPath(path); } catch { return; }
    const cur = read(path);
    if (why === 'sync') {
      // pairing swap: keep the newer copy (a delete never travels in a swap)
      if (!rec || (cur && stamp(cur.data) >= stamp(rec.data))) return;
    }
    if (JSON.stringify(cur) === JSON.stringify(rec)) return;
    try { write(path, rec); } catch (e) { console.warn('[db] could not store the partner copy', e.message); return; }
    changed(path, 'remote');
  }
  if (room?.sys) {
    room.sys.on('db', (d) => adopt(d?.path, d?.rec || null, 'write'));
    room.sys.on('dbsync', (d) => { for (const [path, rec] of Object.entries(d?.docs || {})) adopt(path, rec, 'sync'); });
    // the link came up (first pairing or a reconnect): offer our copies, the newer one wins on both phones
    room.sys.on('link', () => setTimeout(() => {
      const docs = {};
      try {
        if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(KEY) && mirror.test(k.slice(KEY.length))) docs[k.slice(KEY.length)] = read(k.slice(KEY.length)); }
        else for (const k of mem.keys()) if (mirror.test(k)) docs[k] = read(k);
      } catch { }
      if (Object.keys(docs).length) room.sys.send('dbsync', { docs });
    }, 300));
  }

  function docRef(path) {
    checkPath(path);
    return Object.freeze({
      id: path.split('/').pop(), path,
      get: async () => snap(path, read(path)),
      async set(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw Object.assign(new Error('document body must be an object'), { code: 'invalid_argument' });
        const rec = { data: clone(data), v: (read(path)?.v || 0) + 1, t: Date.now() };
        write(path, rec); changed(path, 'local'); push(path, rec);
      },
      async update(data) {
        const cur = read(path);
        if (!cur) throw Object.assign(new Error('update() requires the document to exist'), { code: 'invalid_argument' });
        const rec = { data: { ...cur.data, ...clone(data) }, v: cur.v + 1, t: Date.now() };
        write(path, rec); changed(path, 'local'); push(path, rec);
      },
      async delete() { write(path, null); changed(path, 'local'); push(path, null); },
      onSnapshot(next) {
        let last;
        const fire = () => { const r = read(path); const j = JSON.stringify(r); if (j === last) return; last = j; try { next(snap(path, r)); } catch (e) { console.error(e); } };
        let set = listeners.get(path);
        if (!set) listeners.set(path, (set = new Set()));
        set.add(fire);
        setTimeout(fire, 0);
        return () => set.delete(fire);
      },
    });
  }
  return Object.freeze({
    __local: true,
    doc: (p) => docRef(p),
    collection() { throw Object.assign(new Error('collections are not available in the standalone build'), { code: 'unsupported' }); },
    onChange(fn) { changeFns.add(fn); return () => changeFns.delete(fn); },
  });
}
