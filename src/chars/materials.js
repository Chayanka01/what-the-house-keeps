// CHARS — materials: one skin + one cloth material per figure (vertex colour / roughness / sway / emit),
// wrap-lit "subsurface-ish" skin, wet sheen, lightning rim, procedural detail normal maps.
import * as THREE from 'three';
import { rng, vnoise, fbm, clamp, smooth, gauss, TAU } from './geo.js';

// Module config (index.js sets the quality tier before anything is built).
export const cfg = { tier: 'med' };

// Shared by every character material.
export const shared = {
  uTime: { value: 0 },
  uFlash: { value: 0 },                       // lightning pulse 0..n
  uFlashDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() }, // view space, updated per frame
};

const texCache = {};
const SRGB_LUT = new Uint8Array(8193);
for (let i = 0; i <= 8192; i++) { const x = i / 8192; SRGB_LUT[i] = Math.round((x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055) * 255); }

function heightToNormal(h, W, H, strength, wrap = true) {
  const data = new Uint8Array(W * H * 4);
  const at = (x, y) => {
    if (wrap) { x = (x + W) % W; y = (y + H) % H; } else { x = clamp(x, 0, W - 1); y = clamp(y, 0, H - 1); }
    return h[y * W + x];
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * W + x) * 4;
    data[i] = (-dx / l * 0.5 + 0.5) * 255; data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; data[i + 2] = (1 / l * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// Cloth: weave + creases + vertical drape folds, tileable 256².
export function clothNormal() {
  if (texCache.cloth) return texCache.cloth;
  const W = 256, H = 256, h = new Float32Array(W * H);
  const r = rng(11);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    let a = 0;
    a += 0.06 * Math.sin((u * 5 + 0.6 * fbmT(u, v, 3)) * TAU) * (0.5 + 0.5 * Math.sin(v * TAU * 2 + u * 9));        // faint drape (the mesh carries the real folds)
    a += 0.04 * Math.sin((u * 64) * TAU) * Math.sin((v * 64) * TAU);                                            // weave
    a += 0.32 * fbmT(u, v, 6) + 0.12 * fbmT(u + 0.37, v * 1.0, 14);                                                // creases + crumple
    h[y * W + x] = a;
  }
  // a few sharp creases
  for (let k = 0; k < 18; k++) {
    let x = r() * W, y = r() * H; const ang = (r() - 0.5) * 1.2 + (r() < 0.5 ? 0 : Math.PI / 2); const len = 20 + r() * 60;
    for (let s = 0; s < len; s++) {
      const xi = Math.floor(x + Math.cos(ang) * s + W) % W, yi = Math.floor(y + Math.sin(ang) * s + H) % H;
      for (let d = -2; d <= 2; d++) { const xx = (xi + d + W) % W; h[yi * W + xx] -= 0.1 * (1 - Math.abs(d) / 3); }
    }
  }
  return (texCache.cloth = heightToNormal(h, W, H, 2.2));
}
function fbmT(u, v, f) { // tileable-ish fbm via torus mapping
  const a = u * TAU, b = v * TAU;
  return fbm(Math.cos(a) * f / 3 + 10, Math.sin(a) * f / 3 + 10, Math.cos(b) * f / 3 + Math.sin(b) * f / 3, 3);
}

// Skin: 512x512. Top half = head (equirect, u: lon front at 0.5, v: lat 0 top → 0.5 chin/neck); bottom half: tileable pores.
export function skinNormal(old = false) {
  const key = old ? 'skinOld' : 'skin';
  if (texCache[key]) return texCache[key];
  const W = 512, H = 512, h = new Float32Array(W * H);
  const r = rng(old ? 77 : 33);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    let a = 0.06 * vnoise(x * 0.9, y * 0.9, 1.7) + 0.04 * vnoise(x * 0.35, y * 0.35, 3.1);
    h[y * W + x] = a;
  }
  // head features (top half). lat t = v*2 (0 top .. 1 bottom of head grid), lon phi = (u-0.5)*2pi
  // line in texture fractions (u,v over the whole 512² map)
  const line = (u0, v0, u1, v1, depth, width) => {
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const t = i / n; const uu = (u0 + (u1 - u0) * t) * W, vv = (v0 + (v1 - v0) * t) * H;
      const amp = Math.sin(t * Math.PI);
      for (let dy = -width * 2; dy <= width * 2; dy++) for (let dx = -width * 2; dx <= width * 2; dx++) {
        const xx = Math.round(uu + dx), yy = Math.round(vv + dy);
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const d2 = dx * dx + dy * dy;
        h[yy * W + xx] -= depth * amp * Math.exp(-d2 / (2 * width * width)) * 0.25;
      }
    }
  };
  // head features: lat (0 top .. 1 bottom of head grid) maps to v = lat * 0.5
  const hl = (u0, l0, u1, l1, d, w) => line(u0, l0 * 0.5, u1, l1 * 0.5, d, w);
  const k = old ? 1.0 : 0.25;
  for (let i = 0; i < (old ? 5 : 2); i++) { const l = 0.30 + i * 0.016; hl(0.44 + r() * 0.01, l, 0.56 - r() * 0.01, l + (r() - 0.5) * 0.008, 1.2 * k, 1.4); }
  for (const s of [-1, 1]) {
    hl(0.5 + s * 0.026, 0.56, 0.5 + s * 0.05, 0.665, 2.2 * k + 0.5, 2.0);            // nasolabial
    if (old) for (let i = 0; i < 4; i++) hl(0.5 + s * 0.095, 0.455 + i * 0.012, 0.5 + s * (0.125 + r() * 0.01), 0.44 + i * 0.022, 1.0, 1.0); // crow's feet
    hl(0.5 + s * 0.035, 0.505, 0.5 + s * 0.08, 0.50, 1.4 * k + 0.3, 1.6);            // under-eye
    if (old) hl(0.5 + s * 0.03, 0.525, 0.5 + s * 0.085, 0.535, 1.1, 1.3);
    if (old) hl(0.5 + s * 0.05, 0.67, 0.5 + s * 0.058, 0.77, 1.4, 1.8);               // marionette
    if (old) for (let i = 0; i < 3; i++) hl(0.5 + s * (0.02 + i * 0.03), 0.86, 0.5 + s * (0.025 + i * 0.03), 0.99, 1.2, 1.5); // neck cords
  }
  if (old) for (let i = 0; i < 7; i++) hl(0.5 - 0.02 + (i - 3) * 0.006, 0.625, 0.5 - 0.02 + (i - 3) * 0.006 + 0.002, 0.655, 0.35, 0.8); // lip lines
  // bottom half: knuckle creases & fine lines (tileable-ish area used by hands/feet/limbs)
  for (let i = 0; i < 160; i++) { const x0 = r(), y0 = 0.52 + r() * 0.46; line(x0, y0, x0 + (r() - 0.5) * 0.05, y0 + (r() - 0.5) * 0.012, old ? 0.9 : 0.4, 1.0); }
  const t = heightToNormal(h, W, H, old ? 3.2 : 2.4, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (texCache[key] = t);
}

