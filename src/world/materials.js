// Material library. userData.span = metres per texture tile (used by the geometry kit for UVs).
import * as THREE from 'three';

export function makeEnvMap(renderer) {
  // tiny dark "room" environment for metals/mirrors/glass reflections
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050608);
  const add = (color, x, y, z, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m); };
  add(new THREE.Color(0.9, 0.62, 0.32).multiplyScalar(1.4), 0, 3, 0, 1.2);  // warm lamp above
  add(new THREE.Color(0.35, 0.45, 0.65), 4, 1, 0, 2.0);                     // cold window
  add(new THREE.Color(0.25, 0.32, 0.5), -3, 1.2, 3, 1.4);
  add(new THREE.Color(0.16, 0.12, 0.09), 0, -3, 0, 8);                       // floor
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.04);
  pm.dispose();
  return rt.texture;
}

export function makeMaterials(T, atlas, env, tier) {
  const M = {};
  const std = (key, p, span = 1, ud = {}) => {
    const m = new THREE.MeshStandardMaterial(p);
    m.shadowSide = THREE.DoubleSide;
    m.userData.span = span;
    Object.assign(m.userData, ud);
    m.name = key;
    M[key] = m;
    return m;
  };
  const t = (k) => T[k] || null;
  const ns = (s) => new THREE.Vector2(s, s);

  // ---- walls (span is per wall-height for plaster; geometry handles v)
  const plasterP = (color) => ({ map: t('plaster_a'), normalMap: t('plaster_n'), normalScale: ns(0.7), roughness: 0.93, color });
  std('plaster', plasterP(0xffffff), 3.4);
  std('plaster_warm', plasterP(new THREE.Color(1.0, 0.9, 0.76)), 3.4);
  std('plaster_blue', plasterP(new THREE.Color(0.76, 0.86, 0.96)), 3.4);
  std('plaster_green', plasterP(new THREE.Color(0.84, 0.94, 0.82)), 3.4);
  std('plaster_damp', plasterP(new THREE.Color(0.72, 0.72, 0.65)), 2.9);
  std('plaster_soot', plasterP(new THREE.Color(0.42, 0.38, 0.34)), 3.1);
  std('extwall', { map: t('extwall_a'), normalMap: t('extwall_n'), normalScale: ns(0.9), roughness: 0.95, color: new THREE.Color(0.74, 0.73, 0.7) }, 3.6);
  std('plinth', { map: t('redoxide_a'), normalMap: t('redoxide_n'), roughness: 0.9, color: new THREE.Color(0.55, 0.5, 0.48) }, 2.0);
  const dadoP = (map, color = 0xffffff) => ({ map: t(map), normalMap: t('dado_n'), normalScale: ns(0.6), roughness: 0.55, color });
  std('dado', dadoP('dado_teal_a'), 1.1);
  std('dado_red', dadoP('dado_red_a'), 1.1);
  std('dado_blue', dadoP('dado_blue_a'), 1.1);
  std('dado_damp', dadoP('dado_teal_a', new THREE.Color(0.75, 0.75, 0.68)), 1.1);
  std('dado_tile', { map: t('walltile_a'), roughness: 0.25, envMap: env, envMapIntensity: 0.4 }, 1.2);
  std('brickwall', { map: t('brick_a'), normalMap: t('brick_n'), roughness: 0.95 }, 1.6);

  // ---- floors / ceilings
  std('planks', { map: t('planks_a'), normalMap: t('planks_n'), roughnessMap: t('planks_r'), roughness: 1, envMap: env, envMapIntensity: 0.25 }, 1.6);
  std('tiles', { map: t('tiles_a'), normalMap: t('tiles_n'), roughnessMap: t('tiles_r'), roughness: 0.85, envMap: env, envMapIntensity: 0.3 }, 0.8);
  std('bathtiles', { map: t('bathtiles_a'), normalMap: t('bathtiles_n'), roughness: 0.35, envMap: env, envMapIntensity: 0.3 }, 1.2);
  std('redoxide', { map: t('redoxide_a'), normalMap: t('redoxide_n'), roughnessMap: t('redoxide_r'), roughness: 0.9, envMap: env, envMapIntensity: 0.35, color: new THREE.Color(0.5, 0.56, 0.58) }, 2.0); // aged, dulled red-oxide (not blood-bright)
  std('stone', { map: t('stone_a'), normalMap: t('stone_n'), roughnessMap: t('stone_r'), roughness: 1 }, 3.0);
  std('stone_wet', { map: t('stone_a'), normalMap: t('stone_n'), roughness: 0.35, color: new THREE.Color(0.6, 0.6, 0.6), envMap: env, envMapIntensity: 0.4 }, 3.0);
  std('brick', { map: t('brick_a'), normalMap: t('brick_n'), roughness: 0.95 }, 1.6);
  std('ceiling', { map: t('ceiling_a'), normalMap: t('ceiling_n'), roughness: 0.9 }, 1.6);
  std('joists', { map: t('wood_a'), normalMap: t('wood_n'), roughness: 0.9, color: new THREE.Color(0.55, 0.5, 0.45) }, 1.2);
  std('tin', { map: t('tin_a'), normalMap: t('tin_n'), normalScale: ns(1.2), roughness: 0.6, metalness: 0.3 }, 1.0);
  std('tin_under', { map: t('tin_a'), normalMap: t('tin_n'), normalScale: ns(1.2), roughness: 0.7, metalness: 0.2, color: new THREE.Color(0.45, 0.4, 0.38) }, 1.0);
  std('ground', { map: t('ground_a'), normalMap: t('ground_n'), roughnessMap: t('ground_r'), roughness: 1, envMap: env, envMapIntensity: 0.5, vertexColors: true }, 4.0);
  std('gravel', { map: t('ground_a'), normalMap: t('ground_n'), roughnessMap: t('ground_r'), roughness: 1, color: new THREE.Color(1.25, 1.2, 1.15), envMap: env, envMapIntensity: 0.5 }, 3.0);
  std('grass', { map: t('grass_a'), normalMap: t('grass_n'), roughness: 0.9 }, 2.0);
  std('foliage', { map: t('foliage_a'), normalMap: t('foliage_n'), roughness: 0.65, envMap: env, envMapIntensity: 0.3 }, 0.9);
  std('foliage_dark', { map: t('foliage_a'), normalMap: t('foliage_n'), roughness: 0.7, color: new THREE.Color(0.55, 0.6, 0.55) }, 1.5);
  std('rug', { map: t('rug_a'), roughness: 1 }, 1);
  std('runner', { map: t('runner_a'), roughness: 1 }, 1);

  // ---- wood & furniture
  std('wood', { map: t('wood_a'), normalMap: t('wood_n'), normalScale: ns(0.5), roughness: 0.55, envMap: env, envMapIntensity: 0.3 }, 1.0);
  std('wood_dark', { map: t('wood_a'), normalMap: t('wood_n'), normalScale: ns(0.5), roughness: 0.5, color: new THREE.Color(0.45, 0.38, 0.34), envMap: env, envMapIntensity: 0.35 }, 1.0);
  std('wood_raw', { map: t('wood_a'), normalMap: t('wood_n'), roughness: 0.9, color: new THREE.Color(1.5, 1.35, 1.15) }, 1.0);
  std('wood_grey', { map: t('wood_a'), normalMap: t('wood_n'), roughness: 0.95, color: new THREE.Color(0.9, 0.95, 1.05) }, 1.0);
  std('shutter', { map: t('dado_teal_a'), normalMap: t('wood_n'), roughness: 0.7, color: new THREE.Color(1.25, 1.35, 1.3) }, 1.0);
  std('cane', { map: t('wood_a'), normalMap: t('wood_n'), roughness: 0.7, color: new THREE.Color(1.9, 1.55, 1.1) }, 0.3);
  std('lacquer', { color: 0x050404, roughness: 0.22, envMap: env, envMapIntensity: 0.8 }, 1);
  std('leather', { map: t('grime'), color: new THREE.Color(0.08, 0.16, 0.1), roughness: 0.55, envMap: env, envMapIntensity: 0.4 }, 0.6);
  std('leather_brown', { map: t('grime'), color: new THREE.Color(0.22, 0.1, 0.05), roughness: 0.6, envMap: env, envMapIntensity: 0.3 }, 0.6);
  std('linen', { map: t('linen_a'), roughness: 0.95 }, 0.6);
  std('fabric_red', { map: t('linen_a'), roughness: 0.95, color: new THREE.Color(0.45, 0.08, 0.06) }, 0.6);
  std('fabric_dark', { map: t('linen_a'), roughness: 0.95, color: new THREE.Color(0.12, 0.1, 0.1) }, 0.6);
  std('fabric_green', { map: t('linen_a'), roughness: 0.95, color: new THREE.Color(0.2, 0.3, 0.22) }, 0.6);
  std('dustsheet', { map: t('linen_a'), roughness: 1, color: new THREE.Color(0.78, 0.76, 0.7) }, 1.2);
  std('oilskin', { map: t('grime'), color: new THREE.Color(0.05, 0.055, 0.05), roughness: 0.32, envMap: env, envMapIntensity: 0.6 }, 1.0);
  const net = std('net', { map: t('linen_a'), color: new THREE.Color(0.9, 0.88, 0.82), roughness: 1, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }, 0.3);
  net.userData.noShadow = true;
  // mosquito netting: sheer cotton gauze. Opacity follows the view angle (seen edge-on, a fold is many threads
  // deep, face-on you see through it), so every fold reads; a denser hem band at the bottom; dingy stains.
  const mosq = std('mosq', { map: t('grime'), color: new THREE.Color(0.95, 0.93, 0.85), roughness: 1, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }, 1.5);
  mosq.userData.noShadow = true;
  mosq.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
      float ndv = abs(dot(normalize(normal), normalize(vViewPosition)));
      float hy = vMapUv.y * 1.5;
      float hem = 1.0 - smoothstep(0.13, 0.15, hy);
      float seam = 1.0 - smoothstep(0.0, 0.012, abs(fract(vMapUv.x * 1.5 / 0.9) - 0.5) - 0.488);
      float weave = 0.85 + 0.3 * texture2D(map, vMapUv * 7.0).r;
      diffuseColor.a = clamp((0.12 + 0.5 * pow(1.0 - ndv, 2.2)) * weave + hem * 0.5 + seam * 0.12, 0.0, 0.88);
      outgoingLight *= 0.75 + 0.25 * ndv;
    }
    #include <opaque_fragment>`);
  };
  mosq.customProgramCacheKey = () => 'wthk-mosq';

  // ---- metals / ceramics
  std('brass', { color: new THREE.Color(0.78, 0.55, 0.24), metalness: 1, roughness: 0.38, roughnessMap: t('grime'), envMap: env, envMapIntensity: 1.2 }, 0.5);
  std('copper', { color: new THREE.Color(0.7, 0.35, 0.2), metalness: 1, roughness: 0.45, roughnessMap: t('grime'), envMap: env, envMapIntensity: 1.0 }, 0.5);
  std('iron', { color: new THREE.Color(0.1, 0.1, 0.1), metalness: 0.7, roughness: 0.65, roughnessMap: t('grime'), envMap: env, envMapIntensity: 0.6 }, 0.5);
  std('rust', { map: t('tin_a'), color: new THREE.Color(0.9, 0.75, 0.65), metalness: 0.4, roughness: 0.8 }, 0.8);
  std('steel', { color: new THREE.Color(0.32, 0.34, 0.33), metalness: 0.8, roughness: 0.4, roughnessMap: t('grime'), envMap: env, envMapIntensity: 0.8 }, 0.5);
  std('safe_green', { color: new THREE.Color(0.1, 0.16, 0.12), metalness: 0.5, roughness: 0.45, roughnessMap: t('grime'), envMap: env, envMapIntensity: 0.6 }, 0.5);
  std('chrome', { color: new THREE.Color(0.85, 0.85, 0.85), metalness: 1, roughness: 0.18, envMap: env, envMapIntensity: 1.3 }, 0.5);
  std('ceramic', { color: new THREE.Color(0.86, 0.85, 0.8), roughness: 0.18, roughnessMap: t('grime'), envMap: env, envMapIntensity: 0.8 }, 0.5);
  std('clay', { color: new THREE.Color(0.5, 0.25, 0.14), roughness: 0.9, map: t('grime') }, 0.6);
  std('rubber', { color: 0x0b0b0b, roughness: 0.85 }, 1);
  std('car_paint', { color: new THREE.Color(0.62, 0.6, 0.53), metalness: 0.25, roughness: 0.32, envMap: env, envMapIntensity: 1.0, map: t('grime') }, 2.0);
  std('car_glass', { color: 0x0a0d10, metalness: 0.2, roughness: 0.08, envMap: env, envMapIntensity: 1.4 }, 1);
  const mirror = std('mirror', { color: new THREE.Color(0.34, 0.33, 0.3), metalness: 1, roughness: 0.06, envMap: env, envMapIntensity: 1.6 }, 1);
  // old, foxed silvering. The torch sits right at the camera, so a perfect mirror would put the full GGX peak
  // (x100) of the torch into the frame and bloom the whole glass white: cap it to a hard small hot spot.
  mirror.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.9));'); };
  mirror.customProgramCacheKey = () => 'wthk-mirror';
  std('bark', { map: t('wood_a'), normalMap: t('wood_n'), roughness: 1, color: new THREE.Color(0.55, 0.52, 0.5) }, 1.5);
  std('banana', { map: t('foliage_a'), roughness: 0.6, color: new THREE.Color(1.3, 1.5, 1.0), side: THREE.DoubleSide }, 2.0);

  // vertex-coloured generic (books, bottles, small props)
  std('vc', { vertexColors: true, roughness: 0.75, roughnessMap: t('grime'), map: t('grime') }, 0.6);
  std('vc_gloss', { vertexColors: true, roughness: 0.25, envMap: env, envMapIntensity: 0.6 }, 0.6);
  std('paper', { color: new THREE.Color(0.78, 0.72, 0.6), roughness: 0.95, map: t('grime') }, 0.4);

  // canvas atlas (photos, portraits, clock face, drawings...)
  std('atlas', { map: atlas.texture, roughness: 0.7 }, 1);
  const decal = std('decal', { map: atlas.texture, roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 1);
  decal.userData.noShadow = true;
  std('photo_glass', { map: atlas.texture, roughness: 0.15, envMap: env, envMapIntensity: 0.5 }, 1);

  // ---- emissive / unlit
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 2.6, 1.3) }); bulb.name = 'bulb'; bulb.userData = { span: 1, noShadow: true, on: new THREE.Color(4.0, 2.6, 1.3), off: new THREE.Color(0.06, 0.05, 0.04) }; M.bulb = bulb;
  const shade = std('shade', { color: new THREE.Color(0.85, 0.6, 0.3), roughness: 0.5, emissive: new THREE.Color(0.9, 0.5, 0.18), emissiveIntensity: 0.6, side: THREE.DoubleSide }, 0.5);
  shade.userData.on = 0.6;
  const lampglass = std('lampglass', { color: new THREE.Color(0.9, 0.8, 0.6), roughness: 0.2, emissive: new THREE.Color(1.0, 0.62, 0.3), emissiveIntensity: 1.5, transparent: true, opacity: 0.75 }, 0.5);
  lampglass.userData.on = 1.5; lampglass.userData.noShadow = true;
  const flame = new THREE.MeshBasicMaterial({ map: atlas.texture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2.2, 1.6, 1.0) });
  flame.name = 'flame'; flame.userData = { span: 1, noShadow: true }; M.flame = flame;
  const headl = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.5, 4.2) }); headl.name = 'headlight'; headl.userData = { span: 1, noShadow: true, on: new THREE.Color(6, 5.5, 4.2), off: new THREE.Color(0.1, 0.1, 0.1) }; M.headlight = headl;
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.7, 0.9), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }); glow.name = 'doorglow'; glow.userData = { span: 1, noShadow: true }; M.doorglow = glow;
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 }); black.name = 'black'; black.userData = { span: 1 }; M.black = black;

  // water (flood room, well, puddles)
  const water = std('water', { color: new THREE.Color(0.03, 0.045, 0.04), roughness: 0.06, metalness: 0.1, normalMap: t('water_n'), normalScale: ns(0.35), envMap: env, envMapIntensity: 0.9, transparent: true, opacity: 0.9, depthWrite: true }, 2.5);
  water.userData.noShadow = true;
  // ---- merge targets: families of plain materials are folded into one vertex-coloured material each
  // at merge time (geom.Buckets), so a room's props cost a handful of draw calls, not twenty.
  std('vc_metal', { vertexColors: true, metalness: 1, roughness: 0.42, roughnessMap: t('grime'), envMap: env, envMapIntensity: 1.1 }, 0.5);
  std('vc_wood', { vertexColors: true, map: t('wood_a'), normalMap: t('wood_n'), normalScale: ns(0.5), roughness: 0.62, envMap: env, envMapIntensity: 0.3 }, 1.0);
  std('vc_fabric', { vertexColors: true, map: t('linen_a'), roughness: 0.97, side: THREE.DoubleSide }, 0.6);
  std('vc_plaster', { vertexColors: true, ...plasterP(0xffffff) }, 3.4);
  const C = (r, g, b) => new THREE.Color(r, g, b);
  M.__remap = {
    brass: ['vc_metal', C(0.78, 0.55, 0.24)], copper: ['vc_metal', C(0.7, 0.35, 0.2)], chrome: ['vc_metal', C(0.85, 0.85, 0.85)],
    steel: ['vc_metal', C(0.32, 0.34, 0.33)], iron: ['vc_metal', C(0.07, 0.07, 0.07)],
    ceramic: ['vc_gloss', C(0.86, 0.85, 0.8)], lacquer: ['vc_gloss', C(0.012, 0.01, 0.01)],
    paper: ['vc', C(0.78, 0.72, 0.6)], clay: ['vc', C(0.5, 0.25, 0.14)], rubber: ['vc', C(0.035, 0.035, 0.035)],
    leather: ['vc', C(0.08, 0.16, 0.1)], leather_brown: ['vc', C(0.22, 0.1, 0.05)],
    wood: ['vc_wood', C(1, 1, 1)], wood_dark: ['vc_wood', C(0.45, 0.38, 0.34)], wood_raw: ['vc_wood', C(1.5, 1.35, 1.15)],
    wood_grey: ['vc_wood', C(0.9, 0.95, 1.05)], cane: ['vc_wood', C(1.9, 1.55, 1.1)],
    linen: ['vc_fabric', C(1, 1, 1)], fabric_red: ['vc_fabric', C(0.45, 0.08, 0.06)], fabric_dark: ['vc_fabric', C(0.12, 0.1, 0.1)],
    fabric_green: ['vc_fabric', C(0.2, 0.3, 0.22)], dustsheet: ['vc_fabric', C(0.78, 0.76, 0.7)],
    black: ['vc', C(0.004, 0.004, 0.004)], rust: ['vc', C(0.36, 0.2, 0.11)], bark: ['vc_wood', C(0.55, 0.52, 0.5)], photo_glass: ['atlas', null],
    plaster: ['vc_plaster', C(1, 1, 1)], plaster_warm: ['vc_plaster', C(1.0, 0.9, 0.76)], plaster_blue: ['vc_plaster', C(0.76, 0.86, 0.96)],
    plaster_green: ['vc_plaster', C(0.84, 0.94, 0.82)], plaster_damp: ['vc_plaster', C(0.72, 0.72, 0.65)], plaster_soot: ['vc_plaster', C(0.42, 0.38, 0.34)],
  };
  const puddle = std('puddle', { color: new THREE.Color(0.02, 0.025, 0.03), roughness: 0.04, metalness: 0.2, normalMap: t('water_n'), normalScale: ns(0.15), envMap: env, envMapIntensity: 1.0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 2.5);
  puddle.userData.noShadow = true;
  return M;
}
