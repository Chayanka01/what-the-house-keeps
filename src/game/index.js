// GAMEPLAY — createGame(G). Chapter scripts run on the HOST and present via G.fx on both phones.
// Shared progress lives in G.state (so a host take-over or a Continue resumes the current chapter).
// See docs/GAME.md.
import { makeHelpers, warnOnce, clamp, later } from './util.js';
import { CHECKPOINTS, CLOCK, PREREQ, GHOSTS, READABLES, MELODY as MELODY_FALLBACK } from './data.js';
import { createMourner } from './mourner.js';
import { createGhosts } from './ghosts.js';
import { createDirector } from './director.js';
import { createPuzzles } from './puzzles.js';
import { createTaken } from './taken.js';
import { CHAPTERS } from './chapters.js';
import { registerFx } from './fx.js';
import { createBot } from './bot.js';
import { createProps } from './props.js';
import { createDoorKeeper } from './doors.js';
import { createObjectives } from './objectives.js';

class Cancel extends Error { constructor() { super('cancelled'); this.cancel = true; } }

export default async function createGame(G) {
  const FAST = G.dev ? Math.max(1, Math.min(10, Number(new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('fast')) || 1)) : 1;
  const H = makeHelpers(G);
  const { V, toV } = H;
  let T = 0; // game clock (s), advanced in update
  let seed = 1;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  seed = (Date.now() % 2147483646) + 1;

  // ───────── script runner (host) ─────────
  let gen = 0;
  const waiters = new Set();
  function makeCtx(g) {
    const alive = () => g === gen;
    const check = () => { if (!alive()) throw new Cancel(); };
    return {
      alive, check,
      wait(sec) { check(); return new Promise((res, rej) => waiters.add({ g, t: T + sec, res, rej })); },
      until(pred, timeout = Infinity) { check(); return new Promise((res, rej) => waiters.add({ g, t: T + timeout, pred, res, rej })); },
    };
  }
  function runScript(fn, name) {
    gen++;
    const g = gen;
    for (const w of waiters) { waiters.delete(w); w.rej(new Cancel()); }
    const c = makeCtx(g);
    Promise.resolve().then(() => fn(c)).catch((e) => { if (!e?.cancel) console.error('[game] script', name, e); });
  }
  function stopScript() { gen++; for (const w of waiters) { waiters.delete(w); w.rej(new Cancel()); } }
  function tickWaiters() {
    for (const w of waiters) {
      if (w.g !== gen) { waiters.delete(w); w.rej(new Cancel()); continue; }
      let ok = false;
      if (w.pred) { try { ok = !!w.pred(); } catch (e) { ok = false; } }
      if (ok) { waiters.delete(w); w.res(true); }
      else if (T >= w.t) { waiters.delete(w); w.res(!w.pred); }
    }
  }

  // ───────── shared context S ─────────
  const S = {
    G, H, rand, warnOnce,
    time: () => T,
    local: { chapterStart: 0, mournerDist: Infinity, counting: false },
    isHost: () => (G.net?.isHost ? !!G.net.isHost() : true),
    st: (p) => G.state?.get?.(p),
    set: (p, v) => G.state?.set?.(p, v),
    chapter: () => G.state?.get?.('chapter') ?? 0,
    flag: (n) => !!G.state?.get?.('f.' + n),
    setFlag: (n, v = 1) => G.state?.set?.('f.' + n, v ? 1 : null),
    item: (n) => G.state?.get?.('items.' + n) || null,
    setItem: (n, role) => G.state?.set?.('items.' + n, role || null),
    fx: (name, data = {}, to = 'both') => {
      if (!G.fx) { warnOnce('nofx', 'G.fx missing'); return; }
      G.fx(name, data, { to });
    },
    say: (id, opts = {}) => {
      const pos = opts.pos ? toV(opts.pos) : undefined;
      const secs = H.audio.say(id, { pos, private: !!opts.private });
      const ln = G.story?.lines?.[id];
      // ENGINE's own 'say' fx shows the subtitle; when we call audio directly we show it here.
      if (ln && !opts.noSub) G.ui?.subtitle?.(H.text(ln.text), { ms: Math.max(1800, (secs || 1.5) * 1000 + 600), who: ln.who });
      return secs || 1.5;
    },
    isTaken: (role) => !!G.state?.get?.('taken.' + role),
    busy: () => !!G.state?.get?.('f.cutscene'),
    // dev/tests: ?fast=N shortens the idle stretches between beats (never the cutscenes or the counts)
    idle: (sec) => sec / FAST,
    melody: () => (Array.isArray(G.audio?.MELODY) && G.audio.MELODY.length ? G.audio.MELODY : MELODY_FALLBACK),
  };

  // players as the host sees them
  let remoteStillT = 0, remoteLastPos = null;
  S.players = () => {
    const out = [];
    const L = G.local;
    if (L?.role && L.pos) out.push({ role: L.role, pos: toV(L.pos), level: L.level, room: L.room || G.world?.roomAt?.(L.pos), flashOn: !!L.flashOn, still: !!L.still, state: L.state, bot: false, local: true });
    const R = G.remote;
    if (R && R.role && R.pos && R.connected !== false) {
      const p = toV(R.pos);
      out.push({ role: R.role, pos: p, level: R.level, room: R.room || G.world?.roomAt?.(p), flashOn: !!R.flashOn, still: remoteStillT > 1, state: R.state, bot: !!G.solo, local: false });
    }
    return out;
  };
  S.player = (role) => S.players().find((p) => p.role === role) || null;
  S.partnerPresent = () => !!(G.remote && G.remote.connected !== false);

  S.lightningLocal = (intensity = 1, near = false) => {
    try { G.world?.lightning?.(intensity); } catch (e) { /* */ }
    H.audio.thunder(near);
    ghosts.onLightning();
  };

  const game = {
    S,
    get chapter() { return S.chapter(); },
    jumpToChapter: (n) => jumpToChapter(n),
    debug: {},
  };

  // subsystems
  const mourner = createMourner(S); S.mourner = mourner;
  const ghosts = createGhosts(S); S.ghosts = ghosts;
  const director = createDirector(S); S.director = director;
  const taken = createTaken(S); S.taken = taken;
  const puzzles = createPuzzles(S); S.puzzles = puzzles;
  const bot = createBot(S); S.bot = bot;
  const props = createProps(S); S.props = props;
  const doorKeeper = createDoorKeeper(S); S.doors = doorKeeper;
  game.findPath = doorKeeper.findPath;   // ENGINE tap-to-walk + bot: closed doors open as you reach them
  game.passable = doorKeeper.passable;
  const objectives = createObjectives(S); S.objectives = objectives;
  S.onTake = (role, pos) => taken.take(role, pos);
  S.onMournerGone = () => {};
  S.mimic = () => taken.mimic();

  // ───────── chapter control (host) ─────────
  function teleportBoth(n) {
    let cp = CHECKPOINTS[n] || CHECKPOINTS[1];
    if (n === 2 && S.flag('splitDone')) cp = CHECKPOINTS[3];   // after the split: the hall
    S.fx('teleport', { anchor: cp.heir }, 'heir');
    S.fx('teleport', { anchor: cp.spouse }, 'spouse');
  }

  function startChapter(n, { fresh = true } = {}) {
    if (!S.isHost()) return;
    const prev = S.chapter();
    S.set('chapter', n);
    S.set('checkpoint', 'ch' + n);
    S.set('chStart', Date.now());
    mourner.despawn();
    if (fresh) {
      const [h, m, run] = CLOCK[n] || CLOCK[1];
      if (!S.flag('clockRuns') || n < 5) S.set('clock', [h, m, run ? 1 : 0]);
    }
    G.bus?.emit?.('game:checkpoint', { name: 'ch' + n, chapter: n });
    try { G.net?.save?.('ch' + n); } catch (e) { /* */ }
    S.chapterTick = null;
    const script = CHAPTERS[n];
    if (!script) { warnOnce('ch' + n, 'no chapter script', n); return; }
    runScript((c) => script(S, c, { fresh, prev }), 'ch' + n);
  }
  S.startChapter = startChapter;
  S.next = (n) => startChapter(n, { fresh: true });

  function initState() {
    const code = String(1000 + Math.floor(rand() * 8999)).padStart(4, '0');
    S.set('code', code);
    S.set('f', {});
    S.set('items', {});
    S.set('taken', {});
    S.set('ghosts', {});
    S.set('dir', { used: [] });
    S.set('stats', {});
    S.set('choice', {});
    S.set('power', 1);
    S.set('doors', {});
  }

  function jumpToChapter(n) {
    n = clamp(n | 0, 0, 5);
    if (!S.isHost()) { G.net?.intent?.('game.jump', { n }); return; }
    stopScript();
    if (!S.st('code')) initState();
    const pre = PREREQ[n] || {};
    const f = {};
    for (const k of Object.keys(pre)) f[k] = 1;
    S.set('f', f);
    S.set('taken', {});
    S.set('choice', {});
    S.set('power', n === 2 ? 0 : 1);
    S.set('items', n >= 4 ? { key: 'heir' } : {});
    if (n >= 3) S.set('doors.split_door', 'open');
    teleportBoth(n);
    S.fx('fade', { black: false, ms: 900 }, 'both'); // a cancelled script may have left the screen black
    S.fx('hint', { text: '' }, 'both');
    startChapter(n, { fresh: true });
  }

  function resume({ teleport = false } = {}) {
    // host take-over or Continue: restart the current chapter's script; it skips what flags say is done.
    if (!S.isHost()) return;
    const n = S.chapter();
    if (S.flag('ended')) return;
    S.set('f.cutscene', null); S.set('f.counting', null);
    S.set('crank.d', 0);
    if (teleport) { S.set('taken', {}); teleportBoth(n); }   // Continue: both at the chapter's checkpoint
    S.fx('fade', { black: false, ms: 900 }, 'both');
    startChapter(n, { fresh: false });
  }

  // ───────── world sync (every phone, from shared state) ─────────
  const applied = {};
  function applyOnce(key, val, fn) {
    const k = JSON.stringify(val);
    if (applied[key] === k) return;
    applied[key] = k;
    try { fn(val); } catch (e) { console.error('[game] apply', key, e); }
  }
  function syncWorld() {
    const w = G.world; if (!w) return;
    const st = G.state?.get?.() || {};
    const ch = st.chapter ?? 0;
    const role = G.local.role;
    applyOnce('chapter', ch, () => { w.setChapter?.(ch); S.local.chapterStart = T; ghosts.refresh(); });
    applyOnce('power', !!st.power, (on) => { w.setPower?.(on); G.audio?.setPower?.(on); });
    if (Array.isArray(st.weather)) applyOnce('weather', st.weather, ([rain, mist]) => { w.setRain?.(rain); w.setMist?.(mist); G.audio?.setWeather?.({ rain, wind: rain * 0.7 }); });
    if (Array.isArray(st.clock)) applyOnce('clock', st.clock, ([h, m, run]) => { w.setClockHands?.(h, m); w.setClockRunning?.(!!run); });
    const doors = st.doors || {};
    for (const id of Object.keys(doors)) applyOnce('door:' + id, doors[id], (s) => { const d = w.doors?.get?.(id); if (d) d.set(s, { animate: true }); else warnOnce('door:' + id, 'door missing', id); });
    // room / prop variants (WORLD VARIANTS in src/world/layout.js; 'split' = each role sees its own version)
    const f = st.f || {}, it = st.items || {};
    const v = (set, val) => applyOnce('var:' + set, val, (x) => w.setRoomVariant?.(set, x));
    v('nursery', ch >= 3 ? 'split' : 'default');
    v('floorboard', f.boardUp ? 'open' : 'closed');
    v('locked_room', f.lockedOpen ? 'split' : 'closed');
    v('photos', 'split');
    v('hall_coat', ch >= 2 ? 'gone' : 'present');
    v('safe', f.safeOpen ? 'open' : 'closed');
    v('fuse', f.fuseIn ? 'board' : it.fuse === 'dw' ? 'dumbwaiter' : it.fuse ? 'carried' : 'safe');
    v('dumbwaiter', f.fuseDown ? 'bottom' : 'top');
    v('pendulum', f.pendulumIn ? 'clock' : it.pendulum || f.pendulum ? 'carried' : 'water');
    v('warnings', 'shown');
    puzzles.syncInteractables(st);
    taken.sync(st);
  }

  // ───────── input routing ─────────
  G.bus?.on?.('interact', (e) => {
    if (!e || !e.id) return;
    const by = e.by || (e.remote ? G.remote?.role : G.local.role);
    if (e.local || (!e.remote && by === G.local.role)) puzzles.localInteract(e.id);
    if (S.isHost()) puzzles.hostInteract(e.id, by, e);
  });
  G.bus?.on?.('step', (e) => {
    if (!e?.run) return;
    if (S.isHost()) mourner.noise(e.pos, 11);
    else noiseIntent(e.pos, 11);
  });
  let noiseT = 0;
  function noiseIntent(pos, r) {
    if (T - noiseT < 0.8) return; noiseT = T;
    G.net?.intent?.('game.noise', { p: H.arr(toV(pos)), r });
  }
  S.noise = (pos, r) => { if (S.isHost()) mourner.noise(pos, r); else noiseIntent(pos, r); };
  G.net?.onIntent?.('game.noise', (d) => { if (d?.p) mourner.noise(d.p, d.r || 11); });
  G.net?.onIntent?.('game.jump', (d) => jumpToChapter(d?.n ?? 0));

  registerFx(S);

  // ───────── lifecycle ─────────
  let started = false;
  // ENGINE places the players and creates the solo bot in its own game:start handler, which runs after
  // ours — so the actual start happens on the next update.
  let pendingStart = null;
  G.bus?.on?.('game:start', (e) => { pendingStart = e || { mode: 'new' }; });
  function doStart(e) {
    started = true;
    try { props.ensure(); } catch (e) { console.error('[game] props', e); }
    ghosts.spawnAll();
    syncWorld();
    if (e?.mode === 'rejoin' || e?.mode === 'continue') { try { restoreLocal(e); } catch (err) { console.error('[game] restore', err); } }
    if (!S.isHost()) return;
    if (e?.mode === 'new' || S.st('chapter') == null || !S.st('code')) {
      initState();
      const startAt = Number(new URLSearchParams(location.search).get('chapter'));
      if (Number.isFinite(startAt) && startAt > 0) jumpToChapter(startAt);
      else { teleportBoth(0); startChapter(0, { fresh: true }); }
    } else resume({ teleport: e?.mode === 'continue' });
  }
  // this phone after a reload (rejoin) or a Continue: put back what only lived on the phone
  function restoreLocal(e) {
    const st = G.state?.get?.() || {};
    const me = G.local.role;
    if (st.f?.ended && st.ending) { later(() => G.fxHandlers?.final?.({ id: st.ending }, { local: true }), 800); return; }
    if (st.taken?.[me]) {
      const pocket = st.taken[me].pocket || 'pocket_ch2';
      if (!String(G.local.room || '').startsWith('pocket')) G.player?.teleport?.(pocket);
      G.local.state = 'pocket';
      G.ui?.setHint?.(H.text(G.story?.hints?.taken_pocket || '', { partner: H.nameOf(H.partnerRole(me)) }));
    }
    if (st.choice?.open && !st.choice[me] && !st.ending) later(() => G.fxHandlers?.choice?.({}, { local: true }), 1200);
    later(() => objectives.reassert(), 3000);
  }
  // the partner's phone went away (reload, sleep): never leave their crank held or their count hanging
  G.bus?.on?.('net:partner', (e) => {
    if (!S.isHost() || e?.connected !== false) return;
    const pr = H.partnerRole(G.local.role);
    if (S.st('crank.by') === pr && S.st('crank.d')) S.set('crank.d', 0);
  });
  G.bus?.on?.('net:host', (e) => { if (e?.isHost && started) resume(); else if (!e?.isHost) stopScript(); });
  G.bus?.on?.('state:change', () => { dirty = true; });
  let dirty = true;

  // remote "still" tracking for the host
  function trackRemote(dt) {
    const R = G.remote;
    if (!R?.pos) return;
    const p = toV(R.pos);
    if (remoteLastPos && p.distanceTo(remoteLastPos) > 0.05) remoteStillT = 0; else remoteStillT += dt;
    if (R.moving) remoteStillT = 0;
    remoteLastPos = p;
  }

  const qs = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  // dev: ?ts=N scales the whole engine (G.timeScale, dt arrives scaled); legacy ?gspeed=N scales only the game
  const gspeed = G.dev ? Math.max(0.1, Math.min(10, Number(qs.get('gspeed')) || 1)) : 1;
  game.update = (dt) => {
    dt = Math.min(dt || 0.016, ((G.timeScale || 1) > 1 ? 0.25 : 0.1) * (G.timeScale || 1)) * gspeed;   // same cap as ENGINE's loop
    T += dt;
    if (pendingStart) { const e = pendingStart; pendingStart = null; doStart(e); }
    if (!started) return;
    if (dirty) { dirty = false; syncWorld(); }
    if (S.isHost()) {
      tickWaiters();
      trackRemote(dt);
      if (S.chapterTick) { try { S.chapterTick(dt); } catch (e) { console.error('[game] tick', e); S.chapterTick = null; } }
      mourner.hostUpdate(dt);
      director.hostUpdate(dt);
      taken.hostUpdate(dt);
      bot.hostUpdate(dt);
    }
    mourner.clientUpdate(dt);
    ghosts.update(dt);
    director.clientUpdate(dt);
    puzzles.clientUpdate(dt);
    taken.clientUpdate(dt);
    props.clientUpdate(dt);
    doorKeeper.update(dt);
    objectives.update(dt);
    safetyNet(dt);
  };
  // state is the truth; fx are cues. If a cue never arrived (dropped, phone asleep), derive it from state.
  let netT = 0, choiceSeenT = -1, endSeenT = -1;
  function safetyNet(dt) {
    netT += dt; if (netT < 1) return; netT = 0;
    const st = G.state?.get?.() || {}, me = G.local.role;
    if (!me) return;
    if (st.choice?.open && !st.choice[me] && !st.ending && !S.local.choiceUI) {
      if (choiceSeenT < 0) choiceSeenT = T;
      else if (T - choiceSeenT > 6) { choiceSeenT = -1; console.info('[game] safety net: choice'); G.fxHandlers?.choice?.({}, { local: true }); }
    } else choiceSeenT = -1;
    if (st.ending && st.f?.ended && !S.local.finalRun) {
      if (endSeenT < 0) endSeenT = T;
      else if (T - endSeenT > 6) { endSeenT = -1; console.info('[game] safety net: ending'); G.fxHandlers?.final?.({ id: st.ending }, { local: true }); }
    } else endSeenT = -1;
  }

  // dev hooks for tests
  game.debug = {
    S, mourner, ghosts, puzzles, taken, director, bot,
    state: () => G.state?.all?.(),
    flags: () => G.state?.get?.('f'),
    notice: (id, role) => ghosts.debugNotice(id, role),
    noticeAll: (role) => Object.keys(GHOSTS).forEach((id) => ghosts.debugNotice(id, role)),
    take: (role) => taken.take(role || G.local.role, toV(G.local.pos)),
    spawnMourner: (anchor = 'mourner_main_a') => mourner.spawn({ anchor, patrol: ['mourner_main_a', 'mourner_main_b', 'mourner_main_c'] }),
    readables: READABLES,
  };
  game.started = () => started;
  game.dispose = () => { stopScript(); mourner.dispose(); };

  if (G.dev) window.__wthkGame = game;
  return game;
}
