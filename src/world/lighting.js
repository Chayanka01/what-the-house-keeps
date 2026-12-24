// Lights: virtual practical lamps served by a small pool of real PointLights (constant count, so shaders
// never recompile), static-shadow moonlight (also the lightning key), faint ambient, the local flashlight
// (SpotLight on the camera, shadowed, with a lens cookie), the car headlights. lightAt() for gameplay.
import * as THREE from 'three';
import { WINDOWS, ROOMS } from './layout.js';

export function createLighting(ctx) {
  const { G, root, mats } = ctx;
  const tier = G.quality?.tier || 'med';
  const POOL = tier === 'low' ? 4 : tier === 'med' ? 6 : 8;
  const lamps = [];
  const pool = [];
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xffb070, 0, 8, 2);
    l.castShadow = false;
    l.userData = { lamp: null, k: 0 };
    root.add(l); pool.push(l);
  }
  // ---------------------------------------------------------------- moon (static shadows) + ambient
  const moon = new THREE.DirectionalLight(0x8fa8d8, 0.0);
  const moonDir = new THREE.Vector3(-0.42, 0.62, 0.66).normalize();
  const moonTarget = new THREE.Vector3(0, 0, 6);
  moon.position.copy(moonTarget).addScaledVector(moonDir, 60);
  moon.target.position.copy(moonTarget);
  moon.castShadow = true;
  const ms = tier === 'low' ? 1024 : 2048;
  moon.shadow.mapSize.set(ms, ms);
  const sc = moon.shadow.camera;
  sc.left = -36; sc.right = 36; sc.top = 40; sc.bottom = -40; sc.near = 5; sc.far = 140;
  moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03;
  moon.shadow.autoUpdate = false; moon.shadow.needsUpdate = true;
  root.add(moon, moon.target);
  const MOON_BASE = 1.6;
  const amb = new THREE.HemisphereLight(0x2a3448, 0x0c0907, 0.22);
  const ambIn = { sky: new THREE.Color(0x56607a), gnd: new THREE.Color(0x18120e), k: 1.0 }, ambOut = { sky: new THREE.Color(0x7d93c0), gnd: new THREE.Color(0x24221e), k: 6.5 };
  let ambK = 0; const EXT_ROOMS = new Set(['drive', 'verandah', 'courtyard', 'passage']);
  root.add(amb);

  // ---------------------------------------------------------------- flashlight
  const flash = new THREE.SpotLight(0xffe9cf, 0, 28, 0.7, 0.85, 1.5);
  flash.position.set(0.16, -0.18, 0.08);
  flash.target.position.set(0.02, -0.12, -1);
  flash.castShadow = !!(G.quality?.shadows ?? true);
  const fs = G.quality?.shadowSize || 1024;
  flash.shadow.mapSize.set(fs, fs);
  flash.shadow.camera.near = 0.08; flash.shadow.camera.far = tier === 'low' ? 12 : 26; // fewer shadow-pass draw calls on phones
  flash.shadow.bias = -0.0004; flash.shadow.normalBias = 0.02;
  flash.map = makeCookie();
  G.camera.add(flash, flash.target);
  let flashOn = false, flickT = 0, flickS = 0, flickPhase = 0, flashLevel = 0;
  const flashlight = {
    object3d: flash, intensity: 60,
    setOn(b) { flashOn = !!b; },
    flicker(seconds = 1, strength = 1) { flickT = Math.max(flickT, seconds); flickS = strength; },
    get on() { return flashOn; },
  };

  // ---------------------------------------------------------------- car headlights (one wide spot)
  const head = new THREE.SpotLight(0xfff0d6, 0, 34, 0.42, 0.6, 1.4);
  head.position.set(-0.2, 0.15, 36.0);
  head.target.position.set(0, -1.0, 24);
  root.add(head, head.target);
  let headOn = 1;

  // ---------------------------------------------------------------- state
  let power = true, lightningT = 10, lightningI = 0, lightningSeq = [], globalFlickT = 0, globalFlickS = 0;
  const sky = { flash: 0 };
  function addLamp(o) {
    const l = {
      id: o.id || 'lamp' + lamps.length, pos: o.pos.clone(), color: new THREE.Color(o.color ?? 0xffa860),
      intensity: o.intensity ?? 6, distance: o.distance ?? 7, room: o.room, mains: o.mains !== false,
      flicker: o.flicker ?? (o.mains === false ? 0.25 : 0.02), on: o.on !== false, level: o.level || 'main', score: 0, phase: Math.random() * 100, priority: o.priority || 0,
      mats: o.mats || [],
    };
    lamps.push(l);
    return l;
  }
  function lit(l) { return l.on && (!l.mains || power); }
  // cold window fills: a dim blue virtual lamp just inside every real window, so unlit rooms still read as
  // moonlit silhouettes, and lightning floods in through the glass (shares the lamp pool; no shadows)
  const roomById = new Map(ROOMS.map(r => [r.id, r]));
  for (const w of WINDOWS) {
    const r = roomById.get(w.room);
    if (!r || w.memory || w.boarded || w.fanlight || r.open) continue;
    const inX = w.axis === 'z' ? -w.out * 1.5 : 0, inZ = w.axis === 'x' ? -w.out * 1.5 : 0;
    const north = w.axis === 'x' && w.out < 0;
    const lower = r.level === 'lower';
    const l = addLamp({ pos: new THREE.Vector3(w.x + inX, r.y + w.sill + w.h * 0.35, w.z + inZ), color: 0x7088c0,
      intensity: (lower ? 0.8 : north ? 1.9 : 2.2) * Math.min(1.3, w.w * w.h / 2.2 + 0.4), distance: lower ? 3.5 : 5.5,
      room: r.as || r.id, mains: false, flicker: 0, level: r.level });
    l.moonFill = true; l.base = l.intensity;
  }
  // cold light falling down the well shaft into the flooded room through the breach
  { const l = addLamp({ pos: new THREE.Vector3(4, -2.5, -15.1), color: 0x6c88b8, intensity: 2.4, distance: 6.5, room: 'flood_room', mains: false, flicker: 0, level: 'lower' }); l.moonFill = true; }
  // moonlight through the courtyard grating into the lower hall (see atmos)
  { const l = addLamp({ pos: new THREE.Vector3(4.6, -1.4, -9.45), color: 0x7088c0, intensity: 2.0, distance: 5.5, room: 'lower_hall', mains: false, flicker: 0, level: 'lower' }); l.moonFill = true; }
    // the attic's two gable windows (built with the roof, not in WINDOWS)
  for (const [z, k] of [[4.6, 3.4], [-5.9, 1.5]]) { const l = addLamp({ pos: new THREE.Vector3(0, 4.7, z), color: 0x7088c0, intensity: k, distance: 8, room: 'attic', mains: false, flicker: 0, level: 'attic' }); l.moonFill = true; }

  const powerMats = ['bulb', 'shade', 'lampglass'].map(k => mats[k]).filter(Boolean);
  function setPower(on) {
    power = !!on;
    for (const m of powerMats) {
      if (m.isMeshBasicMaterial) m.color.copy(power ? m.userData.on : m.userData.off);
      else m.emissiveIntensity = power ? m.userData.on : 0;
    }
  }
  function lightning(intensity = 1) {
    // a stutter of 2-4 strobes over ~0.7 s
    const n = 2 + Math.floor(Math.random() * 3);
    let t = 0; lightningSeq = [];
    for (let i = 0; i < n; i++) { t += i ? 0.05 + Math.random() * 0.16 : 0; lightningSeq.push({ t, d: 0.04 + Math.random() * 0.08, k: intensity * (i === 0 ? 1 : 0.5 + Math.random() * 0.5) }); }
    lightningT = 0;
    G.bus?.emit?.('world:lightning', { intensity });
  }
  function flickerLights(seconds = 1.5, strength = 1) { globalFlickT = Math.max(globalFlickT, seconds); globalFlickS = strength; }

  // ---------------------------------------------------------------- per-frame
  let pickT = 0;
  const camP = new THREE.Vector3();
  function update(dt, visibleRooms, camLevel) {
    G.camera.getWorldPosition(camP);
    // lightning envelope
    lightningT += dt;
    let lf = 0;
    for (const s of lightningSeq) { const u = lightningT - s.t; if (u >= 0 && u < s.d + 0.25) lf = Math.max(lf, s.k * (u < s.d ? 1 : Math.exp(-(u - s.d) * 14))); }
    if (ctx.forceFlash != null) lf = ctx.forceFlash;
    lightningI = lf;
    sky.flash = lf;
    moon.intensity = MOON_BASE * ctx.moonScale + lf * 9.0;
    // eye adaptation: the night outside reads as cold blue; inside, the practicals carry the frame
    ambK += ((EXT_ROOMS.has(ctx.camRoom) || !ctx.camRoom ? 1 : 0) - ambK) * Math.min(1, dt * 1.2);
    amb.intensity = (ambIn.k + (ambOut.k - ambIn.k) * ambK) * (ctx.ambScale ?? 1) + lf * 0.6;
    amb.color.copy(ambIn.sky).lerp(ambOut.sky, ambK); amb.groundColor.copy(ambIn.gnd).lerp(ambOut.gnd, ambK);
    moon.color.setRGB(0.56 + lf * 0.4, 0.66 + lf * 0.3, 0.85 + lf * 0.15);
    // global flicker (mains lamps)
    let gk = 1;
    if (globalFlickT > 0) { globalFlickT -= dt; gk = Math.random() < 0.5 * globalFlickS ? Math.random() * 0.25 : 1; }
    // pick lamps
    pickT -= dt;
    if (pickT <= 0) {
      pickT = 0.2;
      for (const l of lamps) {
        if (!lit(l) || (visibleRooms && l.room !== '*' && !visibleRooms.has(l.room))) { l.score = -1; continue; }
        const d2 = l.pos.distanceToSquared(camP);
        l.score = l.intensity * (l.moonFill ? 0.6 + lightningI * 6 : 1) / (1 + d2 * 0.5) + (l.room === ctx.camRoom ? 3 : 0) + (l.priority ? l.priority / (1 + d2 * 0.05) : 0);
      }
      const best = lamps.filter(l => l.score > 0).sort((a, b) => b.score - a.score).slice(0, POOL);
      // keep lamps that are still chosen in their slot
      const free = [];
      for (const pl of pool) { const L0 = pl.userData.lamp; if (L0 && best.includes(L0)) best.splice(best.indexOf(L0), 1); else free.push(pl); }
      for (const pl of free) pl.userData.next = best.shift() || null;
    }
    const t = G.time || performance.now() / 1000;
    for (const pl of pool) {
      const ud = pl.userData;
      if (ud.next !== undefined && ud.next !== ud.lamp) {
        ud.k = Math.max(0, ud.k - dt * 6);
        if (ud.k <= 0) { ud.lamp = ud.next; ud.next = undefined; if (ud.lamp) { pl.position.copy(ud.lamp.pos); pl.color.copy(ud.lamp.color); pl.distance = ud.lamp.distance; } }
      } else { ud.next = undefined; ud.k = Math.min(1, ud.k + dt * 4); }
      const l = ud.lamp;
      // PERF: never toggle .visible on lights: the light count is part of every shader's program key, so
      // a light (dis)appearing recompiles every material in view (seconds of hitching on phones). Off = intensity 0.
      if (!l || !lit(l)) { pl.intensity = 0; continue; }
      let f = 1;
      if (l.moonFill) f = ctx.moonScale * (1 + lf * (l.level === 'lower' ? 3 : 6));
      else if (l.flicker > 0) f = 1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 13 + l.phase) * Math.sin(t * 7.3 + l.phase * 2)) * (0.6 + 0.4 * Math.sin(t * 31 + l.phase));
      pl.intensity = l.intensity * f * ud.k * (l.mains ? gk : 1);
    }
    // flashlight
    let fi = flashOn ? flashlight.intensity * (ctx.torchK ?? 1) : 0;
    if (flickT > 0) {
      flickT -= dt; flickPhase -= dt;
      if (flickPhase <= 0) { flickPhase = 0.03 + Math.random() * 0.12; flashLevel = Math.random() < 0.55 * flickS ? Math.random() * 0.15 : 0.6 + Math.random() * 0.4; }
      fi *= flashLevel;
    }
    flash.intensity += (fi - flash.intensity) * Math.min(1, dt * 30);
    // PERF: keep the torch in the light list (see above); when it is off skip its shadow pass instead
    flash.shadow.autoUpdate = flash.intensity > 0.01;
    // headlights only matter near the drive
    head.intensity = headOn * (camP.z > 14 ? 60 : 0);
  }

  const tv = new THREE.Vector3();
  function lightAt(p, o = {}) {
    let v = 0;
    const room = o.room;
    for (const l of lamps) {
      if (!lit(l)) continue;
      const d = l.pos.distanceTo(p);
      if (d > l.distance) continue;
      if (room && l.room !== room && !(o.adj && o.adj.has(l.room))) continue;
      const k = 1 - d / l.distance;
      v += Math.min(1, l.intensity / 8) * k * k;
    }
    if (o.exterior) v += 0.12 * ctx.moonScale;
    v += lightningI * (o.exterior ? 1 : 0.4);
    // the local flashlight
    if (flashOn && flash.intensity > 1) {
      flash.getWorldPosition(tv);
      const d = tv.distanceTo(p);
      if (d < 14) {
        const dir = new THREE.Vector3(); flash.target.getWorldPosition(dir); dir.sub(tv).normalize();
        const to = p.clone().sub(tv).normalize();
        const c = dir.dot(to);
        if (c > Math.cos(flash.angle)) v += (1 - d / 14) * Math.min(1, (c - Math.cos(flash.angle)) / 0.08);
      }
    }
    return Math.max(0, Math.min(1, v));
  }

  return {
    lamps, pool, moon, amb, flash, flashlight, head, sky, addLamp, setPower, lightning, flickerLights, update, lightAt,
    get power() { return power; }, get lightningI() { return lightningI; },
    setHeadlights(on) { headOn = on ? 1 : 0; },
    refreshMoonShadow() { moon.shadow.needsUpdate = true; },
  };
}

function makeCookie() {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const c = S / 2;
  const rg = g.createRadialGradient(c, c, 0, c, c, c);
  rg.addColorStop(0, 'rgba(255,250,240,1)');
  rg.addColorStop(0.12, 'rgba(255,246,230,0.95)');
  rg.addColorStop(0.24, 'rgba(252,238,214,0.78)');
  rg.addColorStop(0.29, 'rgba(255,240,215,0.8)'); // faint reflector ring
  rg.addColorStop(0.42, 'rgba(225,205,175,0.52)');
  rg.addColorStop(0.62, 'rgba(170,150,122,0.3)');
  rg.addColorStop(0.82, 'rgba(100,88,74,0.13)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, S, S);
  // smudges on the lens
  let s = 9;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = c + (r() - 0.5) * S * 0.6, y = c + (r() - 0.5) * S * 0.6, rad = 6 + r() * 26;
    const gg = g.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, `rgba(0,0,0,${0.08 + r() * 0.12})`); gg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
