// HOSTING: the platform `room` capability, emulated over WebRTC DataChannels (PeerJS) for the standalone site.
// Same surface the engine uses (src/net/transport.js → net.js): emit/on (topics), presence/peers/onPeers
// (per-page presence with `peer`, `sameTab`, `updatedAt`), connected/onConnection. So net.js runs unchanged.
//
// Pairing: one phone "hosts" = registers the PeerJS id derived from a 4-letter code (HOUSE-ABCD) on the
// signalling server (0.peerjs.com by default); the other "joins" = connects to that id. The hosting phone is
// a hub: it relays every message to its other connections (a room of N pages, though the game needs two).
// After pairing, game traffic is phone-to-phone (reliable, ordered DataChannel); signalling is only needed
// to (re)connect. The pairing {role, code} is kept in localStorage, so a reload / app relaunch / screen
// wake rejoins with the same code by itself.
//
// Wire messages (JSON): h hello {id, p, born} · p presence {id, p} · e emit {id, t, d} · b bye {id}
//                       s system {id, kind, d} (save sync) · k keepalive
import { local } from '../core/util.js';

export const CODE_ALPHA = 'ABCDEFHJKLMNPRTUVWXY';   // 20 letters, none that read like a digit or each other
export const CODE_LEN = 4;
export const CODE_PREFIX = 'HOUSE-';
const ID_PREFIX = 'wthk-housekeeps-v1-';
const LS_KEY = 'wthk.pair';
const PAIR_TTL = 12 * 3600e3;          // a stored pairing older than this is forgotten
const TOPIC_RE = /^[a-z][a-z0-9_.-]{0,47}$/;
const KEEPALIVE_MS = 1000, DEAD_MS = 7000;
const SIGNAL_TIMEOUT_MS = 12000;

export const normCode = (s) => String(s || '').toUpperCase().replace(/^HOUSE-?/, '').replace(/[^A-Z]/g, '').slice(0, CODE_LEN);
export const validCode = (c) => c.length === CODE_LEN && [...c].every((ch) => CODE_ALPHA.includes(ch));
export const codeToPeerId = (code) => ID_PREFIX + code.toLowerCase();
export function randomCode() {
  const r = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  return [...r].map((b) => CODE_ALPHA[b % CODE_ALPHA.length]).join('');
}
const rid = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); } return o; };
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const err = (code, message) => Object.assign(new Error(message), { code, message });

// load vendor/peerjs (classic UMD script → window.Peer), relative to this module so it works from any subpath
let peerLib = null;
export function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!peerLib) {
    peerLib = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = new URL('../../vendor/peerjs/peerjs.min.js', import.meta.url).href;
      s.async = true;
      s.onload = () => (window.Peer ? res(window.Peer) : rej(new Error('PeerJS did not load')));
      s.onerror = () => { peerLib = null; rej(new Error('PeerJS script failed to load')); };
      document.head.appendChild(s);
    });
  }
  return peerLib;
}

// PeerJS server options. Default = the free PeerJS cloud (0.peerjs.com). For local tests only (localhost pages),
// ?peerhost=127.0.0.1&peerport=9000[&peerpath=/][&peersecure=0][&peerice=none] point at a local `peer` server.
export function peerOptions() {
  const o = { debug: 0 };   // our own [peer] logs say what matters
  try {
    const q = new URLSearchParams(location.search);
    const h = location.hostname;
    const isLocal = h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
    if (isLocal && q.get('peerhost')) {
      o.host = q.get('peerhost');
      o.port = +q.get('peerport') || 9000;
      o.path = q.get('peerpath') || '/';
      o.secure = q.get('peersecure') === '1';
    }
    if (isLocal && q.get('peerice') === 'none') o.config = { iceServers: [] };
    if (q.get('peerdebug')) o.debug = +q.get('peerdebug');
  } catch { }
  return o;
}

