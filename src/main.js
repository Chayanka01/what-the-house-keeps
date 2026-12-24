// Bootstrap (ENGINE): renderer → story → world → chars → audio → ui → net → game → lobby.
// Every module import falls back to its stub so the engine always boots. See docs/ENGINE.md.
import * as THREE from 'three';
import { createG } from './core/game.js';
import { createPlayer } from './core/player.js';
import { createInput } from './core/input.js';
import { createBot } from './core/bot.js';
import { flag, session, params, anchorYaw } from './core/util.js';

const loader = window.__loader || { set() { }, done() { }, error() { } };
const STAGES = [['core', 0.06], ['story', 0.04], ['world', 0.46], ['chars', 0.14], ['audio', 0.18], ['ui', 0.04], ['net', 0.02], ['game', 0.04], ['warm', 0.02]];
const W = Object.fromEntries(STAGES);
const done = new Set();
let stage = 'core', stageP = 0, shown = 0;
const TEXT = {
  core: 'Opening the gate…', story: 'Finding the letters…', world: 'Walking up the drive…', chars: 'Someone is already inside…',
  audio: 'Listening to the rain…', ui: 'Lighting the lamps…', net: 'Looking for the other phone…', game: 'The clock is ticking…', warm: 'Almost there…',
};
function progress() {
  let p = 0;
  for (const [s, w] of STAGES) p += done.has(s) ? w : s === stage ? w * Math.min(1, stageP) : 0;
  shown = Math.max(shown, p);
  loader.set(shown, TEXT[stage]);
}
function begin(s) { stage = s; stageP = 0; progress(); }
function finish(s) { done.add(s); stageP = 0; progress(); }