// Soft round sprite for drips / bubbles.
export function dropSprite() {
  if (texCache.drop) return texCache.drop;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(220,230,255,0.7)'); gr.addColorStop(1, 'rgba(200,210,230,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache.drop = t);
}

const VERT_PARS = /* glsl */`
attribute float aRough; attribute float aSway; attribute float aEmit;
varying float vRough; varying float vEmit;
uniform float uTime; uniform float uSwayAmp; uniform vec3 uWind;
`;
const VERT_SWAY = /* glsl */`
vRough = aRough; vEmit = aEmit;
{
  float sw = aSway * uSwayAmp;
  if (sw > 0.0) {
    vec3 p = position;
    float n1 = sin(uTime * 1.3 + p.y * 5.0 + p.x * 3.0) + 0.6 * sin(uTime * 2.3 + p.z * 7.0 - p.y * 4.0);
    float n2 = cos(uTime * 1.1 + p.x * 6.0 + p.y * 3.0) + 0.5 * sin(uTime * 3.1 + p.y * 9.0 + p.z * 2.0);
    transformed += (vec3(n1 * 0.010, n2 * 0.003, n2 * 0.010) + uWind) * sw;
  }
}
`;
const FRAG_PARS = /* glsl */`
varying float vRough; varying float vEmit;
uniform float uTime; uniform float uFlash; uniform vec3 uFlashDir; uniform float uSelf; uniform vec3 uEmitColor;
uniform float uRim; uniform vec3 uSSS; uniform float uWrap; uniform float uSpecK; uniform vec3 uSelfDir;
`;
const FRAG_LIGHT_EXTRA = /* glsl */`
{
  vec3 nV = normal;
  float fl = max(dot(nV, uFlashDir), 0.0) * 0.8 + 0.2 * pow(1.0 - saturate(dot(nV, geometryViewDir)), 2.0);
  reflectedLight.indirectDiffuse += material.diffuseColor * uFlash * fl * vec3(0.62, 0.74, 1.0);
  reflectedLight.indirectSpecular += uFlash * 0.25 * pow(max(dot(reflect(-geometryViewDir, nV), uFlashDir), 0.0), 24.0) * vec3(0.7, 0.8, 1.0) * (1.0 - material.roughness);
  float self = uSelf * (0.2 + 0.8 * max(dot(nV, uSelfDir), 0.0));
  reflectedLight.indirectDiffuse += material.diffuseColor * self;
  reflectedLight.indirectSpecular += uSelf * 0.6 * pow(max(dot(nV, normalize(uSelfDir + vec3(0.0, 0.0, 1.0))), 0.0), 40.0) * (1.0 - material.roughness);
  float rim = pow(1.0 - saturate(dot(nV, geometryViewDir)), 3.0);
  reflectedLight.indirectDiffuse += material.diffuseColor * rim * uRim;
}
`;
// Near-field exposure: the torch is on the camera, so a figure < 2 m away is lit 4-10x harder than the room behind
// it and blows out to a flat white mask (the 'doll' look). Pull direct light down close up so the shading, the
// painted detail and the normal map survive; the room stays as it is (eye adaptation, roughly).
const NEAR_K = /* glsl */`
{ float nearK = clamp(pow(length(vViewPosition) / 2.4, 1.5), 0.1, 1.0);
  reflectedLight.directDiffuse *= nearK; reflectedLight.directSpecular *= mix(0.35, 1.0, nearK); }
`;
const SKIN_DIRECT = /* glsl */`
	float ndlRaw = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ndlRaw );
	vec3 irradiance = dotNL * directLight.color;
	{
		float wrapd = saturate( ( ndlRaw + uWrap ) / ( 1.0 + uWrap ) );
		reflectedLight.directDiffuse += ( wrapd - dotNL ) * directLight.color * uSSS * BRDF_Lambert( material.diffuseColor );
	}`;

