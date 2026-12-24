// Post-processing GLSL (ENGINE). Ported from the previous build (docs/old_shaders.js).
// GLSL for the post pipeline. All passes draw one fullscreen triangle.

export const fullscreenVert = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Bright-pass + 4-tap downsample with Karis average (kills fireflies) and a soft knee.
export const prefilterFrag = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;      // texel size of tSrc
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 karis(vec3 c) { return c / (1.0 + lum(c)); }
void main() {
  vec3 a = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  vec3 b = texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  vec3 d = texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  float wa = 1.0 / (1.0 + lum(a)), wb = 1.0 / (1.0 + lum(b)), wc = 1.0 / (1.0 + lum(c)), wd = 1.0 / (1.0 + lum(d));
  vec3 s = (a * wa + b * wb + c * wc + d * wd) / max(wa + wb + wc + wd, 1e-4);
  s = min(s, vec3(64.0));
  float br = max(s.r, max(s.g, s.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(s * contrib, 1.0);
}`;

// Dual-filter (Kawase) downsample.
export const downFrag = /* glsl */`
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 h = uTexel;
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - h).rgb;
  s += texture2D(tSrc, vUv + h).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb;
  s += texture2D(tSrc, vUv - vec2(h.x, -h.y)).rgb;
  gl_FragColor = vec4(s * 0.125, 1.0);
}`;

// Dual-filter upsample (tent) + add the matching down level.
export const upFrag = /* glsl */`
precision highp float;
uniform sampler2D tSrc;   // smaller, accumulated
uniform sampler2D tBase;  // this level's downsample
uniform vec2 uTexel;      // texel of tSrc
uniform float uRadius;
varying vec2 vUv;
void main() {
  vec2 h = uTexel * 0.5 * uRadius;
  vec3 s = texture2D(tSrc, vUv + vec2(-2.0 * h.x, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, 2.0 * h.y)).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(2.0 * h.x, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, -2.0 * h.y)).rgb;
  s += texture2D(tSrc, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
  gl_FragColor = vec4(s / 12.0 + texture2D(tBase, vUv).rgb, 1.0);
}`;

// The one combined final pass: FXAA, chromatic aberration, bloom + lens dirt, exposure,
// white balance, tonemapping, grade, user brightness, vignette, grain, dither,
// "taken" distortion, glitch/tear, fade.
export const finalFrag = /* glsl */`
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tDirt;
uniform vec2 uRes;
uniform float uTime;
uniform float uExposure;
uniform float uBloom;
uniform float uDirt;
uniform float uCA;
uniform float uVignette;
uniform float uGrain;
uniform float uFade;
uniform vec3 uFadeColor;
uniform float uTaken;
uniform float uGlitch;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uLift;
uniform vec3 uGamma;
uniform vec3 uGain;
uniform vec3 uTint;
uniform float uUserGamma;
uniform float uFxaa;
uniform float uHasBloom;
uniform float uToneMap;   // 0 ACES, 1 AgX
varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float lumT(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }

vec3 sceneAA(vec2 uv) {
  vec3 rgbM = texture2D(tScene, uv).rgb;
  if (uFxaa < 0.5) return rgbM;
  vec2 px = 1.0 / uRes;
  vec3 rgbNW = texture2D(tScene, uv + vec2(-1.0, -1.0) * px).rgb;
  vec3 rgbNE = texture2D(tScene, uv + vec2( 1.0, -1.0) * px).rgb;
  vec3 rgbSW = texture2D(tScene, uv + vec2(-1.0,  1.0) * px).rgb;
  vec3 rgbSE = texture2D(tScene, uv + vec2( 1.0,  1.0) * px).rgb;
  float lNW = lumT(rgbNW), lNE = lumT(rgbNE), lSW = lumT(rgbSW), lSE = lumT(rgbSE), lM = lumT(rgbM);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.0312, lMax * 0.125)) return rgbM;
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * px;
  vec3 rgbA = 0.5 * (texture2D(tScene, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tScene, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tScene, uv - dir * 0.5).rgb + texture2D(tScene, uv + dir * 0.5).rgb);
  float lB = lumT(rgbB);
  return (lB < lMin || lB > lMax) ? rgbA : rgbB;
}