const FORCE_STUB = new Set((params.get('stubs') || '').split(',').filter(Boolean));
// G.modules[name] = 'real' | 'stub:forced' | 'stub:missing' (index.js not shipped yet) |
//                   'stub:broken' (index.js exists but it or one of its imports fails) | 'stub:failed' (factory threw)
const MODULES = {};
async function exists(url) {
  try { const r = await fetch(new URL(url, import.meta.url), { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch { return false; }
}
async function importModule(name, real, stub) {
  if (FORCE_STUB.has(name) || FORCE_STUB.has('all')) { MODULES[name] = 'stub:forced'; return { mod: await import(stub), stub: true }; }
  try {
    const m = await import(real);
    MODULES[name] = 'real';
    return { mod: m, stub: false };
  } catch (e) {
    const msg = String(e?.message || e);
    // A 404 on the module itself is normal while modules are being built; anything else is a real bug.
    if (/Failed to fetch|error loading|Importing a module script failed/i.test(msg) && !(await exists(real))) {
      MODULES[name] = 'stub:missing';
      console.info(`[engine] ${name}: ${real} not shipped; using stub`);
    } else {
      MODULES[name] = 'stub:broken';
      console.error(`[engine] ${name}: ${real} failed to import (a file it imports may be missing or have a syntax error); using stub:`, e);
    }
    return { mod: await import(stub), stub: true };
  }
}
async function createModule(G, name, real, stub) {
  begin(name);
  const { mod, stub: isStub } = await importModule(name, real, stub);
  const factory = mod.default || mod[`create${name[0].toUpperCase()}${name.slice(1)}`];
  try {
    if (typeof factory !== 'function') throw new Error(`${real} has no default export factory`);
    const inst = await factory(G);
    if (!inst) throw new Error('factory returned nothing');
    finish(name);
    return inst;
  } catch (e) {
    if (isStub) throw e;
    console.error(`[engine] ${name} fell back to stub:`, e);
    MODULES[name] = 'stub:failed';
    G.failed = G.failed || {}; G.failed[name] = String(e?.stack || e);
    const s = await import(stub);
    const inst = await s.default(G);
    finish(name);
    return inst;
  }
}

async function boot() {
  if (window.__WTHK_SHIM && !(window.claude && window.claude.__shim)) {
    try { await import('../dev/claude-shim.js'); } catch (e) { console.warn('[engine] shim failed', e); }
  }
  begin('core');
  // PERF: fetch every module graph now, in parallel, instead of one stage after another (each stage's import used
  // to start only after the previous stage was built: a round-trip waterfall on 4G). Errors surface later where
  // the stage imports its module (stub fallback unchanged).
  for (const [n, u] of [['world', './world/index.js'], ['story', './story/index.js'], ['chars', './chars/index.js'], ['audio', './audio/index.js'], ['ui', './ui/index.js'], ['net', './net/net.js'], ['game', './game/index.js']]) {
    if (!FORCE_STUB.has(n) && !FORCE_STUB.has('all')) import(u).catch(() => { });
  }
  const canvas = document.getElementById('gl');
  const G = createG({ canvas });
  window.__game = G;
  globalThis.__wthkTimeScale = G.timeScale || 1;
  G.THREE = THREE;
  G.modules = MODULES;
  // load-progress plumbing
  G.bus.on('load:progress', (d) => { if (!d) return; if (!d.stage || d.stage === stage) { stageP = Math.max(stageP, +d.p || 0); progress(); } });
  THREE.DefaultLoadingManager.onProgress = (url, n, total) => { if (total > 0) { stageP = Math.max(stageP, n / total); progress(); } };

  // sizing
  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const s = G.quality.pixelRatio;
    G.renderer.setPixelRatio(s);
    G.renderer.setSize(w, h, true);
    const buf = G.renderer.getDrawingBufferSize(new THREE.Vector2());
    G.composer.setSize(buf.x, buf.y);
    G.camera.aspect = w / h;
    G.camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);
  G.bus.on('quality:change', resize);
  finish('core');

  // story
  begin('story');
  try { if (FORCE_STUB.has('story')) throw new Error('forced'); G.story = (await import('./story/index.js')).default; if (!G.story) throw new Error('empty'); MODULES.story = 'real'; }
  catch (e) {
    MODULES.story = FORCE_STUB.has('story') ? 'stub:forced' : 'stub:broken';
    (MODULES.story === 'stub:broken' ? console.error : console.info)('[engine] story: using stub (' + (e.message || e) + ')');
    G.story = (await import('./core/story-stub.js')).default;
  }
  finish('story');

  G.world = await createModule(G, 'world', './world/index.js', './world/stub.js');
  freezeStatic(G);
  G.chars = await createModule(G, 'chars', './chars/index.js', './chars/stub.js');
  G.audio = await createModule(G, 'audio', './audio/index.js', './audio/stub.js');

  begin('ui');
  const { createUI } = await import('./ui/index.js');
  G.ui = createUI(G);
  finish('ui');

  begin('net');
  const { createNet } = await import('./net/net.js');
  G.net = createNet(G);
  finish('net');
  // HOSTING: standalone site (not inside the Claude artifact) → phone pairing screen, Add-to-Home-screen helper,
  // full screen + landscape on the first tap (docs/HOSTING.md)
  if (G.net.mode === 'peer') {
    try {
      const [{ createInstall }, { createPairUI }] = await Promise.all([import('./ui/install.js'), import('./ui/pair.js')]);
      G.install = createInstall(G, G.ui);
      G.pairUI = createPairUI(G, G.ui, { install: G.install });
    } catch (e) { console.error('[engine] standalone UI failed', e); }
  }

  G.player = createPlayer(G);
  G.input = createInput(G, canvas);
  G.game = await createModule(G, 'game', './game/index.js', './game/stub.js');
  if (G.dev) { const { createDebug } = await import('./core/debug.js'); G.debug = createDebug(G); }

  // lobby camera: a slow drift on the drive, looking at the house
  const lobbyCam = makeLobbyCam(G);
  G.cam.override = lobbyCam;

  // game start wiring
  G.bus.on('game:start', ({ mode }) => {
    if (G.cam.override === lobbyCam) G.cam.override = null;
    const L = G.local;
    try { G.world.setLocalRole?.(L.role); } catch (e) { console.warn(e); }
    try { G.world.setChapter?.(G.state.get('chapter') ?? 0); } catch (e) { console.warn(e); }
    const sess = session.get('wthk.sess');
    const ch = G.state.get('chapter') ?? 0;
    if (mode === 'rejoin' && sess?.pose?.pos) G.player.teleport(sess.pose.pos, { yaw: sess.pose.yaw, level: sess.pose.level });
    else if (!G.player.teleport(ch === 0 ? `spawn_drive_${L.role}` : `spawn_hall_${L.role}`)) G.player.teleport(`spawn_hall_${L.role}`);
    if (G.solo) {
      G.bot = createBot(G, G.otherRole());
      G.bus.emit('net:partner', { connected: true, remote: G.remote, bot: true });
    }
    G.ui.showHUD(true);
    G.flashlight.set(!!L.flashOn, { silent: true, force: true });
  });
  // Play again (end screen): back to the lobby, not back into the finished game
  G.bus.on('game:again', () => { try { session.del('wthk.sess'); } catch { } location.reload(); });
  G.state.on('chapter', (n) => { try { G.world.setChapter?.(n ?? 0); } catch (e) { console.warn(e); } });

  // warm up shaders so the first frame in the house doesn't hitch (PERF: see precompile below)
  // PERF: the whole scene is compiled behind the loader against the HDR target (with KHR_parallel_shader_compile
  // this waits on driver threads, not the main thread). Figures/props that appear later (partner avatar at the
  // start, chapter figures, CHARS' off-scene scare figures) are compiled in the background a couple of programs per
  // frame: once the lobby is up, shortly after the game starts, and after each chapter change.
  begin('warm');
  lobbyCam(G.camera, 0);
  G.precompile = (o) => precompile(G, o);
  const bg = createBackgroundCompile(G);
  G.precompileBackground = bg.start;
  const pc = await precompile(G, { timeout: 8000 });
  // PERF: draw one frame behind the loader. A mesh's first draw uploads its geometry and sets up its render state
  // (WORLD also draws its one-off moon shadow pass with every group visible in its first update: 1.5-2.5 s on a
  // throttled phone CPU). Done here, the lobby is live the moment it shows instead of frozen for seconds.
  const tw = performance.now();
  try { G.world?.update?.(0.016); lobbyCam(G.camera, 0); G.camera.updateMatrixWorld(); G.composer.render(G.scene, G.camera, 0); } catch (e) { console.warn('[engine] warm frame', e); }
  if (G.dev) console.info(`[engine] warm frame ${(performance.now() - tw) | 0} ms, ${G.renderer.info.render.calls} calls; precompile ${pc.ms | 0} ms`);
  finish('warm');
  G.onUpdate(bg.update);
  G.bus.on('engine:ready', () => bg.start(1500));
  G.bus.on('game:start', () => bg.start(1200));
  G.state.on('chapter', () => bg.start(1500));

  startLoop(G);
  G.bus.emit('engine:ready', {});
  loader.done();
  if (flag('solo')) G.net.lobby.startSolo(params.get('solo') === 'continue' ? 'continue' : 'new');
  else G.ui.lobby.show();
  console.info(`[engine] ready: tier ${G.quality.tier} (${G.quality.gpu}), hdr ${G.composer.hdr}, ${pc.programs} programs warmed in ${pc.ms | 0} ms, modules ${JSON.stringify(MODULES)}`);
}

// PERF: the scene root and WORLD's merged room groups never move. Without this, the scene's own matrix update
// forces a world-matrix multiply for every object every frame (incl. ~60 bones per hidden ghost); with it, only
// objects that move (matrixAutoUpdate) recompute, and hidden figures can opt out (matrixWorldAutoUpdate).
function freezeStatic(G) {
  try {
    const S = G.scene;
    S.updateMatrixWorld(true);
    S.matrixAutoUpdate = false;
    const W = G.world;
    if (W?.root?.parent) W.root.matrixAutoUpdate = false;
    for (const g of W?.debug?.groupInfo?.values?.() || []) if (g.group) g.group.matrixAutoUpdate = false;
  } catch (e) { console.warn('[engine] freezeStatic', e); }
}

// PERF: three.js draws a transparent DoubleSide material in two passes and flips material.side with
// needsUpdate each time, which re-derives the shader parameters 3x per object per frame (and doubles the draws).
// Single pass looks the same for additive glows/beams and for thin gauze. Swept at precompile and every few s.
function singlePassTransparent(G) {
  G.scene.traverse((o) => {
    const ms = o.material; if (!ms) return;
    for (const m of Array.isArray(ms) ? ms : [ms]) if (m.transparent && m.side === 2 && !m.forceSinglePass) m.forceSinglePass = true;
  });
}

// PERF: background shader compile, a few objects per frame. Chunks = WORLD's room groups, each other top-level
// scene object, and figures CHARS built but has not added. A frame stops after it submitted 2 new programs (without
// KHR_parallel_shader_compile the next frame waits for them) or spent ~3 ms. Chunks already compiled are skipped
// unless a new pass is started (chapter change: materials/variants may have changed).
function createBackgroundCompile(G) {
  const R = G.renderer;
  let queue = [], timer = 0, done = new WeakSet(), passStart = 0, passPrograms = 0;
  const texQ = [], texSeen = new WeakSet();
  // compile(chunk, cam, scene) adds the chunk's own lights to the scene's: a chunk holding a light would be compiled
  // for the wrong light count, so those are left to the full pass / first draw
  const hasLight = (o) => { let l = false; o.traverse((c) => { if (c.isLight) l = true; }); return l; };
  function chunks() {
    const out = [];
    const root = G.world?.root;
    const add = (o, target) => { if (!hasLight(o)) out.push([o, target]); };
    for (const c of G.scene.children) {
      if (c === root) for (const g of root.children) add(g, null);
      else if (c !== G.camera) add(c, null);
    }
    for (const a of G.chars?.list?.() || []) { const o = a?.object3d; if (o && !o.parent) add(o, G.scene); }
    return out;
  }
  return {
    start(delayMs = 0) {
      clearTimeout(timer);
      timer = setTimeout(() => { done = new WeakSet(); queue = chunks(); passStart = performance.now(); passPrograms = R.info.programs?.length || 0; }, delayMs);
    },
    update() {
      if (!queue.length && !texQ.length) return;
      const t0 = performance.now(), n0 = R.info.programs?.length || 0;
      const prevRT = R.getRenderTarget();
      try {
        R.setRenderTarget(G.composer?.sceneRT || null);
        while (queue.length) {
          const [o, target] = queue.shift();
          if (done.has(o) || (target === null && !o.parent)) continue;
          done.add(o);
          R.compile(o, G.camera, target || G.scene);
          // its textures are uploaded in the background too (a 1024² map + mips on first sight is a visible hitch)
          o.traverse((c) => { const ms = c.material; if (!ms) return; for (const m of Array.isArray(ms) ? ms : [ms]) for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.isRenderTargetTexture && !texSeen.has(t)) { texSeen.add(t); texQ.push(t); } } });
          if ((R.info.programs?.length || 0) - n0 >= 2 || performance.now() - t0 > 3) break;
        }
        for (let i = 0; i < 2 && texQ.length && performance.now() - t0 < 4; i++) { const t = texQ.shift(); if (t.image) R.initTexture(t); }
      } catch (e) { console.warn('[engine] background compile', e); queue = []; }
      finally { R.setRenderTarget(prevRT); }
      if (!queue.length && !texQ.length && passStart && G.dev) console.info(`[engine] background compile: +${(R.info.programs?.length || 0) - passPrograms} programs in ${(performance.now() - passStart) | 0} ms`);
    },
  };
}

