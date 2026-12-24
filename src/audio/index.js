// AUDIO — runtime WebAudio engine for "What The House Keeps".
// Contract: docs/ARCH.md "AUDIO contract"; full API + sound names: docs/AUDIO.md.
// Sounds are offline-rendered sprites (audio/<group>.mp3, see ./manifest.js), decoded per chapter.
import { MANIFEST } from './manifest.js';

export const MELODY = [6, 8, 7, 3, 6, 5, 4, 3]; // music box tune as piano keys 1..8 (C D E F G A B C')

// ───────────────────────── room acoustics + ambience beds ─────────────────────────
// rt: reverb RT60 (s), br: brightness 0..1, wet: send level, pre: predelay (s)
// beds: [name, level, scale] — scale: 'rain' | 'wind' | 'power' | 'chorus' | null
const ROOMS = {
  drive: { rt: 0.9, br: 0.55, wet: 0.18, pre: 0.03, out: 1, beds: [['rain_exterior', 1, 'rain'], ['wind', 0.85, 'wind'], ['night_chorus', 0.6, 'chorus']] },
  courtyard: { rt: 1.1, br: 0.5, wet: 0.22, pre: 0.02, out: 1, beds: [['rain_exterior', 0.95, 'rain'], ['wind', 0.7, 'wind'], ['night_chorus', 0.5, 'chorus'], ['gutter_pour', 0.25, 'rain']] },
  verandah: { rt: 0.8, br: 0.5, wet: 0.2, pre: 0.01, out: 0.6, beds: [['rain_exterior', 0.75, 'rain'], ['rain_roof', 0.55, 'rain'], ['wind', 0.6, 'wind'], ['night_chorus', 0.35, 'chorus'], ['gutter_pour', 0.2, 'rain']] },
  passage: { rt: 0.9, br: 0.45, wet: 0.22, pre: 0.01, out: 0.6, beds: [['rain_exterior', 0.6, 'rain'], ['rain_roof', 0.6, 'rain'], ['wind', 0.45, 'wind'], ['tone_house', 0.4, null]] },
  hall: { rt: 1.7, br: 0.45, wet: 0.32, pre: 0.02, beds: [['tone_house', 1, null], ['rain_roof', 0.45, 'rain'], ['rain_window', 0.25, 'rain'], ['wind', 0.18, 'wind'], ['hum_power', 0.8, 'power']] },
  drawing_room: { rt: 1.2, br: 0.4, wet: 0.26, pre: 0.015, beds: [['tone_house', 0.9, null], ['rain_window', 0.5, 'rain'], ['rain_roof', 0.3, 'rain'], ['wind', 0.2, 'wind'], ['hum_power', 0.7, 'power']] },
  dining_room: { rt: 1.35, br: 0.42, wet: 0.28, pre: 0.015, beds: [['tone_house', 0.9, null], ['rain_window', 0.45, 'rain'], ['rain_roof', 0.3, 'rain'], ['wind', 0.18, 'wind'], ['hum_power', 0.7, 'power']] },
  study: { rt: 0.7, br: 0.35, wet: 0.2, pre: 0.008, beds: [['tone_house', 0.85, null], ['rain_window', 0.5, 'rain'], ['rain_roof', 0.25, 'rain'], ['hum_power', 0.7, 'power']] },
  master_bedroom: { rt: 0.6, br: 0.3, wet: 0.18, pre: 0.008, beds: [['tone_house', 0.8, null], ['rain_window', 0.55, 'rain'], ['rain_roof', 0.3, 'rain'], ['wind', 0.2, 'wind'], ['hum_power', 0.6, 'power']] },
  nursery: { rt: 0.65, br: 0.35, wet: 0.2, pre: 0.008, beds: [['tone_house', 0.8, null], ['rain_window', 0.6, 'rain'], ['rain_roof', 0.35, 'rain'], ['wind', 0.25, 'wind'], ['hum_power', 0.6, 'power']] },
  bathroom: { rt: 1.5, br: 0.7, wet: 0.35, pre: 0.005, beds: [['tone_house', 0.7, null], ['rain_window', 0.45, 'rain'], ['rain_roof', 0.35, 'rain'], ['drip_bucket', 0.0, null], ['hum_power', 0.6, 'power']] },
  kitchen: { rt: 0.95, br: 0.5, wet: 0.24, pre: 0.01, beds: [['tone_house', 0.7, null], ['rain_roof', 0.6, 'rain'], ['rain_window', 0.35, 'rain'], ['wind', 0.3, 'wind'], ['fire_crackle', 0.35, null], ['hum_power', 0.5, 'power']] },
  locked_room: { rt: 0.45, br: 0.25, wet: 0.14, pre: 0.005, beds: [['tone_house', 0.6, null], ['rain_roof', 0.2, 'rain'], ['tone_memory', 0.35, null]] },
  lower_hall: { rt: 1.9, br: 0.35, wet: 0.34, pre: 0.02, beds: [['tone_lower', 1, null], ['rain_roof', 0.12, 'rain'], ['hum_power', 0.6, 'power']] },
  godown: { rt: 1.2, br: 0.3, wet: 0.28, pre: 0.012, beds: [['tone_lower', 0.9, null], ['drip_bucket', 0.4, 'rain'], ['hum_power', 0.5, 'power']] },
  servants_rooms: { rt: 0.85, br: 0.3, wet: 0.22, pre: 0.01, beds: [['tone_lower', 0.85, null], ['rain_window', 0.3, 'rain'], ['hum_power', 0.5, 'power']] },
  generator_room: { rt: 1.3, br: 0.4, wet: 0.28, pre: 0.01, beds: [['tone_lower', 0.9, null], ['hum_power', 0.6, 'power']] },
  flood_room: { rt: 2.6, br: 0.45, wet: 0.42, pre: 0.025, beds: [['tone_flood', 1, null], ['tone_lower', 0.4, null], ['water_lap', 0.6, null], ['well_breath', 0.35, null], ['hum_power', 0.4, 'power']] },
  attic: { rt: 0.9, br: 0.65, wet: 0.24, pre: 0.006, beds: [['tone_attic', 1, null], ['rain_attic', 1, 'rain'], ['wind', 0.4, 'wind']] },
  memory: { rt: 3.2, br: 0.35, wet: 0.5, pre: 0.04, beds: [['tone_memory', 1, null]] },
  well_top: { rt: 3.0, br: 0.5, wet: 0.5, pre: 0.03, beds: [['well_breath', 1, null], ['water_lap', 0.4, null], ['rain_exterior', 0.25, 'rain']] },
  title: { rt: 0.9, br: 0.55, wet: 0.18, pre: 0.03, out: 1, beds: [['rain_exterior', 0.8, 'rain'], ['wind', 0.6, 'wind'], ['night_chorus', 0.35, 'chorus']] },
};
ROOMS.pocket_ch2 = ROOMS.memory; ROOMS.pocket_ch4 = ROOMS.memory;
ROOMS.pantry = { rt: 0.55, br: 0.35, wet: 0.16, pre: 0.006, beds: [['tone_house', 0.75, null], ['rain_roof', 0.35, 'rain'], ['hum_power', 0.5, 'power']] };
ROOMS.stair_hi = { rt: 1.8, br: 0.4, wet: 0.32, pre: 0.02, beds: [['tone_house', 0.7, null], ['tone_lower', 0.5, null], ['rain_roof', 0.3, 'rain'], ['hum_power', 0.5, 'power']] };
ROOMS.stair_lo = { rt: 1.8, br: 0.38, wet: 0.32, pre: 0.02, beds: [['tone_lower', 0.85, null], ['tone_house', 0.35, null], ['rain_roof', 0.15, 'rain'], ['hum_power', 0.5, 'power']] };
const DEFAULT_ROOM = ROOMS.hall;
const EXTERIOR = new Set(['drive', 'courtyard', 'title', 'well_top']);
const LEVEL_OF = (room, y) => {
  if (room && ROOMS[room]) { if (/^(lower_hall|godown|servants_rooms|generator_room|flood_room|stair_lo)$/.test(room)) return 'lower'; if (room === 'attic') return 'attic'; return 'main'; }
  return y < -0.15 ? 'lower' : y > 3.5 ? 'attic' : 'main';  // floors: lower -3.2 (ceiling -0.3), main 0 (ceiling 3.4), attic 3.6
};