/**
 * kind: 'skin' | 'cloth' | 'fx'
 * opts: { normalMap, normalScale, sss:[r,g,b], wrap, rim, envFlat }
 */
/** A per-figure key light without a real light (no shader recompiles): view-space direction toward the light. */
export function setSelfLight(avatar, k, dir = null, clothK = 0.35) {
  for (const mt of avatar?.mats || []) {
    const u = mt.userData?.u; if (!u?.uSelf) continue;
    u.uSelf.value = k * (mt.side === THREE.DoubleSide ? clothK : 1);
    if (dir) u.uSelfDir.value.copy(dir).normalize(); else u.uSelfDir.value.set(0, 0, 1);
  }
}

export function makeCharMaterial(kind, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0,
    side: kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (opts.map) { m.map = opts.map; m.color.setScalar(1 / 0.88); } // skinAlbedo packs ×0.88
  if (opts.normalMap) { m.normalMap = opts.normalMap; m.normalScale = new THREE.Vector2(opts.normalScale ?? 0.6, opts.normalScale ?? 0.6); }
  const u = {
    uSwayAmp: { value: opts.sway ?? 1 }, uWind: { value: new THREE.Vector3() },
    uSelf: { value: 0 }, uSelfDir: { value: new THREE.Vector3(0, 0, 1) }, uEmitColor: { value: new THREE.Color(opts.emitColor ?? 0xfff1d8).multiplyScalar(opts.emitIntensity ?? 0) },
    uSpecK: { value: opts.specK ?? (kind === 'cloth' ? 0.4 : 0.8) }, uRim: { value: opts.rim ?? 0.0 }, uSSS: { value: new THREE.Color().fromArray(opts.sss || [0.9, 0.45, 0.35]) }, uWrap: { value: opts.wrap ?? 0.5 },
  };
  m.userData.u = u;
  const isSkin = kind === 'skin';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_SWAY);
    let fs = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRough, 0.04, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vEmit * uEmitColor;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= uSpecK; material.specularF90 = mix(uSpecK, 1.0, 0.45);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + NEAR_K + FRAG_LIGHT_EXTRA);
    if (isSkin) {
      const chunk = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        '\tfloat dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;', SKIN_DIRECT);
      fs = fs.replace('#include <lights_physical_pars_fragment>', chunk);
    }
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'wthk-char-' + kind + (m.normalMap ? '-n' : '') + (m.map ? '-m' : '');
  return m;
}