// PERF: compile every material in the scene (hidden objects included) plus avatars that are built but not added
// yet (CHARS caches scare figures off-scene), against the HDR scene target. Programs compiled for the canvas
// (sRGB output) differ from the ones the real frame needs (linear HDR target), so the target must be bound.
// Waits for the driver (parallel compile where supported); resolves when ready or after `timeout`.
async function precompile(G, { timeout = 8000 } = {}) {
  const R = G.renderer, t0 = performance.now(), n0 = R.info.programs?.length || 0;
  const prevRT = R.getRenderTarget();
  const mats = new Set();
  try {
    singlePassTransparent(G);
    R.setRenderTarget(G.composer?.sceneRT || null);
    const go = (root, target) => { const s = R.compile(root, G.camera, target); if (s) for (const m of s) mats.add(m); };
    go(G.scene, null);
    for (const a of G.chars?.list?.() || []) {
      const o = a?.object3d;
      if (!o || o.parent) continue;   // in the scene: already covered
      go(o, G.scene);
    }
  } catch (e) { console.warn('[engine] precompile', e); }
  finally { R.setRenderTarget(prevRT); }
  // wait for the driver (KHR_parallel_shader_compile; without it isReady() is true at once). Own loop instead of
  // compileAsync: three's throws from a timer when a material is disposed before its program is ready.
  await new Promise((resolve) => {
    const check = () => {
      for (const m of mats) { let p = null; try { p = R.properties.get(m).currentProgram; } catch { } if (!p || !p.isReady || p.isReady()) mats.delete(m); }
      if (!mats.size || performance.now() - t0 > timeout) resolve(); else setTimeout(check, 16);
    };
    check();
  });
  const res = { programs: (R.info.programs?.length || 0) - n0, ms: performance.now() - t0 };
  if (G.dev) console.info(`[engine] precompile: +${res.programs} programs in ${res.ms | 0} ms`);
  return res;
}