// category → output bus
const CAT_BUS = { bed: 'amb', loop3d: 'sfx', sfx: 'sfx', step: 'sfx', mourner: 'sfx', body: 'sfx', weather: 'sfx', score: 'score', sting: 'music', music: 'music', vo: 'voice', ui: 'ui' };
const SCORE = [['score_low', 0.15, 0.35, 0.9], ['score_mid', 0.4, 0.6, 0.75], ['score_high', 0.7, 0.85, 0.6], ['score_pulse', 0.85, 0.97, 0.8]];
const MAX_VOICES = 40;
const NOOP = { stop() { }, setVolume() { }, setPos() { }, setRate() { }, playing: false, duration: 0 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const toXYZ = (p) => (!p ? null : Array.isArray(p) ? { x: +p[0] || 0, y: +p[1] || 0, z: +p[2] || 0 } : ('x' in p ? { x: p.x, y: p.y, z: p.z } : null));

export default async function createAudio(G = {}) {
  const S = { ...MANIFEST.sounds }, GR = { ...MANIFEST.groups }, ST = { ...(MANIFEST.streams || {}) };
  // looped streams (title music) are decoded and looped sample-accurately like sprites; the rest
  // (endings) play through a media element so they never sit in RAM.
  for (const [n, e] of Object.entries(ST)) {
    if (e.ls == null) continue;
    GR['st_' + n] = { f: e.f, ch: [99, 99], lag: 0, bytes: e.bytes };
    S[n] = { c: 'music', g: 'st_' + n, o: 0, d: e.d, ls: e.ls, le: e.le };
    delete ST[n];
  }
  const params = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('no WebAudio');
  let ctx;
  // Phones: run at 32 kHz — decoded sprites take 1/3 less RAM and nothing above 16 kHz survives a phone speaker.
  const wantSR = +params.get('audiosr') || (mobile ? 32000 : 0);
  try { ctx = wantSR ? new AC({ latencyHint: 'interactive', sampleRate: wantSR }) : new AC({ latencyHint: 'interactive' }); }
  catch { ctx = new AC(); }
  const now = () => ctx.currentTime;
  const FMAX = Math.min(20000, Math.floor(ctx.sampleRate / 2) - 1); // 'open' filter (phones run at 32 kHz)
  const warned = new Set();
  const warn = (k, ...m) => { if (!warned.has(k)) { warned.add(k); console.warn('[audio]', ...m); } };
  const lowTier = () => G.quality?.tier === 'low';

  // ───────── graph ─────────
  // sources → (3D chain) → buses{amb,sfx,voice,music} → world → muffle LP → master → limiter → out
  //                                                    ui (private) ───────────→ master
  // amb → duck.amb → world and score → duck.score → music: "silence as an instrument" (see updateDuck)
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4; limiter.knee.value = 2; limiter.ratio.value = 16; limiter.attack.value = 0.002; limiter.release.value = 0.18;
  // the compressor is not a brickwall (fast transients overshoot by ~1-3 dB), so a soft clipper after it
  // guarantees the output never reaches full scale: linear to -3 dBFS, then a tanh knee asymptotic to 0.99
  const clip = ctx.createWaveShaper();
  {
    const n = 4096, c = new Float32Array(n), k = 0.708, room = 0.99 - k;
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + room * Math.tanh((a - k) / room)); }
    clip.curve = c;
  }
  master.connect(limiter).connect(clip).connect(ctx.destination);
  const meter = ctx.createAnalyser(); meter.fftSize = 2048; clip.connect(meter);
  const preMeter = ctx.createAnalyser(); preMeter.fftSize = 2048; master.connect(preMeter);
  const world = ctx.createGain();
  const muffleLP = ctx.createBiquadFilter(); muffleLP.type = 'lowpass'; muffleLP.frequency.value = FMAX; muffleLP.Q.value = 0.5;
  const muffleGain = ctx.createGain();
  world.connect(muffleLP).connect(muffleGain).connect(master);
  const bus = {};
  const duck = { amb: ctx.createGain(), score: ctx.createGain() };
  for (const b of ['amb', 'sfx', 'voice', 'music']) { bus[b] = ctx.createGain(); bus[b].connect(b === 'amb' ? duck.amb : world); }
  duck.amb.connect(world);
  bus.score = ctx.createGain(); bus.score.connect(duck.score).connect(bus.music);
  bus.ui = ctx.createGain(); bus.ui.connect(master);
  // per-room reverb: two convolvers crossfaded on room change
  const revIn = ctx.createGain();
  const revs = [0, 1].map(() => { const c = ctx.createConvolver(); const g = ctx.createGain(); g.gain.value = 0; revIn.connect(c).connect(g).connect(world); return { c, g, key: '' }; });
  let revActive = 0;
  const vol = { master: 1, sfx: 1, voice: 1, music: 0.85, amb: 1 };
  const MIX = { amb: 0.55, sfx: 1, voice: 1.15, music: 0.7, ui: 0.9 };
  function applyVolumes(ms = 200) {
    const t = now(), tc = ms / 3000;
    master.gain.setTargetAtTime(vol.master, t, tc);
    for (const b of ['amb', 'sfx', 'voice', 'music']) bus[b].gain.setTargetAtTime(MIX[b] * (b === 'amb' ? vol.amb * vol.sfx : vol[b]), t, tc);
    bus.ui.gain.setTargetAtTime(MIX.ui * vol.sfx, t, tc);
  }
  vol.master = clamp(+(G.settings?.volume ?? 0.9), 0, 1);
  applyVolumes(0);

  function makeIR(r) {
    const sr = ctx.sampleRate, len = Math.floor(sr * Math.min(4, r.rt * 1.2 + 0.1)), pre = Math.floor(sr * r.pre);
    const buf = ctx.createBuffer(2, len + pre, sr);
    const k = 6.91 / r.rt;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0, seed = 1234567 + ch * 7919 + Math.floor(r.rt * 1000);
      const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // brightness falls over the tail (air + surface absorption)
        const a = clamp(r.br * Math.exp(-t * 2.2 / r.rt) * 0.9 + 0.04, 0.02, 0.95);
        lp += a * (rnd() - lp);
        d[pre + i] = lp * Math.exp(-k * t) * (t < 0.004 ? t / 0.004 : 1);
      }
      // a few early reflections
      for (let e = 0; e < 7; e++) {
        const at = pre + Math.floor(sr * (0.004 + 0.035 * Math.abs(rnd()) * (1 + r.rt / 2)));
        if (at < d.length) d[at] += (0.5 - e * 0.05) * (rnd() > 0 ? 1 : -1);
      }
      let m = 0; for (let i = 0; i < d.length; i++) m += d[i] * d[i];
      const n = 1 / Math.sqrt(m + 1e-9) * 0.6;
      for (let i = 0; i < d.length; i++) d[i] *= n;
    }
    return buf;
  }
  const irCache = new Map();
  function setReverb(key, ms = 1200) {
    const r = ROOMS[key] || DEFAULT_ROOM;
    const ck = r === DEFAULT_ROOM ? 'hall' : key;
    if (revs[revActive].key === ck) return;
    let ir = irCache.get(ck);
    if (!ir) { ir = makeIR(r); irCache.set(ck, ir); }
    const nxt = 1 - revActive, t = now();
    revs[nxt].g.gain.cancelScheduledValues(t); revs[nxt].g.gain.setValueAtTime(0, t);
    try { revs[nxt].c.buffer = ir; } catch (e) { warn('ir', e); }
    revs[nxt].key = ck;
    revs[nxt].g.gain.setTargetAtTime(1, t + 0.02, ms / 3000);
    revs[revActive].g.gain.setTargetAtTime(0, t, ms / 3000);
    revActive = nxt;
  }

  // ───────── loading ─────────
  const buffers = new Map();   // group → AudioBuffer
  const loading = new Map();   // group → Promise
  const lastUse = new Map();   // group → time
  const base = (() => { try { return new URL('../../', import.meta.url).href; } catch { return ''; } })();
  const prog = (p) => { try { G.bus?.emit?.('load:progress', { stage: 'audio', p }); } catch { } };

  async function fetchBytes(url, onp) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    const total = +res.headers.get('content-length') || 0;
    if (!res.body || !total || !onp) return await res.arrayBuffer();
    const reader = res.body.getReader(); const parts = []; let got = 0;
    for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onp(got / total); }
    const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out.buffer;
  }
  // PERF: one decode at a time (fetches still overlap). A decode holds the MP3, a float copy at the file's 48 kHz and
  // the resampled 32 kHz result at once: two big groups decoding together (core + weather at boot) briefly added
  // ~100 MB on top of the decoded bank.
  let decodeChain = Promise.resolve();
  function decode(ab) {
    const run = () => new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    const p = decodeChain.then(run, run);
    decodeChain = p.catch(() => { });
    return p;
  }
  function loadGroup(g, onp) {
    if (buffers.has(g)) return Promise.resolve(buffers.get(g));
    if (loading.has(g)) return loading.get(g);
    const gm = GR[g];
    if (!gm) return Promise.resolve(null);
    const p = (async () => {
      try {
        const ab = await fetchBytes(base + gm.f, onp);
        const buf = await decode(ab);
        buffers.set(g, buf); lastUse.set(g, now());
        flushPending(g);
        return buf;
      } catch (e) { warn('load:' + g, 'failed to load', g, e); return null; }
      finally { loading.delete(g); }
    })();
    loading.set(g, p);
    return p;
  }
  const groupsFor = (ch) => Object.keys(GR).filter((g) => ch >= GR[g].ch[0] && ch <= GR[g].ch[1]);
  let curChapter = -1;
  function preload(ch) {
    ch = Math.max(0, Math.floor(+ch || 0));
    if (ch === curChapter) return;
    curChapter = ch;
    const want = new Set([...groupsFor(ch), ...groupsFor(ch + 1)]);
    // load in manifest (priority) order, one at a time so decodes don't pile up
    (async () => { for (const g of Object.keys(GR)) if (want.has(g)) await loadGroup(g); })();
    // release groups that are neither needed now nor next (and not playing)
    for (const g of [...buffers.keys()]) {
      if (want.has(g) || (GR[g].ch[0] === 0 && GR[g].ch[1] >= 9)) continue;  // always-on groups stay
      let busy = false; for (const v of voices) if (v.group === g && v.alive) busy = true;
      if (!busy) buffers.delete(g);
    }
  }

  // one-shots requested before their group decoded: start when ready if < 0.4 s late (loops: always)
  const pending = [];
  function flushPending(g) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      if (S[p.name]?.g !== g) continue;
      pending.splice(i, 1);
      if (p.cancelled) continue;
      if (p.loop || now() - p.t < (p.tol || 0.4)) p.start();
    }
  }

  // ───────── listener + rooms ─────────
  const L = ctx.listener;
  const lp = { x: 0, y: 1.6, z: 0 };
  let listenerRoom = null, listenerLevel = 'main';
  function setParam(param, legacyFn, v, t) { if (param) param.setTargetAtTime(v, t, 0.03); }
  function updateListener() {
    const cam = G.camera; if (!cam) return;
    const t = now();
    let p = cam.position, f = { x: 0, y: 0, z: -1 }, u = { x: 0, y: 1, z: 0 };
    try {
      cam.updateMatrixWorld?.();
      const e = cam.matrixWorld.elements;
      p = { x: e[12], y: e[13], z: e[14] };
      f = { x: -e[8], y: -e[9], z: -e[10] };
      u = { x: e[4], y: e[5], z: e[6] };
    } catch { }
    lp.x = p.x; lp.y = p.y; lp.z = p.z;
    if (L.positionX) {
      setParam(L.positionX, 0, p.x, t); setParam(L.positionY, 0, p.y, t); setParam(L.positionZ, 0, p.z, t);
      setParam(L.forwardX, 0, f.x, t); setParam(L.forwardY, 0, f.y, t); setParam(L.forwardZ, 0, f.z, t);
      setParam(L.upX, 0, u.x, t); setParam(L.upY, 0, u.y, t); setParam(L.upZ, 0, u.z, t);
    } else {
      L.setPosition?.(p.x, p.y, p.z); L.setOrientation?.(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }
  function roomAt(pos, level) {
    try {
      const v = pos.isVector3 ? pos : G.THREE?.Vector3 ? new G.THREE.Vector3(pos.x, pos.y, pos.z) : pos;
      return G.world?.roomAt?.(v, level) ?? null;
    } catch { return null; }
  }
  // [room, level] of a 3D source. The storey comes from height (sources sit on floors/furniture; the
  // world's own level guess is thrown off by points inside solid furniture), the room from the world
  // within that storey. Outside the house at another height (the downhill garden) counts as exterior.
  function placeOf(pos) {
    const lv = LEVEL_OF(null, pos.y);
    const room = roomAt(pos, lv);
    if (!room && lv !== 'main') { const r2 = roomAt(pos, 'main'); if (!r2 || EXTERIOR.has(r2)) return [r2, 'out']; }
    return [room, lv];
  }
  // level the listener hears from: the room's storey (lower_hall also covers the top of the stair)
  function listenerLevelOf(room) {
    if (room === 'lower_hall') return lp.y > 0.2 ? 'main' : 'lower';
    if (room && ROOMS[room] && !EXTERIOR.has(room)) return LEVEL_OF(room, lp.y);
    return G.local?.level || LEVEL_OF(null, lp.y - 1.6);
  }
  // occlusion of a source in (room, level) as heard from the listener: [lowpass Hz, gain]
  function occlusion(room, level) {
    if (!listenerRoom || ambKey === 'memory') return [FMAX, 1];
    const sOut = !room || EXTERIOR.has(room), lOut = EXTERIOR.has(listenerRoom);
    if (sOut && lOut) return [12000, 1];
    if (sOut !== lOut) return [950, 0.55];          // through walls / windows
    if (level !== listenerLevel) return [360, 0.42]; // through a floor: only the thump gets through
    if (room === listenerRoom) return [FMAX, 1];
    return [1500, 0.62];                             // the next room
  }

  // ───────── voices (playing sources) ─────────
  const voices = new Set();
  function sprite(name) { const m = S[name]; if (!m) return null; const buf = buffers.get(m.g); return buf ? { m, buf } : null; }
  function pickName(name) {
    if (S[name] || ST[name]) return name;
    // tolerant: 'creak' → creak_1..n, 'breath_notice' → breath_notice_k
    const vs = variants(name);
    return vs.length ? vs[(Math.random() * vs.length) | 0] : null;
  }
  const varCache = new Map();
  function variants(prefix) {
    if (!varCache.has(prefix)) varCache.set(prefix, Object.keys(S).filter((n) => n.startsWith(prefix + '_') && /^\d+$/.test(n.slice(prefix.length + 1))));
    return varCache.get(prefix);
  }

  function steal() {
    if (voices.size < MAX_VOICES) return;
    let worst = null;
    for (const v of voices) if (!v.loop && (!worst || v.t0 < worst.t0)) worst = v;
    worst?.kill();
  }

  /**
   * Start a sound. o: {pos, volume, rate, private, delay, loop, fadeMs, bus, pan, ref, rolloff, send, offset}
   */
  function start(name, o = {}) {
    const n = pickName(name);
    if (!n) { warn('unknown:' + name, `unknown sound "${name}"`); return NOOP; }
    if (ST[n]) return playStream(n, o);
    const m = S[n];
    const h = {
      name: n, playing: false, duration: m.d, _vol: o.volume ?? 1, _rate: o.rate ?? 1, _pos: toXYZ(o.pos),
      stop(ms = 0) { this._stopped = true; if (this._p) this._p.cancelled = true; this._v?.stop(ms); },
      setVolume(v, ms = 100) { this._vol = v; this._v?.setVolume(v, ms); },
      setPos(p) { this._pos = toXYZ(p); this._v?.setPos(this._pos); },
      setRate(r) { this._rate = r; this._v?.setRate(r); },
    };
    const go = () => {
      if (h._stopped) return;
      const sp = sprite(n);
      if (!sp) return;
      h._v = voice(n, sp, { ...o, volume: h._vol, rate: h._rate, pos: h._pos }, h);
      h.playing = !!h._v;
    };
    if (sprite(n)) go();
    else {
      const p = { name: n, t: now() + (o.delay || 0), loop: !!o.loop, tol: m.c === 'vo' || m.c === 'music' ? 4 : 0.4, start: go, cancelled: false };
      h._p = p; pending.push(p);
      loadGroup(m.g);
    }
    return h;
  }

  function voice(n, { m, buf }, o, h) {
    steal();
    lastUse.set(m.g, now());
    const t0 = now() + (o.delay || 0) + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate || 1;
    const lag = (GR[m.g].lag || 0) / 48000;
    const g = ctx.createGain();
    const fade = (o.fadeMs || 0) / 1000;
    const level = Math.max(0, o.volume ?? 1);
    if (fade > 0) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(level, t0 + fade); } else g.gain.value = level;
    src.connect(g);
    let out = g, panner = null, occLP = null, occG = null, send = null, room = null, level3 = null;
    const busName = o.bus || CAT_BUS[m.c] || 'sfx';
    const dest = bus[busName] || bus.sfx;
    const pos = o.pos && !o.private ? o.pos : null;
    if (pos) {
      occLP = ctx.createBiquadFilter(); occLP.type = 'lowpass'; occLP.frequency.value = FMAX; occLP.Q.value = 0.4;
      occG = ctx.createGain();
      panner = ctx.createPanner();
      panner.panningModel = lowTier() ? 'equalpower' : 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = o.ref ?? (busName === 'voice' ? 3 : 1.4);
      panner.rolloffFactor = o.rolloff ?? (busName === 'voice' ? 0.5 : 1);
      panner.maxDistance = 60;
      g.connect(occLP).connect(occG).connect(panner).connect(dest);
      send = ctx.createGain();
      occG.connect(send).connect(revIn);
      out = panner;
    } else {
      let node = g;
      if (o.pan) { const sp = ctx.createStereoPanner(); sp.pan.value = clamp(o.pan, -1, 1); g.connect(sp); node = sp; }
      node.connect(dest);
      if (o.send !== 0 && busName !== 'ui' && busName !== 'music' && busName !== 'score' && busName !== 'amb') {
        send = ctx.createGain(); send.gain.value = (o.send ?? 0.6) * ((ROOMS[ambKey] || DEFAULT_ROOM).wet); node.connect(send).connect(revIn);
      }
    }
    const v = {
      name: n, group: m.g, loop: !!o.loop, t0, alive: true, src, g, panner, bus: busName, priv: !!o.private,
      setPos(p, snap) {
        if (!panner || !p) return;
        const t = now();
        if (panner.positionX) {
          if (snap) { panner.positionX.setValueAtTime(p.x, t); panner.positionY.setValueAtTime(p.y, t); panner.positionZ.setValueAtTime(p.z, t); }
          else { panner.positionX.setTargetAtTime(p.x, t, 0.04); panner.positionY.setTargetAtTime(p.y, t, 0.04); panner.positionZ.setTargetAtTime(p.z, t, 0.04); }
        } else panner.setPosition(p.x, p.y, p.z);
        this.pos = p; this._roomT = 0;
      },
      setVolume(x, ms = 100) { const t = now(); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(Math.max(0, x), t + Math.max(0.01, ms / 1000)); },
      setRate(r) { src.playbackRate.setTargetAtTime(clamp(r, 0.05, 4), now(), 0.05); },
      stop(ms = 0) {
        if (!this.alive) return;
        const t = now();
        if (ms > 0) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + ms / 1000); try { src.stop(t + ms / 1000 + 0.02); } catch { } }
        else { try { src.stop(); } catch { } }
      },
      kill() { this.stop(30); },
      // re-evaluate room/occlusion (called ~4 Hz from update)
      occl(force) {
        if (!panner || !this.pos) return;
        if (force || this._roomT <= 0) { [room, level3] = placeOf(this.pos); this._roomT = 1.5; }
        const [f, gg] = occlusion(room, level3);
        this._occF = f;
        const t = now();
        occLP.frequency.setTargetAtTime(f, t, force ? 0.005 : 0.15);
        occG.gain.setTargetAtTime(gg, t, force ? 0.005 : 0.15);
        const r = ROOMS[room] || ROOMS[ambKey] || DEFAULT_ROOM;
        send.gain.setTargetAtTime((o.send ?? 1) * r.wet * (gg < 1 ? 1.3 : 1), t, force ? 0.005 : 0.2);
      },
      _roomT: 0, pos: null,
    };
    if (panner) { v.setPos(pos, true); v.occl(true); }
    if (o.loop && m.ls != null) {
      src.loop = true; src.loopStart = m.ls + lag; src.loopEnd = m.le + lag;
      const off = m.ls + lag + (o.offset != null ? o.offset : Math.random() * (m.le - m.ls));
      src.start(t0, off);
    } else if (m.ls != null) {
      // a loop sound played once: play exactly one period
      src.start(t0, m.ls + lag, m.le - m.ls);
      g.gain.setValueAtTime(level, t0 + Math.max(0.05, (m.le - m.ls) / (o.rate || 1) - 0.4));
      g.gain.linearRampToValueAtTime(0, t0 + (m.le - m.ls) / (o.rate || 1));
    } else {
      src.start(t0, m.o + lag, m.d);
    }
    src.onended = () => {
      v.alive = false; voices.delete(v);
      if (h) h.playing = false;
      try { g.disconnect(); out.disconnect(); send?.disconnect(); occLP?.disconnect(); occG?.disconnect(); } catch { }
    };
    voices.add(v);
    return v;
  }

  // music streams (title / endings): media element → musicBus
  const streams = new Map();
  function playStream(n, o = {}) {
    let s = streams.get(n);
    if (!s) {
      const el = new Audio(); el.src = base + ST[n].f; el.preload = 'auto'; el.crossOrigin = 'anonymous';
      el.loop = o.loop ?? (n === 'music_title');
      let node = null; try { node = ctx.createMediaElementSource(el); } catch { }
      const g = ctx.createGain(); g.gain.value = 0;
      if (node) node.connect(g).connect(bus.music);
      s = { el, g, node }; streams.set(n, s);
    }
    const level = o.volume ?? 1, fade = (o.fadeMs ?? 1500) / 1000, t = now();
    s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(s.g.gain.value, t); s.g.gain.linearRampToValueAtTime(level, t + fade);
    if (!s.node) s.el.volume = clamp(level * vol.master * vol.music, 0, 1);
    try { if (s.el.paused) { s.el.currentTime = 0; const pr = s.el.play(); pr?.catch?.(() => { s.wantPlay = true; }); } } catch { }
    return {
      name: n, playing: true, duration: ST[n].d,
      stop(ms = 1500) { const tt = now(); s.g.gain.cancelScheduledValues(tt); s.g.gain.setValueAtTime(s.g.gain.value, tt); s.g.gain.linearRampToValueAtTime(0, tt + ms / 1000); setTimeout(() => { try { if (s.g.gain.value < 0.01) s.el.pause(); } catch { } }, ms + 100); this.playing = false; },
      setVolume(v, ms = 300) { const tt = now(); s.g.gain.cancelScheduledValues(tt); s.g.gain.setValueAtTime(s.g.gain.value, tt); s.g.gain.linearRampToValueAtTime(v, tt + ms / 1000); },
      setPos() { }, setRate(r) { try { s.el.playbackRate = r; } catch { } },
    };
  }

  // ───────── ambience: beds per room × weather × power ─────────
  let ambKey = null;
  const weather = { rain: 1, wind: 0.7 };
  let power = null;
  const beds = new Map();  // name → {h, level}
  function bedScale(scale) {
    if (scale === 'rain') return weather.rain;
    if (scale === 'wind') return clamp(weather.wind, 0, 1);
    if (scale === 'power') return power ? 1 : 0;
    if (scale === 'chorus') return clamp(1 - weather.rain * 0.45, 0, 1);
    return 1;
  }
  function applyBeds(ms = 1800) {
    const r = ROOMS[ambKey] || DEFAULT_ROOM;
    const want = new Map();
    for (const [n, lv, sc] of r.beds) if (S[n]) want.set(n, lv * bedScale(sc));
    // the muffle bed (underwater) rides on top
    if (muffleAmt > 0.05 && S.underwater) want.set('underwater', muffleAmt);
    for (const [n, b] of beds) {
      if (!want.has(n) || want.get(n) < 0.001) {
        b.h.setVolume(0, ms);
        clearTimeout(b.kill); b.kill = setTimeout(() => { if (beds.get(n) === b && b.target === 0) { b.h.stop(0); beds.delete(n); } }, ms + 300);
        b.target = 0;
      }
    }
    for (const [n, lv] of want) {
      if (lv < 0.001) continue;
      let b = beds.get(n);
      if (!b) { b = { h: start(n, { loop: true, volume: 0, fadeMs: 2000, bus: n === 'underwater' ? 'sfx' : 'amb', send: 0 }), target: 0 }; beds.set(n, b); }
      clearTimeout(b.kill);
      b.target = lv;
      b.h.setVolume(lv, ms);
    }
  }
  let deferredRoom = null;
  function setAmbience(id) {
    if (!id) return;
    // in the lobby the engine already tracks a room for the idle player; keep the title bed until the game starts
    if (!gameStarted && G.started === false && id !== 'title') { deferredRoom = id; if (ambKey) return; id = 'title'; }
    const key = ROOMS[id] ? id : (String(id).startsWith('pocket') ? 'memory' : id);
    if (key === ambKey) return;
    ambKey = key;
    setReverb(key);
    applyBeds(ambKey === 'memory' ? 3000 : 1800);
  }
  function setWeather(w = {}) {
    if (w.rain != null) weather.rain = clamp(+w.rain, 0, 1);
    if (w.wind != null) weather.wind = clamp(+w.wind, 0, 1);
    if (ambKey) applyBeds(2500);
  }
  function setPower(on) {
    on = !!on;
    if (power === on) return;
    const first = power === null;
    power = on;
    if (!first && unlocked) start(on ? 'power_up' : 'power_down', { volume: 0.9, send: 0.8 });
    if (ambKey) applyBeds(on ? 2500 : 600);
  }

  // ───────── tension score, heartbeat, muffle ─────────
  let tension = 0;
  const score = new Map();
  function updateScore() {
    for (const [n, lo, hi, lv] of SCORE) {
      if (!S[n]) continue;
      const x = clamp((tension - lo) / (hi - lo), 0, 1);
      const target = x * x * (3 - 2 * x) * lv;
      let s = score.get(n);
      if (!s && target > 0.001) { s = { h: start(n, { loop: true, volume: 0, fadeMs: 2500, bus: 'score' }), v: 0, idle: 0 }; score.set(n, s); }
      if (!s) continue;
      if (Math.abs(target - s.v) > 0.01) { s.h.setVolume(target, target > s.v ? 2500 : 4000); s.v = target; }
      s.idle = target < 0.001 ? s.idle + 1 : 0;
      if (s.idle > 40) { s.h.stop(200); score.delete(n); }
    }
  }
  let hb = 0, hbNext = 0;
  function updateHeartbeat() {
    if (hb <= 0.001 || !S.heartbeat) return;
    const t = now();
    if (hbNext < t) hbNext = t + 0.05;
    if (hbNext - t < 0.15) {
      start('heartbeat', { private: true, bus: 'sfx', volume: 0.3 + 0.9 * hb, rate: 0.96 + 0.1 * hb, delay: hbNext - t, send: 0 });
      hbNext += 60 / (55 + 85 * hb);
    }
  }
  let muffleAmt = 0;
  function muffle(v = 1, ms = 400) {
    v = clamp(+v || 0, 0, 1);
    const t = now(), tc = Math.max(0.01, ms / 3000);
    muffleLP.frequency.setTargetAtTime(v > 0 ? FMAX * Math.pow(280 / FMAX, v) : FMAX, t, tc);
    muffleGain.gain.setTargetAtTime(1 - 0.35 * v, t, tc);
    muffleAmt = v;
    if (ambKey) applyBeds(ms);
  }

  // ───────── silence as an instrument ─────────
  // Ambience beds and the tension score sit behind duck gains. Three things carve silence out of the mix:
  //  · proximity — as the heartbeat rises (the Mourner is close) the world (rain, wind, room tone) falls away
  //    by up to ~11 dB, leaving breath, heart, its steps and drips: the house holds its breath with you;
  //  · dialogue — a voice line (not a private whisper) dips the beds ~4 dB so words land;
  //  · hush(ms, depth) — an explicit hole (GAMEPLAY: call ~1 s before a scare; stingers call it after
  //    the big hits). Attack is fast (~80 ms), the release slow (default 3 s) so the room creeps back.
  let hushUntil = 0, hushDepth = 1, hushRel = 3, hushScore = 1;
  function hush(ms = 1500, depth = 0.05, releaseMs = 3000, scoreDepth = depth) {
    const t = now(), until = t + Math.max(0.05, ms / 1000);
    const active = t < hushUntil;
    hushDepth = active ? Math.min(hushDepth, depth) : clamp(+depth, 0, 1);
    hushScore = active ? Math.min(hushScore, scoreDepth) : clamp(+scoreDepth, 0, 1);
    hushUntil = Math.max(hushUntil, until); hushRel = Math.max(0.2, releaseMs / 1000);
    updateDuck(true);
  }
  const duckNow = { amb: 1, score: 1 };
  function updateDuck(force) {
    const t = now();
    const x = clamp((hb - 0.3) / 0.6, 0, 1);
    const prox = 1 - 0.72 * x * x * (3 - 2 * x);
    let talking = false;
    for (const v of voices) {
      if (!v.alive || v.bus !== 'voice' || v.priv || t < v.t0) continue;
      // in-head lines and voices near you; not search-party calls across the valley
      if (v.panner && v.pos && Math.hypot(v.pos.x - lp.x, v.pos.y - lp.y, v.pos.z - lp.z) > 9) continue;
      talking = true; break;
    }
    const hushing = t < hushUntil;
    const want = { amb: Math.min(prox, talking ? 0.62 : 1, hushing ? hushDepth : 1), score: hushing ? hushScore : 1 };
    for (const k of ['amb', 'score']) {
      if (!force && Math.abs(want[k] - duckNow[k]) < 0.01) continue;
      const down = want[k] < duckNow[k];
      const tc = down ? (hushing ? 0.03 : 0.25) : (hushing || duckNow[k] < 0.3 ? hushRel / 3 : 0.6);
      duck[k].gain.cancelScheduledValues(t);
      duck[k].gain.setTargetAtTime(want[k], t, tc);
      duckNow[k] = want[k];
    }
  }

  // ───────── public API pieces ─────────
  const lastSting = { t: -1e9 };
  function stinger(name) {
    const n = pickName(name);
    if (!n) { warn('sting:' + name, 'unknown stinger', name); return NOOP; }
    const t = performance.now() / 1000;
    const urgent = /^sting_(taken|hit)/.test(n);
    if (!urgent && t - lastSting.t < 20) return NOOP;
    lastSting.t = t;
    // the big hits are followed by a hole: the rain and the score fall away, then creep back
    if (/^sting_(taken|hit|reveal)/.test(n)) hush(/reveal/.test(n) ? 4000 : 2200, 0.08, 6000, 0.25);
    return start(n, { bus: 'music', send: 0 });
  }
  const lastStep = {};
  function footstep(surface = 'wood', pos, o = {}) {
    const s = /^(wood|rug|stone|tile|water|gravel|grass|mud)$/.test(surface) ? surface : 'wood';
    const run = !!o.run && variants(`step_${s}_run`).length > 0;
    const vs = variants(run ? `step_${s}_run` : `step_${s}`);
    if (!vs.length) return NOOP;
    const key = (o.remote ? 'r' : 'l') + s + run;
    let k; do { k = vs[(Math.random() * vs.length) | 0]; } while (vs.length > 1 && k === lastStep[key]);
    lastStep[key] = k;
    const rate = 0.94 + Math.random() * 0.12 - (o.wet ? 0.03 : 0);
    if (o.remote && pos) return start(k, { pos, volume: 1, rate });
    // own feet: in-head, slightly below/centred, with room reverb
    const h = start(k, { volume: 0.55, rate, pan: (Math.random() - 0.5) * 0.15, send: 0.8 });
    if (o.wet && s !== 'water' && Math.random() < 0.3) start('drip', { volume: 0.15, rate: 1 + Math.random() * 0.4, pan: (Math.random() - 0.5) * 0.4, delay: 0.15 });
    return h;
  }
  function say(id, o = {}) {
    const m = S[id];
    if (!m) { warn('vo:' + id, `unknown voice line "${id}"`); return 0; }
    const priv = !!o.private;
    const close = /whisper|shh|found_you|meta_/.test(id);
    start(id, { pos: priv ? null : o.pos, private: priv, volume: o.volume ?? 1, bus: 'voice', pan: priv && close ? (Math.random() < 0.5 ? -0.55 : 0.55) : 0, send: priv ? 0.25 : 0.7 });
    return m.d;
  }
  function chime(n = 1, pos) {
    n = clamp(n | 0, 1, 12);
    start('clock_whirr', { pos });
    for (let i = 0; i < n; i++) start('clock_chime', { pos, delay: 1.2 + i * 2.2 });
    return 1.2 + n * 2.2 + 4;
  }
  let lastThunder = -1e9;
  function thunder(near = false) {
    const t = performance.now() / 1000;
    if (t - lastThunder < 2.5) return;
    lastThunder = t;
    if (near) return start('thunder_near', { volume: 1, pan: (Math.random() - 0.5) * 0.6, delay: 0.05 + Math.random() * 0.25, send: 0 });
    return start('thunder_far_' + (1 + ((Math.random() * 3) | 0)), { volume: 0.8 + Math.random() * 0.2, pan: (Math.random() - 0.5) * 0.8, delay: 1.5 + Math.random() * 3, send: 0 });
  }

  // ───────── unlock / lifecycle ─────────
  let unlocked = false, gameStarted = false, titleMusic = null;
  function unlock() {
    try {
      if (ctx.state !== 'running') ctx.resume();
      if (!unlocked) {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
        unlocked = true;
        if (!ambKey) setAmbience(gameStarted ? (G.local?.room || 'hall') : 'title');
        if (!gameStarted && (S.music_title || ST.music_title) && !titleMusic) titleMusic = start('music_title', { loop: true, volume: 0.7, fadeMs: 4000 });
      }
      for (const s of streams.values()) if (s.wantPlay) { s.wantPlay = false; s.el.play()?.catch?.(() => { }); }
    } catch (e) { warn('unlock', e); }
  }
  document.addEventListener?.('visibilitychange', () => {
    try { if (document.hidden) ctx.suspend(); else if (unlocked) ctx.resume(); } catch { }
  });
  G.bus?.on?.('game:start', () => {
    gameStarted = true; titleMusic?.stop(5000); titleMusic = null;
    setTimeout(() => { if (ambKey === 'title' || !ambKey) setAmbience(G.local?.room || deferredRoom || 'drive'); }, 600);
  });

  // diegetic machinery driven by shared state (tolerant: all optional)
  let clockLoop = null, genLoop = null, crankT = 0, stateT = 0;
  function pickPos(...ids) {
    for (const id of ids) {
      const i = G.world?.interactables?.get?.(id);
      if (i?.pos) return i.pos;
      const a = G.world?.anchors?.get?.(id);
      if (a?.pos) return a.pos;
    }
    return null;
  }
  function updateState(dt) {
    const st = G.state; if (!st?.get) return;
    stateT -= dt;
    if (stateT > 0) return;
    stateT = 0.25;
    const ch = st.get('chapter');
    if (ch != null) preload(ch);
    if (!gameStarted) return;
    // grandfather clock: ticks while running
    const clock = st.get('clock');
    const running = Array.isArray(clock) ? !!clock[2] : false;
    if (running && !clockLoop) { const p = pickPos('clock'); if (p) clockLoop = start('clock_tick', { pos: p, loop: true, volume: 0.8, fadeMs: 300 }); }
    if (!running && clockLoop) { clockLoop.stop(100); clockLoop = null; }
    // generator: runs with the crank
    const cl = +st.get('crank.l') || 0, cd = !!st.get('crank.d');
    if (cl > 0.03 && !genLoop) { const p = pickPos('generator_crank', 'generator_room'); if (p) genLoop = start('generator_run', { pos: p, loop: true, volume: 0, fadeMs: 0 }); }
    if (genLoop) { genLoop.setVolume(Math.min(1, cl * 1.4), 300); genLoop.setRate(0.55 + 0.5 * cl); if (cl <= 0.01) { genLoop.stop(400); genLoop = null; } }
    crankT -= 0.25;
    if (cd && crankT <= 0) { crankT = 1.3; const p = pickPos('generator_crank', 'generator_room'); start('generator_crank', { pos: p, volume: 0.9 }); }
  }

  let roomT = 0;
  function update(dt = 0.016) {
    if (!G.camera) return;
    updateListener();
    roomT -= dt;
    if (roomT <= 0) {
      roomT = 0.25;
      const r = G.local?.room || (gameStarted ? roomAt(lp) : null);
      const lvl = listenerLevelOf(r);
      const changed = r !== listenerRoom || lvl !== listenerLevel;
      listenerRoom = r; listenerLevel = lvl;
      for (const v of voices) { if (v.panner) { v._roomT -= 0.25; v.occl(changed); } }
    }
    updateState(dt);
    updateScore();
    updateHeartbeat();
    updateDuck();
  }

  // ───────── initial load ─────────
  const names = [...new Set([...Object.keys(S), ...Object.keys(ST)])];
  const first = Object.keys(GR).filter((g) => GR[g].ch[0] === 0 && GR[g].ch[1] >= 9);
  const sizes = first.map((g) => GR[g].bytes || 1), tot = sizes.reduce((a, b) => a + b, 0);
  const got = first.map(() => 0);
  // PERF: the lobby does not wait for the sound bank (4 MB of MP3 = seconds on 4G, plus decode): beds/loops start
  // when their group arrives and early one-shots are dropped. The score (only needed once tension rises) loads
  // after the core + weather groups so it doesn't compete with them for bandwidth.
  const late = new Set(['score']);
  const boot = Promise.all(first.map((g, i) => late.has(g) ? null : loadGroup(g, (p) => { got[i] = p * sizes[i]; prog(0.9 * got.reduce((a, b) => a + b, 0) / tot); })))
    .then(() => Promise.all(first.filter((g) => late.has(g)).map((g) => loadGroup(g))));
  boot.catch(() => { });
  prog(1);
  setTimeout(() => preload(G.state?.get?.('chapter') ?? 0), 1500);

  const api = {
    ctx, MELODY, names, manifest: MANIFEST, rooms: ROOMS,
    unlock, update,
    play(name, o = {}) {
      if (typeof name !== 'string') return NOOP;
      if (/^sting_/.test(name) && o.stinger) return stinger(name);
      return start(name, { ...o, loop: false });
    },
    loop(name, o = {}) { return start(name, { fadeMs: 400, ...o, loop: true }); },
    footstep, setAmbience, setWeather, setPower, stinger, say, chime, thunder, muffle, hush,
    setTension(v) { tension = clamp(+v || 0, 0, 1); },
    heartbeat(v) { const was = hb; hb = clamp(+v || 0, 0, 1); if (!was && hb) hbNext = now() + 0.05; },
    setMaster(v) { vol.master = clamp(+v, 0, 1); applyVolumes(); },
    setVolumes(o = {}) { for (const k of ['master', 'sfx', 'voice', 'music', 'amb']) if (o[k] != null) vol[k] = clamp(+o[k], 0, 1); applyVolumes(); },
    preload(ch) { preload(ch); return Promise.all(groupsFor(+ch || 0).map((g) => loadGroup(g))); },
    loaded(name) { const m = S[name]; return !!(m && buffers.has(m.g)) || !!ST[name]; },
    duration(name) { const m = S[name]; return m ? (m.ls != null ? m.le - m.ls : m.d) : ST[name]?.d || 0; },
    get state() { return { ctx: ctx.state, sampleRate: ctx.sampleRate, ambience: ambKey, room: listenerRoom, level: listenerLevel, voices: voices.size, groups: [...buffers.keys()], tension, heartbeat: hb, power, weather: { ...weather }, muffle: muffleAmt, duck: { ...duckNow }, hushing: now() < hushUntil }; },
    _debug: { voices, beds, score, buffers, bus, duck, master, limiter, clip, meter, preMeter, loadGroup, groups: GR, sounds: S },
  };
  return api;
}
