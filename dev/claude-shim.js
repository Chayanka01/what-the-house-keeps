// Local stand-in for the Claude artifact runtime: window.claude.use('room' | 'db').
// Same API and semantics as the platform (runtime contract 0.2.x) as far as the game needs:
//   room: emit/on/presence/peers/onPeers/connected/onConnection/join (BroadcastChannel between tabs
//         of one origin; two Playwright pages must share one browser context)
//   db:   doc(path).get/set/update/delete/onSnapshot/acquire, collection(path).doc/add/where/orderBy/limit/get/onSnapshot
//         (localStorage; changes propagate to other tabs)
// URL knobs: ?shimlag=ms (delivery latency), ?shimdrop=0..1 (drop emits), ?noroom=1, ?nodb=1,
//            ?shimdelay=ms (how long use() takes, default 250),
//            ?shimpres=ms (presence coalescing: at most one presence send per ms, default 33),
//            ?shimghost=ms (a closed/reloaded page's presence lingers this long: no 'bye', slow expiry).
// Installed by index.html only on localhost/127.0.0.1 or with ?shim=1. ENGINE owns this file.
(function installClaudeShim() {
  if (window.claude && window.claude.__shim) return;
  const q = new URLSearchParams(location.search);
  const LAG = +(q.get('shimlag') || 0);
  const DROP = +(q.get('shimdrop') || 0);
  const USE_DELAY = +(q.get('shimdelay') || 250);
  const PRES_MS = Math.max(16, +(q.get('shimpres') || 33));
  const GHOST = +(q.get('shimghost') || 0);
  const TOPIC_RE = /^[a-z][a-z0-9_.-]{0,47}$/;
  const ROOM_RE = /^[a-z0-9][a-z0-9_.-]{0,47}$/;
  const enc = new TextEncoder();
  const bytes = (v) => enc.encode(JSON.stringify(v)).length;
  const err = (code, message) => Object.assign(new Error(message), { code, message });
  const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); } return o; };
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const later = (fn, ms = LAG) => setTimeout(fn, ms + (LAG ? Math.random() * LAG * 0.3 : 0));
  const PEER = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('').padEnd(16, 'x');

  // ---------------------------------------------------------------- room
  function makeRoom(name) {
    const ch = new BroadcastChannel('claude-shim-room:' + name);
    const topicHandlers = new Map();       // topic → Set(fn)
    const peerHandlers = new Set();
    const lastAt = new Map();             // sender → last scheduled delivery time (keeps order under ?shimlag)
    const connHandlers = new Set();
    let myPresence = {};
    let peersMap = new Map();              // peer → {peer, presence, updatedAt, lastSeen}
    let snapshot = Object.freeze([]);
    let pending = { joined: new Map(), left: new Map(), updated: new Map() };
    let flushQueued = false, firstDelivered = false;
    let connected = false, left = false;
    let presenceTimer = null;

    const mkPeer = (peer, presence, updatedAt) => Object.freeze({
      peer, by: null, isMe: true, sameTab: peer === PEER, kind: 'viewer', guest: false,
      presence: deepFreeze(clone(presence) || {}), updatedAt,
    });
    peersMap.set(PEER, { peer: PEER, obj: mkPeer(PEER, {}, Date.now()), lastSeen: Infinity });

    function rebuild() { snapshot = Object.freeze([...peersMap.values()].map((p) => p.obj)); }
    rebuild();
    function queueFlush() {
      if (flushQueued) return;
      flushQueued = true;
      setTimeout(() => {
        flushQueued = false;
        if (left) return;
        rebuild();
        const change = Object.freeze({
          peers: snapshot,
          joined: Object.freeze([...pending.joined.values()].filter((p) => peersMap.has(p.peer)).map((p) => peersMap.get(p.peer).obj)),
          left: Object.freeze([...pending.left.values()]),
          updated: Object.freeze([...pending.updated.values()].filter((p) => peersMap.has(p.peer) && !pending.joined.has(p.peer)).map((p) => peersMap.get(p.peer).obj)),
        });
        pending = { joined: new Map(), left: new Map(), updated: new Map() };
        for (const fn of [...peerHandlers]) { try { fn(change); } catch (e) { console.error('[shim] onPeers handler', e); } }
      }, 16);
    }
    function upsert(peer, presence, changed) {
      const now = Date.now();
      const ex = peersMap.get(peer);
      if (!ex) {
        peersMap.set(peer, { peer, obj: mkPeer(peer, presence, now), lastSeen: now });
        pending.left.delete(peer);
        pending.joined.set(peer, { peer });
        queueFlush();
      } else {
        ex.lastSeen = peer === PEER ? Infinity : now;
        if (changed) {
          ex.obj = mkPeer(peer, presence, now);
          pending.updated.set(peer, { peer });
          queueFlush();
        }
      }
    }
    function remove(peer) {
      const ex = peersMap.get(peer);
      if (!ex || peer === PEER) return;
      peersMap.delete(peer);
      pending.joined.delete(peer); pending.updated.delete(peer);
      pending.left.set(peer, ex.obj);
      queueFlush();
    }
    function post(msg) { try { ch.postMessage(msg); } catch (e) { console.warn('[shim] post failed', e); } }
    const presenceJSON = () => JSON.stringify(myPresence);
    let lastSentPresence = '';
    function sendPresence(force) {
      const j = presenceJSON();
      if (!force && j === lastSentPresence) { post({ type: 'alive', from: PEER }); return; }
      lastSentPresence = j;
      post({ type: 'presence', from: PEER, presence: myPresence });
    }

    ch.onmessage = (ev) => {
      const m = ev.data;
      if (!m || m.from === PEER || left) return;
      const handle = () => {
        if (left) return;
        switch (m.type) {
          case 'hello': upsert(m.from, m.presence || {}, true); sendPresence(true); break;
          case 'presence': upsert(m.from, m.presence, true); break;
          case 'alive': if (peersMap.has(m.from)) peersMap.get(m.from).lastSeen = Date.now(); else post({ type: 'who', from: PEER }); break;
          case 'who': sendPresence(true); break;
          case 'bye': remove(m.from); break;
          case 'emit': {
            if (!peersMap.has(m.from)) post({ type: 'who', from: PEER });
            deliver(m.topic, m.data, m.from);
            break;
          }
        }
      };
      if (LAG) {   // latency + jitter, but in order per sender (like the real transport)
        const now = performance.now();
        const at = Math.max(now + LAG + Math.random() * LAG * 0.3, (lastAt.get(m.from) || 0) + 1);
        lastAt.set(m.from, at);
        setTimeout(handle, at - now);
      } else handle();
    };
    function deliver(topic, data, from) {
      const set = topicHandlers.get(topic);
      if (!set) return;
      const msg = Object.freeze({ topic, data: deepFreeze(clone(data)), peer: from, by: null, isMe: true, sameTab: from === PEER, kind: 'viewer', guest: false });
      for (const fn of [...set]) { try { fn(msg); } catch (e) { console.error('[shim] room handler', e); } }
    }

    const alive = setInterval(() => {
      if (left) return;
      sendPresence(false);
      const now = Date.now();
      for (const [peer, p] of peersMap) if (peer !== PEER && now - p.lastSeen > Math.max(4000, GHOST)) remove(peer);
    }, 1000);
    const bye = () => { if (!GHOST) post({ type: 'bye', from: PEER }); };
    addEventListener('pagehide', bye);

    setTimeout(() => {
      connected = true;
      post({ type: 'hello', from: PEER, presence: myPresence });
      for (const fn of [...connHandlers]) { try { fn(true); } catch { } }
    }, 60);

    const api = {
      name,
      emit(topic, data) {
        if (left) return Promise.reject(err('invalid_argument', 'room left'));
        if (typeof topic !== 'string' || !TOPIC_RE.test(topic)) return Promise.reject(err('invalid_argument', `bad topic "${topic}"`));
        let n;
        try { n = bytes(data === undefined ? null : data); } catch { return Promise.reject(err('invalid_argument', 'data is not JSON')); }
        if (n > 4096) return Promise.reject(err('invalid_argument', `data is ${n} bytes; the limit is 4096`));
        if (!connected) return Promise.resolve();
        const copy = clone(data);
        later(() => deliver(topic, copy, PEER), LAG ? LAG * 0.2 : 0);
        if (!(DROP && Math.random() < DROP)) post({ type: 'emit', from: PEER, topic, data: copy });
        return Promise.resolve();
      },
      on(topic, fn, onError) {
        if (typeof fn !== 'function') throw new TypeError('handler must be a function');
        if (!TOPIC_RE.test(topic)) { queueMicrotask(() => onError && onError({ code: 'invalid_argument', message: 'bad topic' })); return () => { }; }
        let set = topicHandlers.get(topic);
        if (!set) topicHandlers.set(topic, (set = new Set()));
        const h = (m) => fn(m);
        set.add(h);
        return () => set.delete(h);
      },
      presence(patch) {
        if (left) return Promise.reject(err('invalid_argument', 'room left'));
        if (!patch || typeof patch !== 'object') return Promise.reject(err('invalid_argument', 'patch must be an object'));
        const next = { ...myPresence };
        for (const [k, v] of Object.entries(patch)) { if (v === null) delete next[k]; else next[k] = clone(v); }
        let n;
        try { n = bytes(next); } catch { return Promise.reject(err('invalid_argument', 'presence is not JSON')); }
        if (n > 4096) return Promise.reject(err('invalid_argument', `presence would be ${n} bytes; the limit is 4096`));
        myPresence = next;
        upsert(PEER, myPresence, true);
        if (!presenceTimer) presenceTimer = setTimeout(() => { presenceTimer = null; if (connected && !left) sendPresence(true); }, PRES_MS);
        return Promise.resolve();
      },
      peers() { return snapshot; },
      onPeers(fn) {
        if (typeof fn !== 'function') throw new TypeError('handler must be a function');
        peerHandlers.add(fn);
        if (!firstDelivered || true) {
          // first delivery to this handler: everyone so far as joined
          setTimeout(() => {
            if (!peerHandlers.has(fn)) return;
            rebuild();
            firstDelivered = true;
            try { fn(Object.freeze({ peers: snapshot, joined: snapshot, left: Object.freeze([]), updated: Object.freeze([]) })); } catch (e) { console.error(e); }
          }, 0);
        }
        return () => peerHandlers.delete(fn);
      },
      connected() { return connected && !left; },
      onConnection(fn) {
        connHandlers.add(fn);
        setTimeout(() => { if (connHandlers.has(fn)) fn(connected && !left); }, 0);
        return () => connHandlers.delete(fn);
      },
      leave() {
        if (left) return Promise.resolve();
        bye(); left = true; clearInterval(alive); ch.close();
        removeEventListener('pagehide', bye);
        return Promise.resolve();
      },
      // test helper (not part of the platform): simulate this page dropping off the room
      __disconnect() { bye(); connected = false; for (const fn of [...connHandlers]) fn(false); },
      __reconnect() { connected = true; post({ type: 'hello', from: PEER, presence: myPresence }); for (const fn of [...connHandlers]) fn(true); },
    };
    return api;
  }

  let lobby = null;
  const named = new Map();
  function roomNS() {
    if (!lobby) {
      const l = makeRoom('main');
      lobby = Object.freeze({
        emit: l.emit, on: l.on, presence: l.presence, peers: l.peers, onPeers: l.onPeers,
        connected: l.connected, onConnection: l.onConnection,
        join(name) {
          if (!ROOM_RE.test(String(name))) return Promise.reject(err('invalid_argument', 'bad room name'));
          if (!named.has(name)) {
            const r = makeRoom('named:' + name);
            const nr = Object.freeze({ name, emit: r.emit, on: r.on, presence: r.presence, peers: r.peers, onPeers: r.onPeers, connected: r.connected, onConnection: r.onConnection, leave: () => { named.delete(name); return r.leave(); } });
            named.set(name, nr);
          }
          return Promise.resolve(named.get(name));
        },
        sendToClaudeSession() { return Promise.reject(err('claude_unavailable', 'shim')); },
        canSendToClaudeSession() { return Promise.resolve('no_session'); },
        __disconnect: l.__disconnect, __reconnect: l.__reconnect,
      });
    }
    return lobby;
  }

  // ---------------------------------------------------------------- db
  const DBKEY = 'claude-shim-db:';
  const dbch = new BroadcastChannel('claude-shim-db');
  const docListeners = new Map();   // path → Set(fn)
  const queryListeners = new Set(); // {collPath, fire}
  const SEG_RE = /^[A-Za-z0-9_\-.~:@+]+$/;
  function checkPath(path, wantEven) {
    const segs = String(path).split('/');
    if (!segs.length || segs.some((s) => !s || s === '.' || s === '..' || !SEG_RE.test(s)))
      throw new TypeError(`invalid path "${path}"`);
    if ((segs.length % 2 === 0) !== wantEven) throw new TypeError(`"${path}" has ${segs.length} segments; a ${wantEven ? 'document' : 'collection'} path needs an ${wantEven ? 'even' : 'odd'} number`);
    return segs;
  }
  const readRaw = (path) => { try { const j = localStorage.getItem(DBKEY + path); return j ? JSON.parse(j) : null; } catch { return null; } };
  const writeRaw = (path, rec) => { try { if (rec) localStorage.setItem(DBKEY + path, JSON.stringify(rec)); else localStorage.removeItem(DBKEY + path); } catch (e) { throw err('quota_exceeded', String(e)); } };
  const snap = (path, rec) => {
    const id = path.split('/').pop();
    const data = rec ? deepFreeze(clone(rec.data)) : undefined;
    return Object.freeze({ id, exists: !!rec, data: () => data, metadata: Object.freeze({ fromCache: false, hasPendingWrites: false }), _path: path, _rec: rec });
  };
  function notify(path) {
    const set = docListeners.get(path);
    if (set) for (const fn of [...set]) later(() => fn(), 0);
    for (const ql of [...queryListeners]) if (path.startsWith(ql.collPath + '/') && path.split('/').length === ql.collPath.split('/').length + 1) later(() => ql.fire(), 0);
  }
  dbch.onmessage = (ev) => { if (ev.data && ev.data.path) notify(ev.data.path); };
  function changed(path) { notify(path); try { dbch.postMessage({ path }); } catch { } }
  function mergeDeep(a, b) {
    const out = { ...(a || {}) };
    for (const [k, v] of Object.entries(b)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = mergeDeep(out[k], v);
      else out[k] = clone(v);
    }
    return out;
  }
  const checkBody = (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw err('invalid_argument', 'document body must be an object');
    if (bytes(data) > 256 * 1024) throw err('invalid_argument', 'document over 256 KiB');
  };
  function docRef(path) {
    checkPath(path, true);
    const ref = {
      id: path.split('/').pop(), path,
      get: () => new Promise((res) => later(() => res(snap(path, readRaw(path))))),
      set: (data) => new Promise((res, rej) => later(() => {
        try { checkBody(data); writeRaw(path, { data: clone(data), v: (readRaw(path)?.v || 0) + 1, t: Date.now() }); changed(path); res(); } catch (e) { rej(e); }
      })),
      update: (data) => new Promise((res, rej) => later(() => {
        try {
          checkBody(data);
          const cur = readRaw(path);
          if (!cur) throw err('invalid_argument', 'update() requires the document to exist');
          writeRaw(path, { data: mergeDeep(cur.data, data), v: cur.v + 1, t: Date.now() }); changed(path); res();
        } catch (e) { rej(e); }
      })),
      delete: () => new Promise((res) => later(() => { writeRaw(path, null); changed(path); res(); })),
      acquire: ({ holder, ttlMs = 30000, data } = {}) => new Promise((res) => later(() => {
        const lk = 'claude-shim-lease:' + path;
        let cur = null; try { cur = JSON.parse(localStorage.getItem(lk) || 'null'); } catch { }
        const now = Date.now();
        ttlMs = Math.min(600000, Math.max(1000, ttlMs || 30000));
        if (cur && cur.exp > now && cur.holder !== holder) return res({ acquired: false, expiresAt: new Date(cur.exp).toISOString() });
        try { localStorage.setItem(lk, JSON.stringify({ holder, exp: now + ttlMs })); } catch { }
        if (data) { const c = readRaw(path); writeRaw(path, { data: mergeDeep(c?.data, data), v: (c?.v || 0) + 1, t: now }); changed(path); }
        res({ acquired: true, version: readRaw(path)?.v || 0, expiresAt: new Date(now + ttlMs).toISOString(), holder });
      })),
      onSnapshot(next, error) {
        let last;
        const fire = () => { const rec = readRaw(path); const j = JSON.stringify(rec); if (j === last) return; last = j; try { next(snap(path, rec)); } catch (e) { console.error(e); } };
        let set = docListeners.get(path);
        if (!set) docListeners.set(path, (set = new Set()));
        set.add(fire);
        later(fire);
        return () => set.delete(fire);
      },
      collection: (sub) => collRef(path + '/' + sub),
    };
    return Object.freeze(ref);
  }
  function collRef(path, filters = [], order = null, lim = 0) {
    checkPath(path, false);
    const depth = path.split('/').length + 1;
    const run = () => {
      const docs = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k.startsWith(DBKEY + path + '/')) continue;
          const p = k.slice(DBKEY.length);
          if (p.split('/').length !== depth) continue;
          docs.push(snap(p, readRaw(p)));
        }
      } catch { }
      const ops = {
        '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
        in: (a, b) => b.includes(a), 'not-in': (a, b) => !b.includes(a), 'array-contains': (a, b) => Array.isArray(a) && a.includes(b),
      };
      let out = docs.filter((d) => filters.every(([f, op, v]) => ops[op] && ops[op](d.data()?.[f], v)));
      if (order) out.sort((a, b) => { const x = a.data()?.[order[0]], y = b.data()?.[order[0]]; if (x === y) return 0; if (x === undefined) return 1; if (y === undefined) return -1; return (x < y ? -1 : 1) * (order[1] === 'desc' ? -1 : 1); });
      else out.sort((a, b) => (a.id < b.id ? -1 : 1));
      if (lim) out = out.slice(0, lim);
      return out;
    };
    const qsnap = (docs, prev) => {
      const prevIds = new Map((prev || []).map((d, i) => [d.id, i]));
      const changes = docs.map((d, i) => ({ type: prevIds.has(d.id) ? 'modified' : 'added', doc: d, oldIndex: prevIds.has(d.id) ? prevIds.get(d.id) : -1, newIndex: i }));
      return Object.freeze({ docs, size: docs.length, empty: !docs.length, docChanges: () => changes, metadata: Object.freeze({ fromCache: false, hasPendingWrites: false }) });
    };
    return Object.freeze({
      path,
      doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2, 12))),
      add: async (data) => { const r = docRef(path + '/' + Math.random().toString(36).slice(2, 12)); await r.set(data); return r; },
      where: (f, op, v) => collRef(path, [...filters, [f, op, v]], order, lim),
      orderBy: (f, dir = 'asc') => collRef(path, filters, [f, dir], lim),
      limit: (n) => collRef(path, filters, order, n),
      get: () => new Promise((res) => later(() => res(qsnap(run(), [])))),
      onSnapshot(next) {
        let prev = [], last = '';
        const ql = { collPath: path, fire: () => { const d = run(); const j = JSON.stringify(d.map((x) => [x.id, x._rec])); if (j === last) return; last = j; const s = qsnap(d, prev); prev = d; try { next(s); } catch (e) { console.error(e); } } };
        queryListeners.add(ql);
        later(ql.fire);
        return () => queryListeners.delete(ql);
      },
    });
  }
  const dbNS = Object.freeze({ doc: (p) => docRef(p), collection: (p) => collRef(p) });

  const memo = new Map();
  window.claude = Object.freeze({
    __shim: true,
    use(name) {
      if (memo.has(name)) return memo.get(name);
      const p = new Promise((res) => setTimeout(() => {
        if (name === 'room') res(q.has('noroom') ? null : roomNS());
        else if (name === 'db') res(q.has('nodb') ? null : dbNS);
        else res(null);
      }, USE_DELAY));
      memo.set(name, p);
      return p;
    },
  });
  console.info('[claude-shim] installed (room over BroadcastChannel, db over localStorage). peer', PEER);
})();