export function createPeerRoom({ Peer = null, loadLib = loadPeerJS, options = peerOptions(), storage = local } = {}) {
  const ME = rid(12);            // this page's room-peer id (like the platform's per-page peer id)
  const BORN = Date.now();
  const topicHandlers = new Map();
  const peerHandlers = new Set();
  const connHandlers = new Set();
  const sysHandlers = new Map();   // kind → Set(fn(d, fromId))
  const pairHandlers = new Set();
  let myPresence = {};
  const peersMap = new Map();      // room id → {peer, presence, updatedAt, conn}
  let snapshot = Object.freeze([]);
  let pending = { joined: new Map(), left: new Map(), updated: new Map() };
  let flushQ = false;

  // pairing state (what the UI shows)
  const pair = {
    status: 'idle',        // idle | starting | hosting | joining | paired | reconnecting | error
    role: null,            // 'host' | 'join'
    code: null,
    error: null,           // null | 'signal' | 'nogame' | 'taken' | 'webrtc' | 'lib'
    detail: '',
    since: Date.now(),
    everPaired: false,
  };
  let peer = null;                 // PeerJS Peer
  const conns = new Set();         // open-or-opening DataConnections
  let joinConn = null;             // join role: the connection to the hub
  let retryT = null, signalT = null, keepT = null, attempt = 0, takenSince = 0, resumed = false;
  let lastConnected = false;
  let destroyed = false, killing = false;

  // ------------------------------------------------------------ peers model
  const mkPeer = (id, presence, updatedAt) => Object.freeze({
    peer: id, by: null, isMe: true, sameTab: id === ME, kind: 'viewer', guest: false,
    presence: deepFreeze(clone(presence) || {}), updatedAt,
  });
  peersMap.set(ME, { peer: ME, obj: mkPeer(ME, {}, BORN), conn: null });
  const rebuild = () => { snapshot = Object.freeze([...peersMap.values()].map((p) => p.obj)); };
  rebuild();
  function queueFlush() {
    if (flushQ) return;
    flushQ = true;
    setTimeout(() => {
      flushQ = false;
      rebuild();
      const change = Object.freeze({
        peers: snapshot,
        joined: Object.freeze([...pending.joined.keys()].filter((k) => peersMap.has(k)).map((k) => peersMap.get(k).obj)),
        left: Object.freeze([...pending.left.values()]),
        updated: Object.freeze([...pending.updated.keys()].filter((k) => peersMap.has(k) && !pending.joined.has(k)).map((k) => peersMap.get(k).obj)),
      });
      pending = { joined: new Map(), left: new Map(), updated: new Map() };
      for (const fn of [...peerHandlers]) { try { fn(change); } catch (e) { console.error('[peer] onPeers handler', e); } }
    }, 16);
  }
  function upsert(id, presence, conn) {
    if (id === ME) return;
    const ex = peersMap.get(id);
    const now = Date.now();
    if (!ex) {
      peersMap.set(id, { peer: id, obj: mkPeer(id, presence, now), conn });
      pending.left.delete(id); pending.joined.set(id, 1);
    } else {
      ex.conn = conn;
      ex.obj = mkPeer(id, presence, now);
      pending.updated.set(id, 1);
    }
    queueFlush();
  }
  function remove(id) {
    const ex = peersMap.get(id);
    if (!ex || id === ME) return;
    peersMap.delete(id);
    pending.joined.delete(id); pending.updated.delete(id);
    pending.left.set(id, ex.obj);
    queueFlush();
  }
  function removeVia(conn) {
    const gone = [];
    for (const [id, p] of peersMap) if (p.conn === conn) gone.push(id);
    for (const id of gone) { remove(id); relay({ k: 'b', id }, conn); }
  }

  // ------------------------------------------------------------ wire
  function sendOn(c, m) { try { if (c.open) c.send(m); } catch (e) { console.warn('[peer] send failed', e?.message || e); } }
  function broadcast(m) { for (const c of conns) sendOn(c, m); }
  function relay(m, except) { if (pair.role !== 'host') return; for (const c of conns) if (c !== except) sendOn(c, m); }
  function hello() { return { k: 'h', id: ME, p: myPresence, born: BORN }; }

  function onData(c, m) {
    c.__rx = Date.now();
    if (!m || typeof m !== 'object') return;
    if (m.k === 'k') return;
    const id = typeof m.id === 'string' ? m.id : null;
    if (!id || id === ME) return;
    switch (m.k) {
      case 'h': case 'p':
        upsert(id, m.p || {}, c);
        relay(m, c);
        break;
      case 'b':
        remove(id); relay(m, c);
        break;
      case 'e': {
        if (!peersMap.has(id)) upsert(id, {}, c);
        relay(m, c);
        deliver(m.t, m.d, id);
        break;
      }
      case 's': {
        relay(m, c);
        const set = sysHandlers.get(m.kind);
        if (set) for (const fn of [...set]) { try { fn(m.d, id); } catch (e) { console.error('[peer] sys handler', e); } }
        break;
      }
    }
  }
  function deliver(topic, data, from) {
    const set = topicHandlers.get(topic);
    if (!set) return;
    const msg = Object.freeze({ topic, data: deepFreeze(clone(data)), peer: from, by: null, isMe: true, sameTab: false, kind: 'viewer', guest: false });
    for (const fn of [...set]) { try { fn(msg); } catch (e) { console.error('[peer] room handler', e); } }
  }
  function wireConn(c) {
    conns.add(c);
    c.__rx = Date.now();
    c.on('open', () => {
      c.__rx = Date.now();
      sendOn(c, hello());
      // the hub introduces everyone it knows to the newcomer
      if (pair.role === 'host') for (const [id, p] of peersMap) if (id !== ME && p.conn !== c) sendOn(c, { k: 'h', id, p: p.obj.presence });
      if (pair.role === 'join' && c === joinConn) setPair({ status: 'paired', error: null, detail: '' });
      if (pair.role === 'host') setPair({ status: 'paired', error: null, detail: '' });
      pair.everPaired = true;
      attempt = 0;
      remember();
      fireSys('link', { up: true });
      connChanged();
    });
    c.on('data', (m) => onData(c, m));
    const gone = () => {
      if (!conns.has(c)) return;
      conns.delete(c);
      removeVia(c);
      try { c.close(); } catch { }
      if (c === joinConn) { joinConn = null; if (!destroyed && !killing && pair.role === 'join') { setPair({ status: pair.everPaired ? 'reconnecting' : 'joining' }); scheduleRetry(800); } }
      if (!killing && pair.role === 'host' && ![...conns].some((x) => x.open)) setPair({ status: peer && peer.open ? 'hosting' : 'reconnecting' });
      connChanged();
    };
    c.on('close', gone);
    c.on('error', (e) => { console.warn('[peer] connection error', e?.type || '', e?.message || e); gone(); });
    // PeerJS sees an ICE failure late: watch the RTCPeerConnection directly too
    const pc = c.peerConnection;
    if (pc) pc.addEventListener?.('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') gone(); });
    c.__gone = gone;
  }

  // ------------------------------------------------------------ keepalive / liveness
  keepT = setInterval(() => {
    if (destroyed) return;
    const now = Date.now();
    for (const c of [...conns]) {
      if (!c.open) { if (now - c.__rx > 15000) c.__gone?.(); continue; }   // never opened
      sendOn(c, { k: 'k' });
      if (now - c.__rx > DEAD_MS) { console.info('[peer] link silent, dropping it'); c.__gone?.(); }
    }
    if (pair.role) {
      if (pair.role === 'join' && !joinConn && !retryT) scheduleRetry(500);
      if (peer && !peer.destroyed && peer.disconnected && !retryT) scheduleRetry(1000);
      if (pair.status === 'paired' && now - (pair.__saved || 0) > 60000) remember();
    }
    connChanged();
  }, KEEPALIVE_MS);

  function connected() {
    if (destroyed) return false;
    const signal = !!(peer && peer.open && !peer.disconnected);
    return signal || [...conns].some((c) => c.open);
  }
  function connChanged() {
    const c = connected();
    if (c === lastConnected) return;
    lastConnected = c;
    for (const fn of [...connHandlers]) { try { fn(c); } catch { } }
  }
  function setPair(patch) {
    const before = JSON.stringify(pair);
    if (patch.status && patch.status !== pair.status) pair.since = Date.now();
    Object.assign(pair, patch);
    if (JSON.stringify(pair) !== before) for (const fn of [...pairHandlers]) { try { fn({ ...pair }); } catch (e) { console.error(e); } }
  }
  function remember() { if (pair.role && pair.code) { pair.__saved = Date.now(); storage.set(LS_KEY, { role: pair.role, code: pair.code, t: Date.now() }); } }
  function fireSys(kind, d) { const set = sysHandlers.get(kind); if (set) for (const fn of [...set]) { try { fn(d, ME); } catch (e) { console.error(e); } } }

  // ------------------------------------------------------------ PeerJS lifecycle
  function clearTimers() { clearTimeout(retryT); retryT = null; clearTimeout(signalT); signalT = null; }
  const linkUp = () => [...conns].some((c) => c.open);
  function killPeer() {
    killing = true;
    try {
      for (const c of [...conns]) c.__gone?.();
      conns.clear(); joinConn = null;
      const p = peer; peer = null;
      if (p) { try { p.destroy(); } catch { } }
    } finally { killing = false; }
  }
  function scheduleRetry(ms) {
    if (retryT || destroyed || !pair.role) return;
    retryT = setTimeout(() => { retryT = null; step(); }, ms);
  }
  const backoff = () => Math.min(6000, 1000 + attempt * 700);

  // one step of "make it connected": (re)create the Peer, reconnect signalling, (join) connect to the hub
  function step() {
    if (destroyed || !pair.role) return;
    if (!peer || peer.destroyed) { makePeer(); return; }
    if (peer.disconnected && !peer.open) {
      attempt++;
      try { peer.reconnect(); } catch { makePeer(); return; }
      armSignalTimeout();
      return;
    }
    if (pair.role === 'join' && peer.open && !joinConn) connectToHub();
  }
  function armSignalTimeout() {
    clearTimeout(signalT);
    signalT = setTimeout(() => {
      signalT = null;
      if (peer && peer.open && !peer.disconnected) return;
      setPair({ error: 'signal', detail: 'timeout', status: pair.everPaired && !linkUp() ? 'reconnecting' : pair.status });
      attempt++;
      if (!linkUp()) killPeer();     // the phones may still talk directly: keep the Peer (and its channels) then
      scheduleRetry(backoff());
    }, SIGNAL_TIMEOUT_MS);
  }
  let libLoading = false;
  function makePeer() {
    if (!Peer) {
      if (libLoading) return;
      libLoading = true;
      loadLib().then((P) => { Peer = P; libLoading = false; step(); }).catch((e) => {
        libLoading = false;
        console.warn('[peer] PeerJS failed to load', e);
        setPair({ error: 'lib', detail: String(e?.message || e) });
        attempt++; scheduleRetry(backoff());
      });
      return;
    }
    killPeer();
    const id = pair.role === 'host' ? codeToPeerId(pair.code) : undefined;
    let p;
    try { p = id ? new Peer(id, options) : new Peer(options); } catch (e) {
      console.warn('[peer] new Peer failed', e);
      setPair({ error: 'lib', detail: String(e?.message || e) });
      scheduleRetry(backoff()); return;
    }
    peer = p;
    armSignalTimeout();
    p.on('open', () => {
      if (p !== peer) return;
      clearTimeout(signalT); signalT = null;
      takenSince = 0;
      if (pair.error === 'signal' || pair.error === 'taken') setPair({ error: null, detail: '' });
      if (pair.role === 'host') { if (![...conns].some((c) => c.open)) setPair({ status: 'hosting' }); remember(); }
      if (pair.role === 'join' && !joinConn) connectToHub();
      connChanged();
    });
    p.on('connection', (c) => {
      if (p !== peer) { try { c.close(); } catch { } return; }
      if (pair.role !== 'host') { try { c.close(); } catch { } return; }
      wireConn(c);
    });
    p.on('disconnected', () => {
      if (p !== peer || destroyed) return;
      connChanged();
      scheduleRetry(backoff());      // signalling dropped (screen sleep, network change): DataChannels may live on
    });
    p.on('close', () => { if (p === peer) { peer = null; for (const c of [...conns]) c.__gone?.(); connChanged(); scheduleRetry(backoff()); } });
    p.on('error', (e) => {
      if (p !== peer) return;
      const type = e?.type || '';
      console.warn('[peer] error', type, e?.message || '');
      if (type === 'unavailable-id') {
        // our code's id is still held: a fresh host just picks another code; a resumed one waits for the
        // old registration (this phone before a reload) to expire, but not forever
        if (!pair.everPaired && !resumed) { pair.code = randomCode(); setPair({ code: pair.code }); attempt = 0; killPeer(); scheduleRetry(50); return; }
        if (!takenSince) takenSince = Date.now();
        setPair({ error: 'taken', detail: '' });
        killPeer(); attempt++; scheduleRetry(3000);
        return;
      }
      if (type === 'peer-unavailable') {
        // join: nobody hosts this code (yet / any more). Keep knocking: the host may be reloading.
        setPair({ error: 'nogame', detail: '' });
        attempt++; scheduleRetry(Math.min(5000, 1500 + attempt * 400));
        if (joinConn && !joinConn.open) joinConn.__gone?.();
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'ssl-unavailable'].includes(type)) {
        setPair({ error: 'signal', detail: type, status: pair.everPaired && !linkUp() ? 'reconnecting' : pair.status });
        if (!p.open || p.disconnected) { attempt++; if (type !== 'disconnected' && !linkUp()) killPeer(); scheduleRetry(backoff()); }
        return;
      }
      if (type === 'webrtc') { setPair({ error: 'webrtc', detail: e?.message || '' }); return; }
      if (type === 'browser-incompatible') { setPair({ status: 'error', error: 'webrtc', detail: 'browser' }); return; }
      if (type === 'invalid-id') { setPair({ status: 'error', error: 'lib', detail: 'invalid id' }); return; }
    });
  }
  function connectToHub() {
    if (!peer || !peer.open || joinConn) return;
    const c = peer.connect(codeToPeerId(pair.code), { reliable: true, serialization: 'json', metadata: { app: 'wthk', v: 1 } });
    if (!c) { scheduleRetry(backoff()); return; }
    joinConn = c;
    wireConn(c);
    // no answer in a while (hub gone, ICE stuck): drop the attempt and knock again
    setTimeout(() => { if (joinConn === c && !c.open) { c.__gone?.(); } }, 10000);
  }

  // wake-ups: back from the background / network came back / bfcache restore
  const kick = () => {
    if (destroyed || !pair.role) return;
    for (const c of [...conns]) if (c.open && Date.now() - c.__rx > DEAD_MS) c.__gone?.();
    clearTimeout(retryT); retryT = null;
    attempt = 0;
    step();
  };
  const onVis = () => { if (document.visibilityState === 'visible') kick(); };
  document.addEventListener('visibilitychange', onVis);
  addEventListener('online', kick);
  addEventListener('pageshow', (e) => { if (e.persisted) kick(); });
  // leaving: say bye (the partner drops us at once, like the platform) and free our signalling id fast so a
  // reloaded hub can take its code again
  addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    broadcast({ k: 'b', id: ME });
    try { peer?.destroy(); } catch { }
  });

  // ------------------------------------------------------------ public: room API (platform-compatible)
  const presenceSend = { t: null, last: 0 };
  const room = {
    name: 'main',
    emit(topic, data) {
      if (typeof topic !== 'string' || !TOPIC_RE.test(topic)) return Promise.reject(err('invalid_argument', `bad topic "${topic}"`));
      let copy;
      try { copy = JSON.parse(JSON.stringify(data === undefined ? null : data)); } catch { return Promise.reject(err('invalid_argument', 'data is not JSON')); }
      broadcast({ k: 'e', id: ME, t: topic, d: copy });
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
      if (!patch || typeof patch !== 'object') return Promise.reject(err('invalid_argument', 'patch must be an object'));
      const next = { ...myPresence };
      for (const [k, v] of Object.entries(patch)) { if (v === null) delete next[k]; else next[k] = clone(v); }
      myPresence = next;
      peersMap.get(ME).obj = mkPeer(ME, myPresence, Date.now());
      pending.updated.set(ME, 1); queueFlush();
      // coalesce to ≤30 sends/s (net.js already sends ≤15 Hz)
      if (!presenceSend.t) {
        const wait = Math.max(0, 33 - (performance.now() - presenceSend.last));
        presenceSend.t = setTimeout(() => { presenceSend.t = null; presenceSend.last = performance.now(); broadcast({ k: 'p', id: ME, p: myPresence }); }, wait);
      }
      return Promise.resolve();
    },
    peers() { return snapshot; },
    onPeers(fn) {
      if (typeof fn !== 'function') throw new TypeError('handler must be a function');
      peerHandlers.add(fn);
      setTimeout(() => { if (peerHandlers.has(fn)) { rebuild(); try { fn(Object.freeze({ peers: snapshot, joined: snapshot, left: Object.freeze([]), updated: Object.freeze([]) })); } catch (e) { console.error(e); } } }, 0);
      return () => peerHandlers.delete(fn);
    },
    connected,
    onConnection(fn) {
      connHandlers.add(fn);
      setTimeout(() => { if (connHandlers.has(fn)) fn(connected()); }, 0);
      return () => connHandlers.delete(fn);
    },
    join() { return Promise.reject(err('unsupported', 'named rooms are not available off-Claude')); },
    sendToClaudeSession() { return Promise.reject(err('claude_unavailable', 'standalone')); },
    canSendToClaudeSession() { return Promise.resolve('no_session'); },

    // ---------------------------------------------------------- HOSTING extras (not part of the platform)
    transport: 'peer',
    pairing: {
      get state() { const { __saved, ...s } = pair; return { ...s, link: [...conns].some((c) => c.open), signal: !!(peer && peer.open && !peer.disconnected), takenFor: takenSince ? Date.now() - takenSince : 0 }; },
      onChange(fn) { pairHandlers.add(fn); return () => pairHandlers.delete(fn); },
      host(code) {
        const c = validCode(normCode(code)) ? normCode(code) : randomCode();
        start('host', c, !!code);
        return c;
      },
      join(code) {
        const c = normCode(code);
        if (!validCode(c)) return false;
        start('join', c, false);
        return true;
      },
      // forget the code and disconnect (back to the Host / Join choice)
      leave() {
        broadcast({ k: 'b', id: ME });
        clearTimers(); killPeer();
        storage.del(LS_KEY);
        for (const id of [...peersMap.keys()]) remove(id);
        setPair({ status: 'idle', role: null, code: null, error: null, detail: '', everPaired: false });
        connChanged();
      },
      newCode() { if (pair.role === 'host') { storage.del(LS_KEY); start('host', randomCode(), false); } },
      // resume the pairing stored on this phone (reload, relaunch from the home screen, …). → code | null
      resume() {
        const s = storage.get(LS_KEY);
        if (!s || !s.code || !validCode(s.code) || (s.role !== 'host' && s.role !== 'join') || Date.now() - (s.t || 0) > PAIR_TTL) return null;
        start(s.role, s.code, true);
        return s.code;
      },
      stored() { const s = storage.get(LS_KEY); return s && Date.now() - (s.t || 0) <= PAIR_TTL ? s : null; },
      kick,
    },
    // save sync & other out-of-band messages between the phones
    sys: {
      send(kind, d) { broadcast({ k: 's', id: ME, kind, d }); },
      on(kind, fn) { let s = sysHandlers.get(kind); if (!s) sysHandlers.set(kind, (s = new Set())); s.add(fn); return () => s.delete(fn); },
    },
    get me() { return ME; },
    destroy() { destroyed = true; clearInterval(keepT); clearTimers(); killPeer(); document.removeEventListener('visibilitychange', onVis); removeEventListener('online', kick); },
  };

  function start(role, code, isResume) {
    clearTimers(); killPeer();
    for (const id of [...peersMap.keys()]) remove(id);
    attempt = 0; takenSince = 0; resumed = !!isResume;
    setPair({ status: role === 'host' ? 'starting' : 'joining', role, code, error: null, detail: '', everPaired: !!isResume });
    if (role === 'join' || isResume) remember();
    step();
  }
  return room;
}