function makeLobbyCam(G) {
  const a = G.world?.anchors?.get?.('spawn_drive_heir');
  const base = a ? a.pos.clone() : new THREE.Vector3(0, 0, 10);
  const yaw0 = a ? anchorYaw(a) : 0;
  let t = 0;
  return (cam, dt) => {
    t += dt;
    cam.position.set(base.x + Math.sin(t * 0.05) * 0.6, base.y + 1.55 + Math.sin(t * 0.3) * 0.02, base.z + 0.8);
    cam.rotation.set(0.02 + Math.sin(t * 0.07) * 0.02, yaw0 + Math.sin(t * 0.04) * 0.12, 0, 'YXZ');
  };
}

function startLoop(G) {
  const warned = new Set();
  const safe = (name, fn) => { try { fn(); } catch (e) { if (!warned.has(name)) { warned.add(name); console.error(`[engine] ${name}.update threw (further errors muted)`, e); } } };
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000);
    last = now;
    const ts = G.timeScale || 1;
    const dt = Math.min(real, ts > 1 ? 0.25 : 0.1) * ts;   // dev time scale: allow bigger steps (sub-stepped below)
    G.dt = dt; G.time += dt; G.frame++;
    G.quality.sample(real);
    // movement in ≤50 ms sub-steps so a dev time scale can't tunnel through walls
    const n = Math.max(1, Math.ceil(dt / 0.05)), sdt = dt / n;
    for (let i = 0; i < n; i++) {
      safe('player', () => G.player.update(sdt));
      if (G.bot) safe('bot', () => G.bot.update(sdt));
    }
    safe('world', () => G.world.update?.(dt));
    safe('chars', () => G.chars.update?.(dt));
    safe('audio', () => G.audio.update?.(dt));
    safe('game', () => G.game.update?.(dt));
    for (const fn of G._updates) safe('onUpdate', () => fn(dt, G));
    if (G.frame % 120 === 7) safe('perf', () => singlePassTransparent(G));
    safe('net', () => G.net.update(dt));
    if (G.debug) safe('debug', () => G.debug.update(dt));
    if (G.cam.override) safe('camera', () => G.cam.override(G.camera, dt));
    if (!(G.renderSkip > 1 && G.frame % G.renderSkip)) safe('render', () => G.composer.render(G.scene, G.camera, G.time));
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error('[engine] boot failed', e);
  loader.error(String(e?.message || e));
});
