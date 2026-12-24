// Quality tiers + adaptive resolution (ENGINE; tuned by PERF — see docs/PERF.md).
// Tier = what gets BUILT (WORLD/CHARS read it once at load: lamp pool, shadow sizes, particle counts, figure detail).
// Adaptive resolution = what we can change every frame: the render scale (CSS px × scale), then bloom as a last resort.
import { params, local, clamp } from './util.js';

// scale: start render scale (× CSS px); maxScale: adaptive may climb to it when there is headroom.
const TIERS = {
  low:  { scale: 0.8,  maxScale: 1.0,  minScale: 0.5,  shadows: true, shadowSize: 512,  bloom: true, bloomMips: 3, fxaa: true, maxDpr: 1.25 },
  med:  { scale: 1.0,  maxScale: 1.25, minScale: 0.6,  shadows: true, shadowSize: 1024, bloom: true, bloomMips: 4, fxaa: true, maxDpr: 1.5 },
  high: { scale: 1.4,  maxScale: 1.6,  minScale: 0.75, shadows: true, shadowSize: 1024, bloom: true, bloomMips: 5, fxaa: true, maxDpr: 2.0 },
};

function gpuString(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch { return ''; }
}

// Conservative automatic pick. Phones start on 'low' unless the GPU is clearly flagship-class AND the device has
// plenty of RAM; nothing on a phone/tablet auto-picks 'high'. Adaptive resolution then uses the headroom.
// Pixel 6a (Mali-G78), Galaxy A54 (Mali-G68), Pixel 7 (Mali-G710) → low. Adreno 740/750, Immortalis, Apple → med.
export function detectTier(renderer, nav = navigator) {
  const forced = params.get('q') || local.get('wthk.quality', null);
  if (forced && TIERS[forced]) return { tier: forced, gpu: gpuString(renderer), reason: 'forced' };
  const gpu = gpuString(renderer);
  const g = gpu.toLowerCase();
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory || 4;   // Chrome: rounded down to a power of two, capped at 8
  const ua = nav.userAgent || '';
  const mobile = /android|iphone|ipad|mobile/i.test(ua) || (nav.maxTouchPoints > 1 && /macintosh/i.test(ua));
  let tier = 'low', reason = 'auto';
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) { tier = 'low'; reason = 'software GL'; }
  else if (!mobile) {
    const weakIGPU = /intel/.test(g) && !/iris xe|arc/.test(g);
    tier = weakIGPU || mem <= 4 ? 'med' : 'high';
    reason = 'desktop';
  } else {
    const adreno = g.match(/adreno[^0-9]*(\d{3})/);
    const flagship = (adreno && +adreno[1] >= 730) || /immortalis|apple/.test(g);
    tier = flagship && mem >= 8 && cores >= 8 ? 'med' : 'low';
    reason = flagship ? 'mobile flagship GPU' : 'mobile';
  }
  return { tier, gpu, reason };
}

export function createQuality(G) {
  const det = detectTier(G.renderer);
  const dpr = window.devicePixelRatio || 1;
  const q = {
    tier: det.tier, gpu: det.gpu, reason: det.reason,
    ...TIERS[det.tier],
    pixelRatio: 1,
    fps: 60, frameMs: 16.7, medianMs: 16.7,
    adaptive: !params.has('q') && !params.has('noadapt'),
    bloomAuto: true,          // false while adaptive has turned bloom off (restored when there is headroom again)
  };
  const fit = (t) => {
    const T = TIERS[t];
    q.maxScale = Math.min(T.maxScale, Math.max(dpr, 1), T.maxDpr);
    q.minScale = Math.min(T.minScale, q.maxScale);
    q.scale = Math.min(T.scale, q.maxScale);
    q.pixelRatio = q.scale;
  };
  fit(q.tier);
  // dev/tests: ?dev=1&rscale=0.4 pins the render scale (software-GL test runs)
  const rs = params.has('dev') ? Number(params.get('rscale')) : NaN;
  if (rs > 0.1 && rs <= 2) { q.maxScale = q.minScale = q.scale = q.pixelRatio = rs; }

  q.setTier = (t) => {
    if (!TIERS[t]) return;
    Object.assign(q, TIERS[t], { tier: t, bloomAuto: true });
    fit(t);
    local.set('wthk.quality', t);
    reset(1.5);
    G.bus.emit('quality:change', q);
  };

  // ---- adaptive resolution
  // Every 0.5 s: median frame time of the window (robust to one-off hitches: GC, a shader compile, a texture upload).
  // Too slow → scale down at once by the ratio that should reach the 30 fps target (pixels ∝ scale²), then a short
  // settle. Headroom for 3 s in a row → scale up one small step. Scales are quantised to 0.05 so the render targets
  // are not reallocated for nothing.
  const TARGET = 1000 / 31;        // ms: aim a little above 30 fps
  const SLOW = 1000 / 28;          // ms: below ~28 fps → act
  const FAST = 1000 / 45;          // ms: above ~45 fps → headroom
  const win = [];
  let winT = 0, settle = 2, goodT = 0, slowAtFloorT = 0;
  function reset(s = 0.75) { win.length = 0; winT = 0; settle = s; goodT = 0; slowAtFloorT = 0; }
  q.resetAdaptive = reset;
  const quant = (s) => Math.round(s * 20) / 20;
  function apply(s) {
    s = clamp(quant(s), q.minScale, q.maxScale);
    if (Math.abs(s - q.scale) < 0.01) return false;
    q.scale = q.pixelRatio = s;
    G.bus.emit('quality:change', q);
    return true;
  }
  // Called every frame with the real (unclamped) frame time in seconds.
  q.sample = (dtReal) => {
    if (document.hidden || !(dtReal > 0)) return;
    if (dtReal > 0.5) { reset(0.5); return; }          // tab switch / loading stall: not a performance signal
    if (settle > 0) { settle -= dtReal; return; }      // let a resize take effect first
    win.push(dtReal * 1000); winT += dtReal;
    if (winT < 0.5 || win.length < 6) return;
    const sorted = win.slice().sort((a, b) => a - b);
    const med = sorted[sorted.length >> 1];
    const avg = winT * 1000 / win.length;
    q.frameMs = avg; q.fps = 1000 / avg; q.medianMs = med;
    win.length = 0; winT = 0;
    if (!q.adaptive) return;
    if (med > SLOW) {
      goodT = 0;
      if (q.scale > q.minScale + 0.01) {
        // pixels needed ∝ TARGET/med; never drop more than 30 % of the scale in one step
        const k = clamp(Math.sqrt(TARGET / med), 0.7, 0.95);
        if (apply(q.scale * k)) { settle = 0.6; return; }
      }
      // at the floor and still slow for 3 s: bloom off (its chain is ~6 extra passes)
      slowAtFloorT += 0.5;
      if (slowAtFloorT >= 3 && q.bloom) { q.bloom = false; q.bloomAuto = false; slowAtFloorT = 0; settle = 1; G.bus.emit('quality:change', q); }
    } else if (med < FAST) {
      slowAtFloorT = 0;
      goodT += 0.5;
      if (goodT >= 3) {
        goodT = 0;
        if (!q.bloom && !q.bloomAuto) { q.bloom = true; q.bloomAuto = true; settle = 1; G.bus.emit('quality:change', q); }
        else if (q.scale < q.maxScale - 0.01 && apply(q.scale + 0.05)) settle = 1.5;
      }
    } else { goodT = Math.max(0, goodT - 0.5); slowAtFloorT = 0; }
  };
  return q;
}
export { TIERS };