// ACES fitted (Stephen Hill)
vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = IN * c;
  c = RRTAndODTFit(c);
  return clamp(OUT * c, 0.0, 1.0);
}
// AgX (minimal, Troy Sobotka / three.js r170)
vec3 agxContrast(vec3 x) {
  vec3 x2 = x * x; vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx(vec3 c) {
  const mat3 IN = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
  const mat3 OUT = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  c = IN * max(c, vec3(1e-10));
  c = clamp(log2(c), -12.47393, 4.026069);
  c = (c + 12.47393) / 16.49999;
  c = agxContrast(c);
  c = OUT * c;
  return clamp(pow(max(c, vec3(0.0)), vec3(2.2)), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  float aspect = uRes.x / uRes.y;

  // "Taken": slow watery warp pulling toward the centre.
  if (uTaken > 0.001) {
    float r = length(cc * vec2(aspect, 1.0));
    uv += cc * sin(r * 14.0 - uTime * 2.6) * 0.018 * uTaken;
    uv += vec2(sin(uv.y * 23.0 + uTime * 1.9), cos(uv.x * 17.0 + uTime * 1.3)) * 0.005 * uTaken;
    uv = mix(uv, vec2(0.5), 0.06 * uTaken * (0.5 + 0.5 * sin(uTime * 0.7)));
  }
  // Glitch: horizontal tears in bands, jittering at 30 Hz.
  float tearMask = 0.0;
  if (uGlitch > 0.001) {
    float t = floor(uTime * 30.0);
    float band = floor(uv.y * mix(10.0, 48.0, hash12(vec2(t, 7.0))));
    float n = hash12(vec2(band, t));
    tearMask = step(1.0 - uGlitch * 0.45, n);
    uv.x += (hash12(vec2(band, t + 3.0)) - 0.5) * 0.16 * tearMask * uGlitch;
    uv.y += (hash12(vec2(t, 1.0)) - 0.5) * 0.01 * uGlitch;
  }

  vec3 col = sceneAA(uv);

  // Chromatic aberration (radial), stronger with glitch / taken.
  float ca = uCA * (1.0 + uGlitch * 8.0 + uTaken * 3.0);
  if (ca > 0.0001) {
    vec2 off = cc * dot(cc, cc) * ca * 0.05 + vec2(0.012 * tearMask * uGlitch, 0.0);
    float w = clamp(length(off) * uRes.x * 0.6, 0.0, 1.0);
    col.r = mix(col.r, texture2D(tScene, uv + off).r, w);
    col.b = mix(col.b, texture2D(tScene, uv - off).b, w);
  }

  if (uHasBloom > 0.5) {
    vec3 bloom = texture2D(tBloom, uv).rgb;
    col += bloom * uBloom;
    col += bloom * texture2D(tDirt, vUv).rgb * uDirt;
  }

  col *= uExposure * uTint;

  // Taken: drain colour toward drowned blue-grey.
  if (uTaken > 0.001) {
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(l) * vec3(0.55, 0.72, 0.86), 0.85 * uTaken);
    col *= 1.0 - 0.45 * uTaken;
  }

  col = uToneMap > 0.5 ? agx(col) : aces(col);
  col = toSRGB(col);

  // Grade in display space.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSaturation);
  col = (col - 0.5) * uContrast + 0.5;
  col = clamp(col, 0.0, 1.0);
  col = pow(col * uGain + uLift * (1.0 - col), uGamma);
  col = pow(max(col, vec3(0.0)), vec3(uUserGamma));

  // Vignette (aspect-correct, soft).
  float v = length(cc * vec2(aspect * 0.78, 1.0));
  col *= mix(1.0, smoothstep(0.95, 0.18, v), uVignette);

  // Glitch scanlines / dropouts.
  if (uGlitch > 0.001) {
    col *= 1.0 - 0.18 * uGlitch * step(0.5, fract(gl_FragCoord.y * 0.5));
    col = mix(col, col.gbr, tearMask * 0.35 * uGlitch);
  }

  // Film grain: luminance-weighted, animated.
  float g = hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 517.0) - 0.5;
  float lg = dot(col, vec3(0.333));
  col += g * uGrain * (1.0 - 0.7 * lg);
  // Dither against banding in the dark.
  col += (hash12(gl_FragCoord.xy * 1.37 + 11.0) - 0.5) / 255.0;

  col = mix(col, uFadeColor, clamp(uFade, 0.0, 1.0));
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
