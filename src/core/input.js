// Input (ENGINE controls). The standard scheme every phone/PC player already knows:
//  Touch: LEFT half = floating virtual joystick (appears under the thumb; push further = faster, full push = jog
//         when G.local.canRun), RIGHT half = drag to look (smoothed, pitch-clamped). True multitouch: each finger
//         keeps the job it started with, so both thumbs work together. A short tap on the look side on a usable
//         thing uses it (walks the last few steps if needed). The USE / LIGHT buttons are DOM (src/ui/controls.js).
//         G.settings.lefty swaps the halves.
//  Desktop: WASD / arrows move, mouse looks (click captures the pointer with pointer lock, Esc frees it; if the
//         sandbox refuses pointer lock, drag to look), E / Space / Enter or left-click uses the highlighted thing,
//         F torch, Shift jog (when allowed).
// There is no tap-the-floor-to-walk any more; G.player.walkTo() stays for scripted walks.
import * as THREE from 'three';
import { clamp } from './util.js';

const DEAD = 0.14;          // joystick dead zone (fraction of radius)
const FULL = 0.9;           // push past this = full walk speed
const RUN_AT = 0.97;        // push past this (and canRun) = jog
const TAP_MS = 320, TAP_PX = 12;

export function createInput(G, el) {
  const P = () => G.player;
  const L = G.local;
  const pointers = new Map();   // id → {kind:'joy'|'look'|'mouse'|'none', x0,y0,x,y,t0,moved}
  const ndc = new THREE.Vector2();
  let pendYaw = 0, pendPitch = 0;   // touch look, applied smoothed in update()
  let locked = false, lockRefused = false, everLocked = false;
  let checkT = 0;

  const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches); } catch { return false; } })();

  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, R: 56, mag: 0, vx: 0, vy: 0, run: false, active: false };

  const input = {
    device: coarse ? 'touch' : 'desktop',
    joy,
    stats: { looked: 0, joyUsed: 0 },     // odometers (radians of user look, seconds of stick use) — the guide reads them
    get locked() { return locked; },
    get lockRefused() { return lockRefused; },
    get dragging() { for (const p of pointers.values()) if ((p.kind === 'look' || p.kind === 'mouse') && p.moved) return true; return false; },
    get move() { return { x: joy.vx, y: joy.vy, mag: joy.mag, run: joy.run }; },
    setDevice(d) {
      if (d === input.device) return;
      input.device = d;
      G.bus.emit('input:device', { device: d });
    },
    requestLock, releaseLock,
    update,
    // dev/test: push the stick from code ({x:-1..1 strafe, y:-1..1 forward, run}); null releases
    debugStick(v) {
      if (!v) { joy.mag = 0; setJoyVec(0, 0, false); return; }
      const m = Math.min(1, Math.hypot(v.x || 0, v.y || 0));
      joy.mag = m; setJoyVec(v.x || 0, v.y || 0, m >= 0.99 && !!v.run && !!L.canRun);
    },
  };

  const lefty = () => !!G.settings.lefty;
  const stickSide = (x) => { const r = el.getBoundingClientRect(); const left = x - r.left < r.width / 2; return lefty() ? !left : left; };
  const canLook = () => G.started && !L.lookLocked && !G.cam.override;

  function touchSens() {
    // ≈ 0.3°/px on a 360 px tall phone (a sweep across the whole look half ≈ 120°), scaled for bigger screens
    return (1.9 / Math.max(300, innerHeight)) * (G.settings.lookSpeed || 1);
  }
  const mouseSens = () => 0.0024 * (G.settings.lookSpeed || 1);

  function joyRadius() { return clamp(Math.min(innerWidth, innerHeight) * 0.16, 46, 70); }
  function setJoyVec(vx, vy, run) { joy.vx = vx; joy.vy = vy; joy.run = run; }
  function updateJoy() {
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy;
    let d = Math.hypot(dx, dy);
    // floating stick: drag past the ring and the ring follows the thumb
    const lim = joy.R * 1.25;
    if (d > lim) { const k = (d - lim) / d; joy.ox += dx * k; joy.oy += dy * k; d = lim; }
    const ux = d > 0 ? (joy.x - joy.ox) / d : 0, uy = d > 0 ? (joy.y - joy.oy) / d : 0;
    const push = Math.min(1, d / joy.R);
    const mag = push < DEAD ? 0 : clamp((push - DEAD) / (FULL - DEAD), 0, 1);
    joy.mag = mag;
    setJoyVec(ux * mag, -uy * mag, push >= RUN_AT && !!L.canRun);
    G.ui?.controls?.joy?.(joy);
  }
  function joyStart(id, x, y) {
    joy.id = id; joy.R = joyRadius(); joy.ox = x; joy.oy = y; joy.x = x; joy.y = y; joy.active = true;
    updateJoy();
    G.bus.emit('input:stick', { down: true });
  }
  function joyEnd() {
    joy.id = null; joy.active = false; joy.mag = 0; setJoyVec(0, 0, false);
    G.ui?.controls?.joy?.(joy);
    G.bus.emit('input:stick', { down: false });
  }

  function lookBy(dx, dy, smooth) {
    if (!canLook()) return;
    if (smooth) { pendYaw += dx; pendPitch += dy; }
    else P()?.look(dx, dy);
    input.stats.looked += Math.abs(dx) + Math.abs(dy) * 0.5;
  }

  function tapAt(clientX, clientY) {
    const r = el.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    return P()?.tap?.(ndc.clone());
  }

  // ---------------------------------------------------------------- pointer lock (desktop)
  function requestLock() {
    if (lockRefused || locked || !el.requestPointerLock) return;
    try {
      const pr = el.requestPointerLock();
      if (pr && pr.catch) pr.catch((e) => onLockError(e));
    } catch (e) { onLockError(e); }
  }
  function onLockError(e) {
    // a sandboxed iframe without allow-pointer-lock refuses for good; right after an Esc Chrome refuses for ~1 s only
    if (!everLocked && !lockRefused) { lockRefused = true; G.bus.emit('input:lock', { locked: false, refused: true }); }
    if (G.dev && e) console.info('[input] pointer lock refused:', e?.message || e);
  }
  function releaseLock() { try { if (document.pointerLockElement === el) document.exitPointerLock(); } catch { } }
  document.addEventListener('pointerlockchange', () => {
    const was = locked;
    locked = document.pointerLockElement === el;
    if (locked) everLocked = true;
    if (was !== locked) G.bus.emit('input:lock', { locked, refused: lockRefused });
  });
  document.addEventListener('pointerlockerror', () => onLockError());

  // ---------------------------------------------------------------- pointers
  function onDown(e) {
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (!touch && e.button !== 0) return;
    G.ui?.unlockAudio?.();
    input.setDevice(touch ? 'touch' : 'desktop');
    try { el.setPointerCapture(e.pointerId); } catch { }
    const p = { kind: 'none', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false, touch };
    if (touch) {
      if (stickSide(e.clientX)) { if (joy.id === null) { p.kind = 'joy'; joyStart(e.pointerId, e.clientX, e.clientY); } }
      else if (![...pointers.values()].some((q) => q.kind === 'look')) p.kind = 'look';
    } else if (locked) P()?.useFocused?.();      // captured mouse: a click uses the highlighted thing
    else p.kind = 'mouse';
    pointers.set(e.pointerId, p);
    e.preventDefault();
  }
  function onMove(e) {
    if (locked && e.pointerType === 'mouse') {
      // pointer lock: relative motion (clamped: Chrome sometimes reports a big jump right after locking)
      const mx = clamp(e.movementX || 0, -180, 180), my = clamp(e.movementY || 0, -180, 180);
      const s = mouseSens();
      lookBy(mx * s, my * s, false);
      return;
    }
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!p.moved && Math.hypot(p.x - p.x0, p.y - p.y0) > (p.touch ? TAP_PX : 4)) p.moved = true;
    if (p.kind === 'joy') { joy.x = e.clientX; joy.y = e.clientY; updateJoy(); }
    else if (p.kind === 'look' && p.moved) { const s = touchSens(); lookBy(dx * s, dy * s * 0.85, true); }
    else if (p.kind === 'mouse' && p.moved) { const s = mouseSens() * 1.4; lookBy(dx * s, dy * s, false); }   // drag-to-look (no lock)
    e.preventDefault();
  }
  function onUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.kind === 'joy' && joy.id === e.pointerId) joyEnd();
    const quick = performance.now() - p.t0 < (p.touch ? TAP_MS : 450);
    if (e.type !== 'pointerup' || p.moved || !quick) return;
    if (p.kind === 'look' || p.kind === 'joy') tapAt(e.clientX, e.clientY);   // tap a thing = use it (shortcut; the floor does nothing)
    else if (p.kind === 'mouse') {
      const hit = tapAt(e.clientX, e.clientY);                   // click a highlighted thing = use it
      if (!(hit && hit.kind === 'interact') && G.started && !G.cam.override && !L.inputLocked) requestLock();
    }
  }
  el.addEventListener('pointerdown', onDown, { passive: false });
  el.addEventListener('pointermove', onMove, { passive: false });
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('lostpointercapture', (e) => { if (pointers.has(e.pointerId)) onUp(e); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.style.touchAction = 'none';

  // ---------------------------------------------------------------- keys
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); };
  const MOVE_KEY = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/;
  addEventListener('keydown', (e) => {
    if (typing()) return;
    G.ui?.unlockAudio?.();
    if (MOVE_KEY.test(e.code) || e.code === 'KeyE' || e.code === 'KeyF') input.setDevice('desktop');
    if (/^(Arrow|Key[WASD]|Space)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyF') G.flashlight?.toggle();
    else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { if (G.started && !document.querySelector('#ui .layer.live.show')) P()?.useFocused(); }
    else if (e.code === 'Backquote' && G.dev) G.debug?.toggle();
    P()?.keyDown(e.code);
  });
  addEventListener('keyup', (e) => P()?.keyUp(e.code));
  addEventListener('blur', () => {
    P()?.setKeys([]);
    pointers.clear();
    if (joy.id !== null) joyEnd();
    pendYaw = pendPitch = 0;
  });

  // ---------------------------------------------------------------- per frame (called by player.update)
  function update(dt) {
    // smoothed touch look: ~35 ms time constant — takes the jitter out of a thumb without feeling laggy
    if (pendYaw || pendPitch) {
      const k = 1 - Math.exp(-dt * 28);
      const ay = Math.abs(pendYaw) < 1e-4 ? pendYaw : pendYaw * k, ap = Math.abs(pendPitch) < 1e-4 ? pendPitch : pendPitch * k;
      pendYaw -= ay; pendPitch -= ap;
      if (canLook()) P()?.look(ay, ap); else pendYaw = pendPitch = 0;
    }
    if (joy.active) {
      input.stats.joyUsed += dt;
      // canRun may change while the thumb is held still
      const run = Math.min(1, Math.hypot(joy.x - joy.ox, joy.y - joy.oy) / joy.R) >= RUN_AT && !!L.canRun;
      if (run !== joy.run) { joy.run = run; G.ui?.controls?.joy?.(joy); }
    }
    P()?.setMove?.(joy.vx, joy.vy, joy.mag, joy.run);
    // free the mouse whenever a panel needs it (notes, keypad, choices, settings) or the game isn't running
    checkT -= dt;
    if (locked && checkT <= 0) {
      checkT = 0.15;
      if (!G.started || L.inputLocked || G.cam.override || document.querySelector('#ui .layer.live.show')) releaseLock();
    }
  }

  return input;
}
