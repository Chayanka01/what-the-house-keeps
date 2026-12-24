// Net (ENGINE): lobby presence, pairing, host election + take-over, shared state sync, intents,
// fx broadcast, rejoin after reload, db saves. Works with room === null and/or db === null.
// See docs/ENGINE.md "Net".
import { createTransport } from './transport.js';
import { createStore } from './state.js';
import { createSaves } from './saves.js';
import { session, local, randomId, withTimeout } from '../core/util.js';
import { transportMode } from './mode.js';

const POSE_HZ = 15;
const SNAPSHOT_MS = 5000;
const PATCH_MIN_MS = 80;
const GONE_GRACE_MS = 2500;   // partner absent this long → 'gone' (host take-over)

export function createNet(G) {
  const { bus } = G;
  let pid = session.get('wthk.pid');
  if (!pid) { pid = randomId(10); session.set('wthk.pid', pid); }
  const born = Date.now();
  G.local.id = pid;

  const store = createStore(bus);
  const saves = createSaves(G);

  // ---------------------------------------------------------------- local presence model
  const lastName = local.get('wthk.name', '') || '';
  const me = {
    app: 'wthk', v: 1, pid, born,
    // a reload in the lobby keeps the role this tab picked (the clash rule still applies)
    name: lastName, role: session.get('wthk.role')?.r || null, gender: local.get('wthk.gender', 'm') || 'm', roleT: session.get('wthk.role')?.t || 0,
    ready: false, pick: null, pickT: 0,
    phase: 'lobby', sid: null, mate: null, solo: false,
    host: false, term: 0, srev: 0,
    pose: null, flash: false, st: 'normal', anim: 'idle', room: null,
    ack: null,   // [partner page epoch, highest contiguous reliable seq received from it]
  };
  let tr = createTransport(null);
  let roomState = 'connecting';    // connecting | online | none
  let isHost = false;
  let rev = 0;
  let partnerPid = null;
  let partnerPeer = null;          // last presence info of partner
  let partnerConnected = false;
  let lastPartnerTerm = 0;
  let pendingPatch = new Map();
  let patchTimer = null, lastPatchAt = 0;
  let lastSnapshotAt = 0, lastHiAt = 0, lastHiReplyAt = 0;
  let countdown = null;            // {t0, ms}
  let presenceDirty = true, lastPresenceAt = 0, lastPresenceJSON = '';
  const topicHandlers = new Map();
  const intentHandlers = new Map();
  const remoteBuf = [];            // [{t, pose:[...]}]
  let rejoinTried = false;
  let partnerMissingSince = 0, gameStartedAt = 0, nobodySince = 0;
  let orphan = null;

  // ---------------------------------------------------------------- helpers
  const peersRaw = () => tr.peers();
  function info(p) {
    const s = p.presence || {};
    return {
      peer: p.peer, pid: s.pid, name: String(s.name || '').slice(0, 24), role: s.role === 'heir' || s.role === 'spouse' ? s.role : null,
      gender: s.gender === 'f' ? 'f' : 'm', roleT: +s.roleT || 0, ready: !!s.ready, pick: s.pick || null, pickT: +s.pickT || 0,
      phase: s.phase || 'lobby', sid: s.sid || null, mate: s.mate || null, solo: !!s.solo,
      host: !!s.host, term: +s.term || 0, srev: +s.srev || 0, born: +s.born || 0,
      pose: Array.isArray(s.pose) ? s.pose : null, flash: !!s.flash, st: s.st || 'normal', anim: s.anim || 'idle', room: s.room || null,
      ack: Array.isArray(s.ack) ? s.ack : null,
      updatedAt: p.updatedAt || 0,
    };
  }
  // presence of a page with our own pid: either a duplicated tab (alive: its presence keeps changing) or
  // the ghost of this tab before a reload that the platform has not dropped yet (never changes again).
  const selfSeen = new Map();   // peer → {t: updatedAt when first seen, at: when first seen}
  function others() {
    const byPid = new Map();
    for (const p of peersRaw()) {
      if (p.sameTab) continue;
      if (!p.presence || p.presence.app !== 'wthk') continue;
      const i = info(p);
      if (!i.pid) continue;
      if (i.pid === pid) {
        // the younger page re-rolls, but only once the older copy shows it is alive (its presence changed
        // after we first saw it); a reload's lingering ghost must not cost us our session (rejoin)
        if (born > i.born) {
          const s = selfSeen.get(p.peer);
          if (!s) selfSeen.set(p.peer, { t: i.updatedAt });
          else if (i.updatedAt !== s.t) { selfSeen.clear(); regenPid(); }
        }
        continue;
      }
      // the same pid twice (a reloaded partner + its old page's ghost): keep the newest page
      const ex = byPid.get(i.pid);
      if (!ex || i.born > ex.born || (i.born === ex.born && i.updatedAt > ex.updatedAt)) byPid.set(i.pid, i);
    }
    return [...byPid.values()];
  }
  function regenPid() {
    pid = randomId(10); session.set('wthk.pid', pid); session.del('wthk.sess');
    me.pid = pid; G.local.id = pid; presenceDirty = true;
    console.warn('[net] duplicate pid detected; re-rolled');
  }
  function findPartner(list = others()) {
    if (G.solo) return null;
    const want = me.role ? (me.role === 'heir' ? 'spouse' : 'heir') : null;
    let cands;
    if (G.started) cands = list.filter((p) => p.sid === G.sid && p.phase === 'game' && (!want || p.role === want));
    else cands = list.filter((p) => !p.solo && p.phase === 'lobby' && (!want || !p.role || p.role === want));
    if (partnerPid) { const same = cands.find((p) => p.pid === partnerPid); if (same) return same; }
    cands.sort((a, b) => b.updatedAt - a.updatedAt);
    return cands[0] || null;
  }
  function pushPresence(force) {
    if (!tr.available) return;
    const now = performance.now();
    if (!force && now - lastPresenceAt < 1000 / POSE_HZ) return;
    const j = JSON.stringify(me);
    if (j === lastPresenceJSON) return;
    lastPresenceAt = now; lastPresenceJSON = j; presenceDirty = false;
    tr.presence({ ...me });
  }
  function setMe(patch) { Object.assign(me, patch); presenceDirty = true; pushPresence(true); }
  function emitLobby() { bus.emit('lobby:update', net.lobby.view()); }

  // ---------------------------------------------------------------- topics
  function bindTopic(topic) {
    tr.on(topic, (data, msg) => {
      const set = topicHandlers.get(topic);
      if (set) for (const fn of [...set]) { try { fn(data, msg); } catch (e) { console.error(`[net] ${topic} handler`, e); } }
    });
  }
  function onTopic(topic, fn) {
    let set = topicHandlers.get(topic);
    if (!set) { topicHandlers.set(topic, (set = new Set())); bindTopic(topic); }
    set.add(fn);
    return () => set.delete(fn);
  }
  const fromPartner = (d) => d && typeof d === 'object' && G.started && d.from === partnerPid && d.sid === G.sid;

  // ---------------------------------------------------------------- reliable fx + intents
  // Room emits can drop. fx (host → partner) and intents (partner → host) carry a per-page sequence
  // number `q` + page epoch `ep`; the receiver acks the highest contiguous q in its presence (presence is
  // coalesced but always converges), the sender re-emits what is not acked (≤ RESEND_GIVEUP_MS), and the
  // receiver runs them once, in order (a dropped "fade to black" must not land after its "fade in").
  // `lo` = the oldest q the sender may still resend: anything below it will never come, so don't wait.
  const RESEND_MS = 1200, RESEND_GIVEUP_MS = 15000, RESEND_PER_S = 4;
  const EP = born % 1e9;
  let outSeq = 0;
  const outbox = [];                 // [{q, topic, m, t0, ts}]
  let resendBudget = RESEND_PER_S, resendT = 0;
  const inbox = { from: null, ep: null, upTo: 0, held: new Map() };
  const relLo = () => (outbox.length ? outbox[0].q : outSeq + 1);
  function relSend(topic, data) {
    if (G.solo || !tr.available) { tr.send(topic, data); return; }
    const q = ++outSeq, now = performance.now();
    const m = { ...data, q, ep: EP, lo: 0 };
    const e = { q, topic, m, t0: now, ts: now };
    outbox.push(e);
    if (outbox.length > 120) outbox.shift();
    m.lo = relLo();
    tr.send(topic, m);
  }
  let ackRtt = 400;   // ms, smoothed time until an ack shows up in the partner's presence
  function relAcked(ack) {
    if (!Array.isArray(ack) || ack[0] !== EP) return;
    const now = performance.now();
    while (outbox.length && outbox[0].q <= ack[1]) {
      const e = outbox.shift();
      if (e.ts === e.t0) ackRtt += (Math.min(5000, now - e.t0) - ackRtt) * 0.2;   // only first sends
    }
  }
  function relResend(dt) {
    resendT += dt;
    if (resendT >= 1) { resendT = 0; resendBudget = RESEND_PER_S; }
    if (!outbox.length || !partnerConnected) return;
    const now = performance.now();
    while (outbox.length && now - outbox[0].t0 > RESEND_GIVEUP_MS) {
      const e = outbox.shift();
      console.warn(`[net] gave up resending ${e.topic} #${e.q} (${e.m.name || e.m.t || ''})`);
    }
    for (const e of outbox) {
      if (resendBudget <= 0) break;
      if (now - e.ts < Math.min(4000, Math.max(RESEND_MS, ackRtt * 2.2))) continue;
      e.ts = now; resendBudget--;
      e.m.lo = relLo();
      tr.stats.resent = (tr.stats.resent || 0) + 1;
      tr.send(e.topic, e.m);
    }
  }
  function relReset() { outbox.length = 0; inbox.from = null; inbox.ep = null; inbox.upTo = 0; inbox.held.clear(); }
  // → run(d) once per message, in order
  function relRecv(d, run) {
    if (typeof d.q !== 'number') { run(d); return; }
    if (inbox.from !== d.from || inbox.ep !== d.ep) {   // a new partner page
      inbox.from = d.from; inbox.ep = d.ep; inbox.upTo = 0; inbox.held.clear();
    }
    const lo = (+d.lo || 1) - 1;
    if (d.q <= inbox.upTo || inbox.held.has(d.q)) { tr.stats.dupes = (tr.stats.dupes || 0) + 1; return; }
    inbox.held.set(d.q, { d, run });
    const drain = (limit) => {
      for (const q of [...inbox.held.keys()].sort((a, b) => a - b)) {
        if (q > limit) break;
        const h = inbox.held.get(q); inbox.held.delete(q);
        if (q > inbox.upTo) inbox.upTo = q;
        try { h.run(h.d); } catch (e) { console.error('[net] reliable handler', e); }
      }
    };
    if (lo > inbox.upTo) drain(lo);            // the sender gave those up: run what we have below lo
    if (lo > inbox.upTo) inbox.upTo = lo;
    while (inbox.held.has(inbox.upTo + 1)) drain(inbox.upTo + 1);
    const ack = [inbox.ep, inbox.upTo];
    if (!me.ack || me.ack[0] !== ack[0] || me.ack[1] !== ack[1]) { me.ack = ack; presenceDirty = true; }
  }

  // ---------------------------------------------------------------- state sync
  function hostSet(path, value) {
    if (!store.apply(path, value)) return;
    if (G.solo || !tr.available) { rev++; me.srev = rev; return; }
    // coalesce: newest write moves to the end; a parent write supersedes pending children
    for (const k of [...pendingPatch.keys()]) if (k.startsWith(path + '.')) pendingPatch.delete(k);
    pendingPatch.delete(path);
    pendingPatch.set(path, value === undefined ? null : value);
    schedulePatch();
  }
  function schedulePatch() {
    if (patchTimer) return;
    const wait = Math.max(0, PATCH_MIN_MS - (performance.now() - lastPatchAt));
    patchTimer = setTimeout(flushPatch, wait);
  }
  function flushPatch() {
    patchTimer = null;
    if (!pendingPatch.size) return;
    if (!isHost) { pendingPatch.clear(); return; }
    const ch = [...pendingPatch.entries()].map(([p, v]) => [p, v]);
    pendingPatch.clear();
    const base = rev; rev++; me.srev = rev; presenceDirty = true;
    lastPatchAt = performance.now();
    if (partnerPid) tr.send('st', { k: 'p', from: pid, sid: G.sid, term: me.term, base, rev, ch });
  }
  function sendSnapshot(reason) {
    if (!isHost || !G.started || G.solo) return;
    if (pendingPatch.size) { clearTimeout(patchTimer); patchTimer = null; flushPatch(); }
    lastSnapshotAt = performance.now();
    tr.send('st', { k: 'f', from: pid, sid: G.sid, term: me.term, rev, s: store.get(), why: reason, names: G.names, genders: G.genders });
  }
  function requestSnapshot(why) {
    const now = performance.now();
    if (now - lastHiAt < 700) return;
    lastHiAt = now;
    tr.send('hi', { from: pid, sid: G.sid, rev, why });
  }
  function onSt(d) {
    if (!fromPartner(d)) return;
    if (isHost) {
      if (d.term > me.term) { demote('newer host term'); }
      else return;
    }
    if (d.term < me.term) return;
    if (d.term > me.term) { me.term = d.term; presenceDirty = true; if (d.k !== 'f') { requestSnapshot('term'); return; } }
    if (d.k === 'f') {
      if (d.rev < rev && d.term === lastAppliedTerm) return;
      if (d.names) Object.assign(G.names, d.names);
      if (d.genders) Object.assign(G.genders, d.genders);
      store.replace(d.s || {});
      rev = d.rev; lastAppliedTerm = d.term; me.srev = rev; presenceDirty = true;
    } else if (d.k === 'p') {
      if (d.base === rev) {
        for (const [p, v] of d.ch || []) store.apply(p, v);
        rev = d.rev; me.srev = rev; presenceDirty = true;
      } else if (d.rev > rev) requestSnapshot('gap');
    }
  }
  let lastAppliedTerm = 0;

  // ---------------------------------------------------------------- host election
  function becomeHost(why) {
    if (isHost) return;
    isHost = true;
    me.term = Math.max(me.term, lastPartnerTerm) + 1;
    lastAppliedTerm = me.term;
    setMe({ host: true, term: me.term });
    console.info(`[net] I am host now (term ${me.term}, ${why})`);
    bus.emit('net:host', { isHost: true, term: me.term, why });
    if (G.started) sendSnapshot('takeover');
  }
  function demote(why) {
    if (!isHost) return;
    isHost = false;
    setMe({ host: false });
    console.info(`[net] no longer host (${why})`);
    bus.emit('net:host', { isHost: false, term: me.term, why });
    requestSnapshot('demoted');
  }
  // a beats b? (term, then state rev, then the Heir)
  const beats = (a, b) => a.term !== b.term ? a.term > b.term : a.srev !== b.srev ? a.srev > b.srev : (a.role === 'heir') !== (b.role === 'heir') ? a.role === 'heir' : String(a.pid) < String(b.pid);

  function evaluate() {
    const list = others();
    const p = findPartner(list);
    const prevPartner = partnerPeer;
    partnerPeer = p;
    if (G.started) {
      if (G.solo) { if (!isHost) becomeHost('solo'); return; }
      // presence can lag behind messages (e.g. the start message beats the host's phase:'game'
      // presence), so a partner must be missing for a grace period before we act on it.
      const now = performance.now();
      if (p) partnerMissingSince = 0;
      else if (!partnerMissingSince) partnerMissingSince = now;
      const grace = now - gameStartedAt < 6000 ? 5000 : GONE_GRACE_MS;
      if (!p && partnerMissingSince && now - partnerMissingSince < grace && (partnerConnected || now - gameStartedAt < 6000)) return;
      const nowConnected = !!p;
      if (p) { partnerPid = p.pid; lastPartnerTerm = Math.max(lastPartnerTerm, p.term); relAcked(p.ack); }
      if (nowConnected !== partnerConnected) {
        partnerConnected = nowConnected;
        if (!nowConnected) remoteBuf.length = 0;
        updateRemoteMeta(p);
        bus.emit('net:partner', { connected: nowConnected, remote: G.remote });
        if (nowConnected && isHost) { setMe({ mate: p.pid }); sendSnapshot('partner-joined'); }
      }
      const online = tr.available && tr.connected();
      if (!p) { if (!isHost && (online || !tr.available)) becomeHost('partner gone'); return; }
      updateRemoteMeta(p);
      if (isHost && p.host) { if (beats(p, me)) demote('split-brain: partner wins'); }
      else if (!isHost && !p.host && beats(me, p)) {
        // presence lags messages: a partner that just took over (and sent us its state) can still show
        // host:false with an older term. Only claim the host role if that stays so for a while.
        const fresh = p.term >= me.term;
        if (!nobodySince) nobodySince = now;
        if (now - nobodySince > (fresh ? 2000 : 6000)) { nobodySince = 0; becomeHost('nobody was host'); }
      } else nobodySince = 0;
      return;
    }
    // ---- lobby
    if (p) partnerPid = p.pid;
    // role clash: the earlier pick keeps the role
    if (me.role) {
      const clash = list.find((o) => !o.solo && o.phase === 'lobby' && o.role === me.role);
      if (clash && (clash.roleT < me.roleT || (clash.roleT === me.roleT && clash.pid < pid))) {
        const r = me.role;
        setMe({ role: null, ready: false, pick: null });
        bus.emit('lobby:clash', { role: r, by: clash.name });
      }
    }
    const shouldHost = me.role === 'heir' && me.pick !== 'rejoin';
    if (shouldHost !== isHost) { isHost = shouldHost; setMe({ host: shouldHost, term: shouldHost ? 1 : 0 }); }
    // the rejoin path: a running game with our session id is out there
    tryRejoin(list);
    // a running game whose host is alone (its partner's page is gone for good, e.g. the tab was killed
    // and lost sessionStorage): the lobby offers to step into the missing role
    orphan = null;
    if (!G.solo) {
      const h = list.find((o) => o.phase === 'game' && o.host && !o.solo && o.sid && o.role
        && !list.some((x) => x.pid === o.mate && x.phase === 'game' && x.sid === o.sid));
      if (h) orphan = { sid: h.sid, role: h.role === 'heir' ? 'spouse' : 'heir', name: h.name, pid: h.pid };
    }
    // a host in-game that names us as mate while we are in the lobby (start message dropped)
    if (!G.started && me.ready && me.role) {
      // …or the running game we are trying to (re)join (our hi/start may have been dropped)
      const sid = me.pick === 'rejoin' ? session.get('wthk.sess')?.sid : null;
      const h = list.find((o) => o.phase === 'game' && o.host && (o.mate === pid || (sid && o.sid === sid && o.role !== me.role)));
      if (h && performance.now() - lastHiAt > 1500) { lastHiAt = performance.now(); tr.send('hi', { from: pid, join: true, sid: h.sid, role: me.role }); }
    }
    // host side: both ready → countdown → start
    if (isHost && me.ready && p && p.ready && p.role === 'spouse' && me.role === 'heir') {
      if (!countdown) { countdown = { t0: performance.now(), ms: 3000, mate: p.pid }; emitLobby(); }
    } else if (countdown) { countdown = null; emitLobby(); }
    if (prevPartner?.pid !== p?.pid || JSON.stringify(prevPartner) !== JSON.stringify(p)) emitLobby();
  }

  function tryRejoin(list) {
    if (rejoinTried || G.started) return;
    const sess = session.get('wthk.sess');
    if (!sess || !sess.sid) { rejoinTried = true; return; }
    const host = list.find((o) => o.sid === sess.sid && o.phase === 'game' && o.role && o.role !== sess.role);
    if (!host) {
      // keep looking while we sit in the lobby (a slow phone can take a while to see the partner's
      // presence); stop once the player readies up for something else themselves
      if (me.ready && me.pick !== 'rejoin') rejoinTried = true;
      return;
    }
    rejoinTried = true;
    console.info('[net] rejoining running game', sess.sid);
    Object.assign(G.names, sess.names || {}); Object.assign(G.genders, sess.genders || {});
    setMe({ name: sess.name || me.name, role: sess.role, gender: sess.gender || me.gender, ready: true, pick: 'rejoin', pickT: Date.now(), roleT: 1 });
    partnerPid = host.pid;
    tr.send('hi', { from: pid, join: true, sid: sess.sid, role: sess.role });
    bus.emit('lobby:rejoining', { sid: sess.sid });
  }

  // ---------------------------------------------------------------- start / join
  function newState(mode, save) {
    if (mode === 'continue' && save?.state) return JSON.parse(JSON.stringify(save.state));
    return { chapter: 0, checkpoint: 'start' };
  }
  function startAsHost(mode) {
    const p = partnerPeer;
    const save = saves.current;
    if (mode === 'continue' && !save?.state) mode = 'new';
    const sid = randomId(8);
    G.names = { heir: me.role === 'heir' ? me.name : p?.name || '', spouse: me.role === 'spouse' ? me.name : p?.name || '' };
    G.genders = { heir: me.role === 'heir' ? me.gender : p?.gender || 'm', spouse: me.role === 'spouse' ? me.gender : p?.gender || 'f' };
    store.replace(newState(mode, save));
    rev = Math.max(1, (save?.rev || 0) + 1);
    isHost = true;
    me.term = Math.max(me.term, 1);
    lastAppliedTerm = me.term;
    if (p && !G.solo) partnerPid = p.pid;
    setMe({ phase: 'game', sid, host: true, term: me.term, mate: G.solo ? null : p?.pid || null, srev: rev });
    if (p && !G.solo) sendStart(mode);
    beginGame(mode, sid, save);
    if (mode === 'new' || mode === 'continue') saves.write(store.get(), rev, 'start').catch(() => { });
  }
  function sendStart(mode, toPid) {
    tr.send('ctl', {
      t: 'start', from: pid, to: toPid || partnerPid, sid: G.sid || me.sid, mode, term: me.term, rev,
      names: G.names, genders: G.genders, s: store.get(),
    });
  }
  function onCtl(d, msg) {
    if (!d || typeof d !== 'object' || d.from === pid) return;
    if (d.t === 'start' && d.to === pid) {
      if (G.started && G.sid === d.sid) {   // duplicate / resend: treat as snapshot
        if (d.term >= me.term) { store.replace(d.s || {}); rev = d.rev; me.term = d.term; lastAppliedTerm = d.term; }
        return;
      }
      if (G.started) return;
      if (!me.role) return;
      partnerPid = d.from;
      Object.assign(G.names, d.names || {}); Object.assign(G.genders, d.genders || {});
      store.replace(d.s || {});
      rev = d.rev; me.term = d.term; lastAppliedTerm = d.term; isHost = false;
      setMe({ phase: 'game', sid: d.sid, host: false, term: d.term, mate: d.from, srev: rev });
      const mode = me.pick === 'rejoin' ? 'rejoin' : d.mode;
      beginGame(mode, d.sid, null);
    }
  }
  function onHi(d) {
    if (!d || typeof d !== 'object' || d.from === pid) return;
    if (!G.started || G.solo) return;
    const now = performance.now();
    if (d.join) {
      // a page (re)joining our session: must be the partner role, our sid
      if (d.sid !== G.sid) return;
      if (d.role === me.role) return;
      // our partner's page asks to rejoin, so its old page (the host) is gone even if its presence lingers
      if (!isHost) { if (d.from !== partnerPid) return; becomeHost('partner page reloaded'); }
      if (now - lastHiReplyAt < 300) return;
      lastHiReplyAt = now;
      partnerPid = d.from;
      outbox.length = 0;
      setMe({ mate: d.from });
      sendStart('rejoin', d.from);
      return;
    }
    if (!isHost) return;
    if (d.from !== partnerPid || d.sid !== G.sid) return;
    if (now - lastHiReplyAt < 300) return;
    lastHiReplyAt = now;
    sendSnapshot('hi');
  }
  function beginGame(mode, sid, save) {
    G.sid = sid; G.started = true; countdown = null;
    relReset();
    gameStartedAt = performance.now(); partnerMissingSince = 0;
    G.local.role = me.role; G.local.name = me.name; G.local.gender = me.gender;
    session.set('wthk.sess', { sid, role: me.role, name: me.name, gender: me.gender, names: G.names, genders: G.genders, pose: session.get('wthk.sess')?.sid === sid ? session.get('wthk.sess').pose : null });
    partnerConnected = false;
    evaluate();
    console.info(`[net] game start (${mode}) as ${me.role}, host=${isHost}, sid ${sid}`);
    bus.emit('game:start', { mode, save, isHost, sid, solo: !!G.solo });
  }

  // ---------------------------------------------------------------- intents & fx
  function onIn(d) {
    if (!fromPartner(d)) return;
    relRecv(d, runIntent);
  }
  function runIntent(d) {
    if (!isHost) return;
    const set = intentHandlers.get(d.t);
    const meta = { role: d.role, pid: d.from };
    if (set) for (const fn of [...set]) { try { fn(d.d, meta); } catch (e) { console.error(`[net] intent ${d.t}`, e); } }
  }
  function onFxMsg(d) {
    if (!fromPartner(d)) return;
    relRecv(d, (d) => G._runFx(d.name, d.data, { from: d.role, to: d.to, name: d.name, local: false }));
  }

  // ---------------------------------------------------------------- remote player
  function updateRemoteMeta(p) {
    if (!p) { if (G.remote) G.remote.connected = false; return; }
    const THREE = G.THREE;
    if (!G.remote || G.remote.id !== p.pid) {
      G.remote = {
        id: p.pid, role: p.role, name: p.name, gender: p.gender,
        pos: new THREE.Vector3(), yaw: 0, pitch: 0, level: 'main', room: null,
        flashOn: false, moving: false, state: 'normal', connected: true, anim: 'idle', speed: 0, bot: false,
      };
      remoteBuf.length = 0;
    }
    const r = G.remote;
    r.role = p.role; r.name = p.name; r.gender = p.gender; r.connected = true;
    r.flashOn = p.flash; r.state = p.st; r.anim = p.anim;
    if (p.pose) {
      const last = remoteBuf[remoteBuf.length - 1];
      if (!last || last.pose.join() !== p.pose.join()) {
        remoteBuf.push({ t: performance.now(), pose: p.pose });
        if (remoteBuf.length > 30) remoteBuf.shift();
        if (remoteBuf.length === 1) applyPose(r, p.pose, p.pose, 0);
      }
    }
  }
  function applyPose(r, a, b, k) {
    r.pos.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    let dy = b[3] - a[3];
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    r.yaw = a[3] + dy * k; r.pitch = a[4] + (b[4] - a[4]) * k;
    r.level = (k < 0.5 ? a[5] : b[5]) || 'main';
  }
  const tmpPrev = { x: 0, z: 0 };
  function updateRemote(dt) {
    const r = G.remote;
    if (!r || r.bot || !remoteBuf.length) return;
    const renderT = performance.now() - 140;
    tmpPrev.x = r.pos.x; tmpPrev.z = r.pos.z;
    let i = remoteBuf.length - 1;
    while (i > 0 && remoteBuf[i - 1].t > renderT) i--;
    if (i === 0 || remoteBuf.length === 1) applyPose(r, remoteBuf[0].pose, remoteBuf[0].pose, 0);
    else {
      const a = remoteBuf[i - 1], b = remoteBuf[i];
      const k = Math.min(1, Math.max(0, (renderT - a.t) / Math.max(1, b.t - a.t)));
      applyPose(r, a.pose, b.pose, renderT > b.t ? 1 : k);
    }
    // keep only what we still need
    while (remoteBuf.length > 2 && remoteBuf[1].t < renderT - 200) remoteBuf.shift();
    const d = Math.hypot(r.pos.x - tmpPrev.x, r.pos.z - tmpPrev.z);
    r.speed = dt > 0 ? r.speed + (d / dt - r.speed) * Math.min(1, dt * 8) : 0;
    r.moving = r.speed > 0.25;
  }

  // ---------------------------------------------------------------- public API
  const net = {
    get pid() { return pid; },
    isHost: () => isHost || !!G.solo || (G.started && !tr.available),
    send(topic, data) { tr.send(topic, data); },
    on(topic, fn) { return onTopic(topic, fn); },
    intent(type, data) {
      if (net.isHost()) {
        const set = intentHandlers.get(type);
        if (set) for (const fn of [...set]) { try { fn(data, { role: G.local.role, pid, local: true }); } catch (e) { console.error(e); } }
        return;
      }
      relSend('in', { from: pid, sid: G.sid, role: G.local.role, t: type, d: data });
    },
    onIntent(type, fn) {
      let set = intentHandlers.get(type);
      if (!set) intentHandlers.set(type, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
    sendFx(name, data, to) {
      if (!G.started || G.solo || !partnerPid) return;
      relSend('fx', { from: pid, sid: G.sid, role: G.local.role, name, data, to });
    },
    save: (checkpoint) => (net.isHost() && G.started ? saves.write(store.get(), rev, checkpoint) : Promise.resolve(false)),
    get saves() { return saves; },
    get peers() { return others(); },
    get partner() { return partnerPeer; },
    get status() {
      return {
        room: tr.available, roomState, db: saves.available, connected: tr.connected(), partner: partnerConnected,
        pid, term: me.term, rev, isHost: net.isHost(), sid: G.sid, stats: { ...tr.stats, ackRtt: Math.round(ackRtt), unacked: outbox.length },
      };
    },
    update(dt) {
      // local pose → presence (≤15 Hz, only when changed)
      if (G.started) {
        const L = G.local, r2 = (v) => Math.round(v * 100) / 100;
        const pose = [r2(L.pos.x), r2(L.pos.y), r2(L.pos.z), r2(L.yaw), r2(L.pitch), L.level || 'main'];
        if (!me.pose || me.pose.join() !== pose.join()) { me.pose = pose; presenceDirty = true; }
        const anim = L.state === 'hidden' ? 'crouch' : L.moving ? (L.speed > 2 ? 'run' : 'walk') : 'idle';
        if (me.flash !== !!L.flashOn || me.st !== L.state || me.anim !== anim || me.room !== L.room) {
          me.flash = !!L.flashOn; me.st = L.state; me.anim = anim; me.room = L.room || null; presenceDirty = true;
        }
        updateRemote(dt);
        relResend(dt);
        // a dropped last patch: the host's presence says it is ahead of us → ask for a snapshot
        if (!isHost && partnerConnected && partnerPeer?.host && partnerPeer.srev > rev && partnerPeer.term >= me.term) {
          behindT += dt;
          if (behindT > 1.5) { behindT = 0; requestSnapshot('behind'); }
        } else behindT = 0;
        if (isHost && partnerConnected && performance.now() - lastSnapshotAt > SNAPSHOT_MS) sendSnapshot('periodic');
        saves.tick(dt, store, rev);
        sessTimer -= dt;
        if (sessTimer <= 0) {
          sessTimer = 1;
          const s = session.get('wthk.sess');
          if (s && s.sid === G.sid) { s.pose = { pos: [L.pos.x, L.pos.y, L.pos.z], yaw: L.yaw, level: L.level }; s.names = G.names; s.genders = G.genders; session.set('wthk.sess', s); }
        }
      }
      if (presenceDirty) pushPresence(false);
      // countdown
      if (countdown && performance.now() - countdown.t0 >= countdown.ms) {
        const p = partnerPeer;
        countdown = null;
        if (isHost && p && p.ready && p.pid && !G.started) {
          const mine = me.pickT >= (p.pickT || 0) ? me.pick : p.pick;
          startAsHost(mine === 'continue' ? 'continue' : 'new');
        }
      }
      evalTimer -= dt;
      if (evalTimer <= 0) { evalTimer = 1; evaluate(); }
    },
    // ---- lobby controls (UI calls these)
    lobby: {
      setName(n) { n = String(n || '').trim().slice(0, 20); local.set('wthk.name', n); setMe({ name: n }); emitLobby(); },
      setRole(r) {
        if (r !== 'heir' && r !== 'spouse') r = null;
        const taken = others().find((o) => !o.solo && o.phase === 'lobby' && o.role === r);
        if (r && taken) { bus.emit('lobby:clash', { role: r, by: taken.name }); return false; }
        setMe({ role: r, roleT: Date.now(), ready: false, pick: null });
        session.set('wthk.role', r ? { r, t: me.roleT } : null);
        evaluate(); emitLobby(); return true;
      },
      setGender(g) { g = g === 'f' ? 'f' : 'm'; local.set('wthk.gender', g); setMe({ gender: g }); emitLobby(); },
      setReady(pick) {
        if (!me.role) return false;
        if (!pick) { setMe({ ready: false, pick: null }); evaluate(); emitLobby(); return true; }
        setMe({ ready: true, pick, pickT: Date.now() });
        evaluate(); emitLobby(); return true;
      },
      startSolo(pick = 'new') {
        G.solo = true;
        if (!me.role) me.role = 'heir';
        const other = me.role === 'heir' ? 'spouse' : 'heir';
        setMe({ solo: true, ready: true, pick });
        partnerPeer = { pid: 'bot', name: other === 'heir' ? 'Moyna' : 'Partner', role: other, gender: other === 'heir' ? 'm' : 'f' };
        startAsHost(pick === 'continue' ? 'continue' : 'new');
        partnerPeer = null;
      },
      // step into a running game whose other player is gone (see orphan above)
      joinRunning() {
        const o = orphan;
        if (!o || G.started) return false;
        session.set('wthk.sess', { sid: o.sid, role: o.role, name: me.name, gender: me.gender, names: {}, genders: {} });
        rejoinTried = false;
        tryRejoin(others());
        emitLobby();
        return true;
      },
      view() {
        const list = others();
        return {
          me: { ...me }, peers: list, partner: partnerPeer, isHost, roomState, running: orphan,
          save: saves.summary(), countdown: countdown ? Math.max(0, countdown.ms - (performance.now() - countdown.t0)) : null,
        };
      },
    },
  };

  // state API on G
  G.state = {
    get: (path) => store.get(path),
    set(path, value) {
      if (net.isHost()) hostSet(path, value);
      else relSend('in', { from: pid, sid: G.sid, role: G.local.role, t: 'set', d: { path, v: value === undefined ? null : value } });
    },
    on: (path, fn) => store.on(path, fn),
    all: () => store.all(),
    get rev() { return rev; },
    _store: store,
  };

  // built-in intents
  net.onIntent('set', (d) => { if (d && typeof d.path === 'string') hostSet(d.path, d.v); });
  net.onIntent('interact', (d, meta) => { if (d && d.id) bus.emit('interact', { id: d.id, by: d.by || meta.role, remote: true }); });

  onTopic('st', onSt);
  onTopic('ctl', onCtl);
  onTopic('hi', onHi);
  onTopic('in', onIn);
  onTopic('fx', onFxMsg);

  bus.on('game:checkpoint', (d) => { if (net.isHost()) { if (d?.name) hostSet('checkpoint', d.name); net.save(d?.name); } });

  let evalTimer = 0, sessTimer = 1, behindT = 0;

  // ---------------------------------------------------------------- connect (never blocks boot)
  // HOSTING: inside the Claude artifact → platform room + db; elsewhere (standalone site) → PeerJS + localStorage
  // (src/net/hosting.js) behind the same room/db surface. net.mode = 'room' | 'peer'; net.pairing (peer only).
  net.mode = transportMode();
  const hosting = net.mode === 'peer' ? import('./hosting.js').then((m) => m.createHosting()) : null;
  if (hosting) hosting.then((h) => { net.pairing = h.room.pairing; h.room.pairing.onChange((s) => { bus.emit('net:pairing', s); emitLobby(); }); bus.emit('net:pairing', h.room.pairing.state); }).catch((e) => console.error('[net] standalone backend failed', e));
  net.ready = (async () => {
    let room = null;
    try {
      if (hosting) room = (await hosting).room;
      else if (window.claude && typeof window.claude.use === 'function') room = await withTimeout(window.claude.use('room'), 70000, 'room');
    } catch (e) { console.warn('[net] room unavailable:', e.message || e); }
    if (!room) { roomState = 'none'; emitLobby(); return; }
    tr = createTransport(room);
    for (const topic of topicHandlers.keys()) bindTopic(topic);
    roomState = 'online';
    tr.onPeers(() => { evaluate(); });
    tr.onConnection((c) => { if (c) { lastPresenceJSON = ''; presenceDirty = true; pushPresence(true); } emitLobby(); });
    presenceDirty = true; pushPresence(true);
    emitLobby();
  })();
  saves.init(hosting ? hosting.then((h) => h.db) : undefined).then(() => emitLobby());

  return net;
}
