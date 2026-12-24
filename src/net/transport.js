// Transport over the platform `room` capability (ENGINE).
// - Tolerates room === null (solo): everything becomes a no-op loopback.
// - Chunks payloads over ~3.6 KiB, reassembles on receipt.
// - Drops our own echoes (msg.sameTab) — the caller already acted locally.
import { asciiJSON, randomId } from '../core/util.js';

const MAX = 3600;        // bytes of a single emit we allow before chunking
const CHUNK = 1700;      // chars of ASCII JSON per chunk (worst case doubles when re-escaped)

export function createTransport(room) {
  const handlers = new Map();   // topic → Set(fn)
  const subs = new Map();       // topic → unsubscribe from room
  const partial = new Map();    // chunk id → {n, parts, t}
  const stats = { sent: 0, recv: 0, dropped: 0, bytesOut: 0, errors: 0 };

  function dispatch(topic, data, msg) {
    const set = handlers.get(topic);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data, msg); } catch (e) { console.error(`[net] handler for ${topic} threw`, e); }
    }
  }
  function onRoomMsg(topic, msg) {
    if (!msg || msg.sameTab) return;
    stats.recv++;
    const d = msg.data;
    if (d && typeof d === 'object' && d.__ck) {
      const { id, i, n } = d.__ck;
      let p = partial.get(id);
      if (!p) { p = { n, parts: new Array(n), got: 0, t: Date.now() }; partial.set(id, p); }
      if (p.parts[i] == null) { p.parts[i] = d.s; p.got++; }
      if (p.got === p.n) {
        partial.delete(id);
        let val;
        try { val = JSON.parse(p.parts.join('')); } catch (e) { stats.errors++; return; }
        dispatch(topic, val, msg);
      }
      // GC stale partials
      if (partial.size > 8) { const now = Date.now(); for (const [k, v] of partial) if (now - v.t > 15000) partial.delete(k); }
      return;
    }
    dispatch(topic, d, msg);
  }
  function ensureSub(topic) {
    if (!room || subs.has(topic)) return;
    try {
      subs.set(topic, room.on(topic, (msg) => onRoomMsg(topic, msg), (e) => console.warn(`[net] room topic ${topic} error`, e)));
    } catch (e) { console.warn('[net] room.on failed', e); }
  }

  const t = {
    room, stats,
    get available() { return !!room; },
    connected() { try { return !!room && room.connected(); } catch { return false; } },
    on(topic, fn) {
      let set = handlers.get(topic);
      if (!set) handlers.set(topic, (set = new Set()));
      set.add(fn);
      ensureSub(topic);
      return () => set.delete(fn);
    },
    send(topic, data) {
      if (!room) return;
      let json;
      try { json = asciiJSON(data ?? null); } catch (e) { console.error('[net] unserialisable payload', topic, e); return; }
      const emit = (payload) => {
        stats.sent++;
        try {
          const p = room.emit(topic, payload);
          if (p && p.catch) p.catch((e) => { stats.errors++; if (e?.code !== 'upstream_error') console.warn(`[net] emit ${topic} rejected`, e?.code || e, e?.message || ''); });
        } catch (e) { stats.errors++; console.warn('[net] emit threw', e); }
      };
      stats.bytesOut += json.length;
      if (json.length <= MAX) { emit(data ?? null); return; }
      const id = randomId(6);
      const n = Math.ceil(json.length / CHUNK);
      for (let i = 0; i < n; i++) emit({ __ck: { id, i, n }, s: json.slice(i * CHUNK, (i + 1) * CHUNK) });
    },
    presence(patch) {
      if (!room) return;
      try {
        const p = room.presence(patch);
        if (p && p.catch) p.catch((e) => { stats.errors++; console.warn('[net] presence rejected', e?.code || e, e?.message || ''); });
      } catch (e) { console.warn('[net] presence threw', e); }
    },
    peers() { try { return room ? room.peers() : []; } catch { return []; } },
    onPeers(fn) { if (!room) return () => { }; try { return room.onPeers(fn, (e) => console.warn('[net] onPeers error', e)); } catch (e) { console.warn(e); return () => { }; } },
    onConnection(fn) { if (!room) return () => { }; try { return room.onConnection(fn, (e) => console.warn('[net] connection error', e)); } catch { return () => { }; } },
  };
  return t;
}