// Skin albedo detail (multiplies the vertex colour). Same layout as skinNormal: rows 0..H/2 = head (equirect,
// u: longitude with the face at 0.5, v: 0 crown .. 1 under the chin), rows H/2..H = limbs (mottle only).
// Vertex colours alone are too coarse for a face: this paints brows, lips, the mouth line, nostrils, socket
// shading, lid creases, under-eye bags and blotchy skin, so faces stop reading as mannequins.
// o: { fem, old, child, ghost, brows, mouthOpen, gaunt, tier }
export function skinAlbedo(o = {}) {
  const mo = Math.round((o.mouthOpen || 0) * 4) / 4;
  const N = o.tier === 'low' ? 512 : 1024;
  const key = ['alb', o.fem ? 'f' : 'm', o.old ? 'o' : '', o.child ? 'c' : '', o.ghost ? 'g' : '', o.brows ? 'b' : '', mo, Math.round((o.gaunt || 0) * 4), N].join(':');
  if (texCache[key]) return texCache[key];
  const W = N, H = N, data = new Uint8Array(W * H * 4);
  const ghost = !!o.ghost, old = !!o.old || ghost, fem = !!o.fem, child = !!o.child;
  // PERF: linear→sRGB byte through a lookup table (3 Math.pow per pixel were a quarter of this function's time)
  const toS = (x) => SRGB_LUT[((x < 0 ? 0 : x > 1 ? 1 : x) * 8192 + 0.5) | 0];
  // a small tile of noise reused for the limbs and the back of the head
  const T = 128, tile = new Float32Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const a = (x / T) * TAU, b = (y / T) * TAU;
    tile[y * T + x] = 0.6 * vnoise(Math.cos(a) * 3 + 9, Math.sin(a) * 3, Math.cos(b) * 3 + Math.sin(b) * 2) + 0.4 * vnoise(Math.cos(a) * 11, Math.sin(a) * 11 + 4, Math.cos(b) * 7 + Math.sin(b) * 9);
  }
  const eyeX = 0.355, eyeY = 0.095;
  const mw = (fem ? 0.155 : 0.17) * (child ? 0.85 : 1);
  const my = -0.42 - mo * 0.03;
  const lipCol = ghost ? [0.66, 0.64, 0.74] : old ? [0.8, 0.66, 0.68] : fem ? [0.8, 0.52, 0.52] : [0.82, 0.6, 0.58];
  const browW = fem || child ? 0.018 : 0.026;
  for (let r = 0; r < H; r++) {
    const vy = (r + 0.5) / H;
    for (let cI = 0; cI < W; cI++) {
      let R = 1, G = 1, B = 1;
      const tn = tile[(r % T) * T + (cI % T)];
      if (vy >= 0.5) { // limbs: blotchy skin, faint veins on the dead
        const k = 1 + 0.09 * tn;
        R = k * (1 + 0.03 * tn); G = k; B = k * (1 - 0.02 * tn);
        if (ghost) { const vn = Math.pow(1 - Math.abs(tile[((r * 3) % T) * T + ((cI * 2 + 17) % T)]), 14); R *= 1 - 0.18 * vn; G *= 1 - 0.14 * vn; B *= 1 - 0.05 * vn; }
      } else {
        const u = (cI + 0.5) / W, v = vy * 2;
        const ph = (u - 0.5) * TAU, th = v * Math.PI;
        const st = Math.sin(th);
        const x = Math.sin(ph) * st, y = Math.cos(th), z = Math.cos(ph) * st;
        let k = 1 + 0.07 * tn;
        R = k; G = k; B = k;
        if (z > -0.1) {
          const fz = smooth(-0.1, 0.3, z);
          const n2 = vnoise(x * 22, y * 22, z * 22), n1 = vnoise(x * 6 + 3, y * 6, z * 6);
          // blotches, broken capillaries on the living (nose, cheeks), grey on the dead
          const blot = 0.06 * n1 + 0.035 * n2;
          R *= 1 + blot; G *= 1 + blot * 0.9; B *= 1 + blot * 0.8;
          if (!ghost) {
            const red = gauss(x * x * 2 + (y + 0.17) ** 2 * 3, 0.09) * 0.6 + gauss((Math.abs(x) - 0.48) ** 2 + (y + 0.1) ** 2 * 1.5, 0.13) * (0.5 + 0.5 * n1);
            R *= 1 + 0.1 * red * fz; G *= 1 - 0.06 * red * fz; B *= 1 - 0.07 * red * fz;
          }
          let dark = 0, violet = 0;
          for (const sg of [-1, 1]) {
            const dx = x - sg * eyeX, dy = y - eyeY, ax = dx * sg; // ax > 0: outer corner
            // the socket: a soft shadow round the eye, deeper on the old and the dead
            dark = Math.max(dark, gauss(dx * dx + dy * dy * 1.3, 0.13) * (ghost ? 0.62 : old ? 0.42 : 0.2));
            // lid crease (an arc above the eye) and the lash line
            const arcY = eyeY + 0.085 + 0.025 * (1 - Math.min(1, (dx / 0.15) ** 2));
            if (Math.abs(dx) < 0.17) {
              const e = 1 - smooth(0.11, 0.17, Math.abs(dx));
              dark = Math.max(dark, gauss((y - arcY) ** 2, 0.008) * e * (old ? 0.55 : 0.35));
              // under-eye bag / tear trough
              const bagY = eyeY - 0.08 - 0.02 * smooth(0.0, 0.12, -ax);
              const bag = gauss((y - bagY) ** 2, old ? 0.02 : 0.012) * e;
              dark = Math.max(dark, bag * (ghost ? 0.55 : old ? 0.4 : 0.14));
              violet = Math.max(violet, bag);
            }
            // brows: hair strokes along the brow ridge
            if (o.brows) {
              const ax2 = Math.abs(x);
              if (x * sg > 0.1 && ax2 < 0.64) {
                const by = 0.255 + (fem ? 0.035 : 0.02) * Math.sin(smooth(0.6, 0.12, ax2) * Math.PI) * 1.1 - 0.02 * smooth(0.35, 0.6, ax2);
                const wdt = browW * (0.45 + 0.55 * smooth(0.62, 0.2, ax2)) * (1 - 0.3 * smooth(0.14, 0.1, ax2));
                const inB = 1 - smooth(wdt * 0.55, wdt, Math.abs(y - by + 0.004));
                const hairs = 0.55 + 0.45 * Math.abs(vnoise(ax2 * 180 + (y - by) * 60, y * 40, 1.7));
                dark = Math.max(dark, inB * hairs * 0.93 * smooth(0.64, 0.5, ax2) * smooth(0.08, 0.14, ax2));
              }
            }
            // nostrils and the alar crease
            dark = Math.max(dark, gauss((x - sg * 0.052) ** 2 * 2.5 + (y + 0.245) ** 2 * 7, 0.022) * 0.85);
            const alar = gauss((Math.hypot(x - sg * 0.1, (y + 0.2) * 1.2) - 0.055) ** 2, 0.008);
            dark = Math.max(dark, alar * 0.25 * smooth(0.04, 0.09, x * sg));
            // nasolabial fold: from the nose wing toward the mouth corner
            {
              const t = clamp((-0.24 - y) / 0.24, 0, 1);
              const lx = sg * (0.11 + 0.1 * t + 0.02 * t * t);
              const nl = gauss((x - lx) ** 2, 0.012) * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.9 + 0.2) * (y < -0.22 ? 1 : 0);
              dark = Math.max(dark, nl * (child ? 0.05 : old ? 0.5 : 0.18 + 0.2 * (o.gaunt || 0)));
            }
            // marionette lines on the old
            if (old) { const t = clamp((my - y) / 0.25, 0, 1); dark = Math.max(dark, gauss((x - sg * (mw + 0.01 + 0.03 * t)) ** 2, 0.01) * (y < my ? 1 : 0) * (1 - t) * 0.4); }
          }
          // lips
          const ex = 1 - (x / mw) ** 2;
          if (ex > 0) {
            const e = Math.sqrt(ex);
            const upT = my + (0.05 + 0.01 * (fem ? 1 : 0)) * e * (1 - 0.25 * gauss(x * x, 0.03)) + 0.012 * gauss(x * x, 0.03);
            const loB = my - (0.065 + mo * 0.06) * e;
            const lipA = smooth(upT + 0.012, upT - 0.006, y) * smooth(loB - 0.014, loB + 0.008, y) * smooth(1, 0.75, Math.abs(x) / mw + 0.0);
            R *= 1 + (lipCol[0] - 1) * lipA; G *= 1 + (lipCol[1] - 1) * lipA; B *= 1 + (lipCol[2] - 1) * lipA;
            // vermilion border (a thin lighter rim on the upper lip of the living)
            // the mouth line / opening: darkest at the corners
            const mh = 0.006 + mo * 0.045;
            const mouth = gauss((y - my) ** 2, mh * mh + 0.00002) * smooth(1.0, 0.8, Math.abs(x) / mw);
            dark = Math.max(dark, Math.min(1, mouth * (0.78 + 0.18 * smooth(0.4, 1, Math.abs(x) / mw) + mo * 0.25)));
          }
          // philtrum, chin shadow, under the jaw
          dark = Math.max(dark, gauss(x * x, 0.016) * smooth(my + 0.06, my + 0.09, y) * smooth(-0.24, -0.29, y) * 0.12);
          dark = Math.max(dark, smooth(-0.72, -0.92, y) * 0.3 * (1 - smooth(0.2, -0.2, z)));
          // the dead: veins at the temples and forehead, mottled grey-blue under the eyes and round the mouth
          if (ghost) {
            const vn = Math.pow(1 - Math.abs(vnoise(x * 9 + 5, y * 9, z * 9)), 16) + 0.6 * Math.pow(1 - Math.abs(vnoise(x * 17, y * 17 + 3, z * 17)), 20);
            const where = smooth(0.25, 0.6, Math.abs(x)) * smooth(-0.2, 0.2, y) + smooth(0.35, 0.6, y);
            R *= 1 - 0.3 * vn * where; G *= 1 - 0.24 * vn * where; B *= 1 - 0.1 * vn * where;
            const rim = gauss(x * x * 0.8 + (y - my) ** 2 * 3, 0.1);
            R *= 1 - 0.12 * rim; G *= 1 - 0.08 * rim;
          }
          dark *= fz;
          R *= 1 - dark; G *= 1 - dark * 0.97; B *= 1 - dark * 0.95;
          if (violet) { const vv = violet * fz * (ghost ? 0.14 : old ? 0.08 : 0.04); R *= 1 - vv; G *= 1 - vv * 1.3; B *= 1 + vv * 0.2; }
        }
      }
      const i = (r * W + cI) * 4;
      // pack: the map multiplies the vertex colour; >1 is allowed up to 1.0 only, so scale the whole map by 0.88
      data[i] = toS(R * 0.88); data[i + 1] = toS(G * 0.88); data[i + 2] = toS(B * 0.88); data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (texCache[key] = t);
}
