// Atmosphere: sky dome with clouds + lightning, fog per area, GPU rain (roof-masked, lit by torch /
// lightning / headlights), drifting ground mist, dust motes in the torch beam, window glass (lightning
// flashes, rivulets), moonlight shafts through windows, water surfaces (flood room, well, pocket).
import * as THREE from 'three';
import { ROOMS, WINDOWS, FLOOD_WATER, terrainY, EXT_WALK } from './layout.js';
import { mulberry } from './architecture.js';

export function createAtmos(ctx) {
  const { G, root, mats, T, tier, lighting } = ctx;
  const scene = G.scene;
  const U = { time: { value: 0 }, flash: { value: 0 }, rain: { value: 1 }, mist: { value: 0.6 } };
  const flashU = U.flash;
  const torch = { pos: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3(0, 0, -1) }, on: { value: 0 } };

  // ---------------------------------------------------------------- fog
  const fogExt = new THREE.Color(0x111a28), fogInt = new THREE.Color(0x060708);
  scene.fog = new THREE.FogExp2(fogExt.clone(), 0.04);
  scene.background = new THREE.Color(0x05070b);
  let interior = false, fogK = 0, mist = 0.6, rain = 1;

  // ---------------------------------------------------------------- sky dome
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { ...U, tClouds: { value: T.clouds || null }, moonDir: { value: lighting.moon.position.clone().sub(lighting.moon.target.position).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w*0.9999; }`,
    fragmentShader: `uniform sampler2D tClouds; uniform float time, flash; uniform vec3 moonDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = max(d.y, -0.2);
        vec2 uv = d.xz/(0.25+max(d.y,0.02))*0.22 + vec2(time*0.004, time*0.0015);
        float c = texture2D(tClouds, uv).r; float c2 = texture2D(tClouds, uv*2.3+vec2(time*0.006,0.)).r;
        float cl = smoothstep(0.25, 0.85, c*0.7+c2*0.45);
        float md = max(dot(d, moonDir), 0.);
        vec3 base = mix(vec3(0.020,0.026,0.038), vec3(0.008,0.010,0.016), smoothstep(0.,0.6,h));
        vec3 moonGlow = vec3(0.10,0.13,0.18)*pow(md, 18.)*(1.-cl*0.6) + vec3(0.05,0.06,0.08)*pow(md,4.);
        vec3 col = base + moonGlow + cl*vec3(0.035,0.04,0.05)*(0.6+pow(md,3.));
        col += flash*(vec3(0.55,0.62,0.8)*(0.25+cl*1.3) + vec3(0.4,0.45,0.6)*pow(1.-h,3.));
        col *= smoothstep(-0.2, 0.02, d.y)*0.85+0.15;
        gl_FragColor = vec4(col, 1.);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false; sky.userData.noPick = true;
  root.add(sky);

  // ---------------------------------------------------------------- roof mask (rain only where uncovered)
  const MX0 = -16, MZ0 = -26, MS = 0.25, MW = 128, MH = 160;
  const mask = new Uint8Array(MW * MH);
  const cover = (x0, z0, x1, z1, h) => {
    for (let j = Math.max(0, Math.floor((z0 - MZ0) / MS)); j < Math.min(MH, Math.ceil((z1 - MZ0) / MS)); j++)
      for (let i = Math.max(0, Math.floor((x0 - MX0) / MS)); i < Math.min(MW, Math.ceil((x1 - MX0) / MS)); i++) mask[j * MW + i] = Math.max(mask[j * MW + i], Math.round(h * 20));
  };
  cover(-10.9, -8.6, 10.9, 6.6, 7);
  for (const r of ROOMS) if (r.level === 'main' && !r.pocket && r.id !== 'courtyard') for (const q of r.rects) cover(q[0] - 0.3, q[1] - 0.3, q[2] + 0.3, q[3] + 0.3, r.id === 'verandah' ? 3.2 : r.id === 'passage' ? 2.9 : 6);
  const maskTex = new THREE.DataTexture(mask, MW, MH, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.needsUpdate = true;

  // ---------------------------------------------------------------- rain
  const N = tier === 'low' ? 3500 : tier === 'med' ? 7000 : 11000;
  const BOX = 22, HGT = 14;
  const rr = mulberry(77);
  const rp = new Float32Array(N * 2 * 3), rs = new Float32Array(N * 2 * 4);
  for (let i = 0; i < N; i++) {
    const sx = rr(), sz = rr(), ph = rr(), sp = 0.85 + rr() * 0.3;
    for (let k = 0; k < 2; k++) { rp.set([0, k, 0], (i * 2 + k) * 3); rs.set([sx, sz, ph, sp], (i * 2 + k) * 4); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('seed', new THREE.BufferAttribute(rs, 4));
  const head = ctx.lighting.head;
  const rainMat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...{ tPos: torch.pos, tDir: torch.dir, tOn: torch.on }, camP: { value: new THREE.Vector3() }, tMask: { value: maskTex },
      hPos: { value: head.position }, hOn: { value: 0 }, lampP: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, lampI: { value: new THREE.Vector4() } },
    vertexShader: `attribute vec4 seed; uniform float time, rain; uniform vec3 camP; uniform sampler2D tMask;
      uniform vec3 tPos, tDir, hPos; uniform float tOn, hOn, flash; uniform vec3 lampP[4]; uniform vec4 lampI;
      varying float vA;
      void main(){
        float B = ${BOX.toFixed(1)}, H = ${HGT.toFixed(1)};
        vec2 xz = mod(seed.xy*B - camP.xz + B*0.5, B) + camP.xz - B*0.5;
        float fall = 9.5*seed.w;
        float y = mod(seed.z*H - time*fall, H) + camP.y - H*0.45;
        float len = 0.32*seed.w;
        vec3 p = vec3(xz.x + position.y*0.03, y + position.y*len, xz.y + position.y*0.012);
        vec2 muv = (p.xz - vec2(${MX0.toFixed(1)}, ${MZ0.toFixed(1)}))/vec2(${(MW * MS).toFixed(1)}, ${(MH * MS).toFixed(1)});
        float roof = (muv.x>0. && muv.x<1. && muv.y>0. && muv.y<1.) ? texture2D(tMask, muv).r*255./20. : 0.;
        float vis = step(roof, p.y) * step(fract(seed.x*13.1+seed.y*7.7), rain);
        // lighting of the drop
        vec3 tv = p - tPos; float td = length(tv);
        float cone = smoothstep(0.86, 0.95, dot(tv/td, tDir)) * tOn * 9. / (1. + td*td*0.5);
        vec3 hv = p - hPos; float hd = length(hv);
        float hl = hOn * smoothstep(0.75, 0.92, dot(hv/hd, normalize(vec3(0.,-0.08,-1.)))) * 16. / (1. + hd*hd*0.06);
        float lamps = 0.;
        for (int i=0;i<4;i++){ vec3 lv = p - lampP[i]; lamps += lampI[i] / (1. + dot(lv,lv)*1.5); }
        float dc = length(p - camP);
        vA = vis * (0.07 + cone + hl + lamps*0.5 + flash*1.6) * smoothstep(0.3, 1.2, dc) * (1. - smoothstep(B*0.35, B*0.5, dc));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying float vA; void main(){ if (vA < 0.003) discard; gl_FragColor = vec4(vec3(0.62,0.68,0.78)*min(vA, 2.5), 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const rainMesh = new THREE.LineSegments(rg, rainMat);
  rainMesh.frustumCulled = false; rainMesh.userData.noPick = true; rainMesh.renderOrder = 5;
  root.add(rainMesh);

  // ---------------------------------------------------------------- ground mist (instanced billboards)
  const MN = tier === 'low' ? 26 : 46;
  const mistGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const mo = new Float32Array(MN * 4);
  const mr = mulberry(5);
  for (let i = 0; i < MN; i++) {
    let x, z;
    if (i < MN * 0.7) { x = -18 + mr() * 36; z = 9 + mr() * 33; } else { x = -14 + mr() * 28; z = -24 + mr() * 14; }
    if (i % 5 === 0) { x = -9 + mr() * 18; z = -17 + mr() * 8; }
    mo.set([x, terrainYsafe(x, z) + 0.4 + mr() * 0.9, z, 3 + mr() * 5], i * 4);
  }
  mistGeo.setAttribute('offset', new THREE.InstancedBufferAttribute(mo, 4));
  mistGeo.instanceCount = MN;
  const mistMat = new THREE.ShaderMaterial({
    uniforms: { ...U, tMist: { value: T.mist || null }, tPos: torch.pos, tDir: torch.dir, tOn: torch.on, ext: { value: 1 } },
    vertexShader: `attribute vec4 offset; uniform float time; varying vec2 vUv; varying float vA; varying vec3 vW;
      void main(){
        vUv = uv;
        vec3 c = offset.xyz + vec3(sin(time*0.05+offset.z)*1.5, 0., cos(time*0.04+offset.x)*1.2);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 w = c + right*position.x*offset.w*1.8 + vec3(0.,1.,0.)*position.y*offset.w*0.55;
        vW = w;
        vec4 mv = viewMatrix*vec4(w,1.);
        vA = smoothstep(1.0, 4.0, -mv.z) * (1. - smoothstep(30., 45., -mv.z));
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `uniform sampler2D tMist; uniform float mist, flash, time, ext; uniform vec3 tPos, tDir; uniform float tOn;
      varying vec2 vUv; varying float vA; varying vec3 vW;
      void main(){
        float m = texture2D(tMist, vUv*vec2(1.,1.) + vec2(time*0.01, 0.)).r;
        float edge = smoothstep(0.,0.35,vUv.x)*smoothstep(1.,0.65,vUv.x)*smoothstep(0.,0.4,vUv.y)*smoothstep(1.,0.5,vUv.y);
        vec3 tv = vW - tPos; float td = length(tv);
        float cone = smoothstep(0.82, 0.96, dot(tv/td, tDir)) * tOn * 3. / (1. + td*td*0.08);
        float a = m*edge*vA*mist*ext*0.22;
        vec3 col = vec3(0.32,0.36,0.42)*(0.18 + flash*2.2 + cone);
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false, fog: false,
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.frustumCulled = false; mistMesh.userData.noPick = true; mistMesh.renderOrder = 6;
  root.add(mistMesh);

  // ---------------------------------------------------------------- dust motes (lit by the torch)
  const DN = tier === 'low' ? 220 : 500;
  const dp = new Float32Array(DN * 3); const dr = mulberry(9);
  for (let i = 0; i < DN; i++) dp.set([dr(), dr(), dr()], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { ...U, camP: { value: new THREE.Vector3() }, tPos: torch.pos, tDir: torch.dir, tOn: torch.on, inside: { value: 1 }, px: { value: G.renderer.getPixelRatio() } },
    vertexShader: `uniform float time, px; uniform vec3 camP, tPos, tDir; uniform float tOn, inside, flash; varying float vA;
      void main(){
        float B = 7.;
        vec3 s = position*B + vec3(sin(time*0.11+position.y*40.)*0.25, -time*0.03, cos(time*0.09+position.x*40.)*0.25);
        vec3 p = mod(s - camP + B*0.5, B) + camP - B*0.5;
        vec3 tv = p - tPos; float td = length(tv);
        float cone = smoothstep(0.9, 0.97, dot(tv/td, tDir)) * tOn / (1. + td*td*0.25);
        vec4 mv = viewMatrix*vec4(p,1.);
        vA = (cone*1.3 + flash*0.15 + 0.012) * inside * smoothstep(0.25, 0.8, -mv.z);
        gl_PointSize = px * 3.2 * (1.5 / max(0.3, -mv.z));
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float r = 1.-smoothstep(0.1,0.5,length(c)); if (vA*r < 0.004) discard; gl_FragColor = vec4(vec3(1.,0.93,0.82)*vA*r, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const dust = new THREE.Points(dg, dustMat);
  dust.frustumCulled = false; dust.userData.noPick = true; dust.renderOrder = 7;
  root.add(dust);

  // ---------------------------------------------------------------- window glass
  const glassMat = new THREE.ShaderMaterial({
    uniforms: { ...U, tPos: torch.pos, tDir: torch.dir, tOn: torch.on },
    vertexShader: `attribute float dirt; varying vec2 vUv; varying float vDirt; varying vec3 vW; varying vec3 vN;
      void main(){ vUv = uv; vDirt = dirt; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float time, flash, rain; uniform vec3 tPos, tDir; uniform float tOn; varying vec2 vUv; varying float vDirt; varying vec3 vW; varying vec3 vN;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        // rivulets: columns of drops sliding down
        vec2 g = vec2(vUv.x*26., vUv.y*3.);
        float col = floor(g.x); float sp = 0.25 + h(vec2(col, 1.))*0.5;
        float y = fract(vUv.y*2.2 + time*sp*0.3 + h(vec2(col, 7.)));
        float riv = smoothstep(0.4, 0.5, fract(g.x)) * smoothstep(0.6, 0.5, fract(g.x)) * smoothstep(0.0, 0.08, y) * smoothstep(0.35, 0.08, y) * rain;
        float spots = step(0.93, h(floor(vUv*vec2(70.,60.)))) * rain;
        vec3 sky = vec3(0.022,0.03,0.045) + flash*vec3(1.6,1.75,2.1);
        vec3 tv = normalize(vW - tPos);
        float lit = tOn * smoothstep(0.88, 0.97, dot(tv, tDir)) / (1. + dot(vW-tPos, vW-tPos)*0.3);
        vec3 c = sky*(1.+riv*1.5+spots) + vec3(0.9,0.85,0.75)*lit*(0.3 + riv + spots*0.6 + vDirt*0.4);
        float a = 0.42 + vDirt*0.35 + riv*0.2 + flash*0.3;
        gl_FragColor = vec4(c, clamp(a, 0., 0.95));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  glassMat.userData.noShadow = true;
  ctx.glassMat = glassMat;
  const byGroup = new Map();
  for (const g of ctx.glass) {
    const geo = new THREE.PlaneGeometry(g.w, g.h);
    if (g.axis === 'z') geo.rotateY(Math.PI / 2);
    geo.translate(g.x, g.y, g.z);
    const n = geo.attributes.position.count;
    geo.setAttribute('dirt', new THREE.BufferAttribute(new Float32Array(n).fill(g.broken ? 1 : g.dirty || 0.3), 1));
    (byGroup.get(g.group) || byGroup.set(g.group, []).get(g.group)).push(geo);
  }
  for (const [grp, arr] of byGroup) {
    const merged = mergeGeos(arr);
    const m = new THREE.Mesh(merged, glassMat);
    m.renderOrder = 3; m.userData.noPick = true; m.castShadow = false;
    ctx.addDynamic(m, grp);
  }

  // ---------------------------------------------------------------- moon shafts through windows
  const md = lighting.moon.position.clone().sub(lighting.moon.target.position).normalize();
  const shaftGeos = new Map();
  for (const w of WINDOWS) {
    const room = ROOMS.find(r => r.id === w.room);
    if (!room || room.level !== 'main' || w.boarded || w.memory) continue;
    const n = w.axis === 'x' ? new THREE.Vector3(0, 0, w.out) : new THREE.Vector3(w.out, 0, 0);
    if (n.dot(md) < 0.25) continue;
    const L = 3.6;
    const along = w.axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const c = new THREE.Vector3(w.x, room.y + w.sill + w.h / 2, w.z);
    const hw = w.w / 2 - 0.05, hh = w.h / 2 - 0.05;
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([s, t]) => c.clone().addScaledVector(along, s).add(new THREE.Vector3(0, t, 0)));
    const far = corners.map(p => p.clone().addScaledVector(md, -L));
    const pos = [], uv = [], idx = [];
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4], b2 = far[(k + 1) % 4], a2 = far[k];
      const vi = pos.length / 3;
      pos.push(...a.toArray(), ...b.toArray(), ...b2.toArray(), ...a2.toArray());
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const key = room.as || room.id;
    (shaftGeos.get(key) || shaftGeos.set(key, []).get(key)).push(g);
  }
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { ...U, moonK: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float flash, moonK, time; varying vec2 vUv;
      void main(){ float a = pow(1.-vUv.y, 2.2) * smoothstep(0.,0.25,vUv.x)*smoothstep(1.,0.75,vUv.x);
        a *= 0.016*moonK + flash*0.16;
        gl_FragColor = vec4(vec3(0.55,0.65,0.85)*a, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  for (const [grp, arr] of shaftGeos) { const m = new THREE.Mesh(mergeGeos(arr), shaftMat); m.userData.noPick = true; m.renderOrder = 4; ctx.addDynamic(m, grp); }

  // ---------------------------------------------------------------- attic: moonlight through the gable and the roof
  // The attic has no practical you can trust: a cold shaft through the front gable window, pencil beams through
  // nail holes / a lifted sheet in the west slope (the moon is west-front), pale patches where they land.
  {
    const AY = 3.6, ex = 10.9, ey = 3.28, RY = 6.6;
    const slopeY = (x) => RY - (RY - ey) * Math.abs(x) / ex - 0.04;
    const down = md.clone().negate();
    const pos = [], uv = [], idx = [], spots = [], holes = [];
    const quad = (a, b, b2, a2, u0 = 0, u1 = 1) => { const vi = pos.length / 3; pos.push(...a.toArray(), ...b.toArray(), ...b2.toArray(), ...a2.toArray()); uv.push(u0, 0, u1, 0, u1, 1, u0, 1); idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); };
    const toFloor = (p) => p.clone().addScaledVector(down, (p.y - AY) / -down.y);
    // the front gable window (x -0.45..0.45, y 4.25..5.55, z 5.88)
    { const c = [[-0.45, 4.25], [0.45, 4.25], [0.45, 5.55], [-0.45, 5.55]].map(([x, y]) => new THREE.Vector3(x, y, 5.86));
      const f = c.map((p) => toFloor(p)); for (let k = 0; k < 4; k++) quad(c[k], c[(k + 1) % 4], f[(k + 1) % 4], f[k]);
      const fc = f.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(0.25); spots.push([fc.x, fc.z, 0.75, 1.2, 0.9]); }
    // pencil beams through holes in the west slope + one lifted sheet (a wider slot)
    const rr = mulberry(31);
    for (const [x, z, w, kk] of [[-2.6, 1.9, 0.05, 1], [-1.4, -0.6, 0.035, 0.8], [-3.3, -3.8, 0.04, 0.9], [-0.9, 3.6, 0.03, 0.7], [-2.1, -5.6, 0.16, 1.3], [-3.9, 0.4, 0.03, 0.6]]) {
      const top = new THREE.Vector3(x, slopeY(x), z), bot = toFloor(top);
      const along = new THREE.Vector3(0, 0, 1).multiplyScalar(w * (1 + rr() * 0.3)), side = new THREE.Vector3(1, 0, 0).multiplyScalar(w);
      quad(top.clone().sub(along), top.clone().add(along), bot.clone().add(along), bot.clone().sub(along));
      quad(top.clone().sub(side), top.clone().add(side), bot.clone().add(side), bot.clone().sub(side));
      if (bot.x > -4.4 && bot.x < 4.4) spots.push([bot.x, bot.z, w * 2.2 + 0.08, kk, 0.35]);
      holes.push([x, slopeY(x) - 0.02, z, w * 1.4]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const beamMat = new THREE.ShaderMaterial({
      uniforms: { ...U, moonK: { value: 1 } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float flash, moonK, time; varying vec2 vUv; varying vec3 vW;
        void main(){ float a = (1.0 - vUv.y * 0.65) * smoothstep(0., 0.3, vUv.x) * smoothstep(1., 0.7, vUv.x);
          float dust = 0.75 + 0.25 * sin(vW.y * 9.0 + time * 0.7 + vW.x * 5.0) * sin(vW.z * 7.0 - time * 0.5);
          a *= (0.05 * moonK + flash * 0.25) * dust;
          gl_FragColor = vec4(vec3(0.55, 0.65, 0.85) * a, 1.); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const beams = new THREE.Mesh(g, beamMat); beams.userData.noPick = true; beams.renderOrder = 4;
    // floor patches + the specks of sky in the holes: one more additive mesh
    const sp = [], su = [], sk = [], si = [];
    const disc = (x, y, z, rx, rz, k, up) => {
      const vi = sp.length / 3; sp.push(x, y, z); su.push(0, 0); sk.push(k);
      for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2; if (up) sp.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); else sp.push(x + Math.cos(a) * rx, y + Math.sin(a) * rz * 0.3, z + Math.sin(a) * rz); su.push(1, 0); sk.push(k); }
      for (let i = 0; i < 12; i++) si.push(vi, vi + 1 + i, vi + 2 + i);
    };
    for (const [x, z, r, k, el] of spots) disc(x, AY + 0.012, z, r * (1 + el * 0.4), r, k, true);
    for (const [x, y, z, r] of holes) disc(x, y, z, r, r, 2.5, false);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setAttribute('k', new THREE.Float32BufferAttribute(sk, 1)); sg.setIndex(si);
    const spotMat = new THREE.ShaderMaterial({
      uniforms: { flash: U.flash, moonK: beamMat.uniforms.moonK },
      vertexShader: `attribute float k; varying float vR, vK; void main(){ vR = uv.x; vK = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float flash, moonK; varying float vR, vK; void main(){ float a = (1.0 - smoothstep(0.2, 1.0, vR)) * vK * (0.07 * moonK + flash * 0.4); gl_FragColor = vec4(vec3(0.55, 0.66, 0.9) * a, 1.); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const spotsM = new THREE.Mesh(sg, spotMat); spotsM.userData.noPick = true; spotsM.renderOrder = 4;
    const grp = new THREE.Group(); grp.add(beams, spotsM);
    ctx.addDynamic(grp, 'attic');
    ctx.updaters.push(() => { beamMat.uniforms.moonK.value = ctx.moonScale ?? 1; });
  }

  // ---------------------------------------------------------------- lower hall: a grating up into the courtyard
  // The only light below stairs with the power off: cold moonlight (and rain) through an iron grating in the
  // courtyard paving. Enough to show a silhouette crossing the corridor while you stand still in the dark.
  {
    const gx = 4.4, gz = -9.3, gy = -0.31, hw = 0.4, hd = 0.28;
    const pos = [], uv = [], idx = [];
    const quad = (a, b, c2, d) => { const vi = pos.length / 3; pos.push(...a, ...b, ...c2, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); };
    const sl = 0.35; // the beam leans with the moon (from the front-west)
    for (const [ax, az, bx, bz] of [[-hw, 0, hw, 0], [0, -hd, 0, hd]]) quad([gx + ax, gy, gz + az], [gx + bx, gy, gz + bz], [gx + bx + sl, -3.19, gz + bz - sl * 0.6], [gx + ax + sl, -3.19, gz + az - sl * 0.6]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const bm = new THREE.ShaderMaterial({
      uniforms: { flash: U.flash, time: U.time, moonK: { value: 1 } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float flash, moonK, time; varying vec2 vUv; varying vec3 vW;
        void main(){ float a = (1.0 - vUv.y * 0.6) * smoothstep(0., 0.25, vUv.x) * smoothstep(1., 0.75, vUv.x);
          float bars = 0.55 + 0.45 * smoothstep(0.2, 0.5, abs(fract(vUv.x * 6.0) - 0.5) * 2.0);
          float rain = 0.8 + 0.2 * sin(vW.y * 23.0 + time * 18.0 + vUv.x * 40.0);
          a *= (0.055 * moonK + flash * 0.3) * bars * rain;
          gl_FragColor = vec4(vec3(0.55, 0.65, 0.85) * a, 1.); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    const beam = new THREE.Mesh(g, bm); beam.userData.noPick = true; beam.renderOrder = 4;
    // the grating itself, seen from below: pale sky between black bars; a wet pale patch on the floor
    const gg = new THREE.PlaneGeometry(hw * 2, hd * 2); gg.rotateX(Math.PI / 2); gg.translate(gx, gy, gz);
    const fg = new THREE.PlaneGeometry(hw * 2.6, hd * 2.6); fg.rotateX(-Math.PI / 2); fg.translate(gx + sl, -3.188, gz - sl * 0.6);
    const gm = new THREE.ShaderMaterial({
      uniforms: { flash: U.flash, moonK: bm.uniforms.moonK, floor: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float flash, moonK, floor; varying vec2 vUv;
        void main(){ vec2 q = vUv; float bars = step(0.28, abs(fract(q.x * 7.0) - 0.5) * 2.0) * step(0.1, q.x) * step(q.x, 0.9) * step(0.12, q.y) * step(q.y, 0.88);
          float e = floor > 0.5 ? (1.0 - smoothstep(0.15, 0.5, length(q - 0.5))) * (0.5 + 0.5 * bars) * 0.6 : bars;
          gl_FragColor = vec4(vec3(0.5, 0.6, 0.8) * e * (0.09 * moonK + flash * 0.7), 1.); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const grate = new THREE.Mesh(gg, gm); grate.userData.noPick = true;
    const fm = gm.clone(); fm.uniforms = { flash: U.flash, moonK: bm.uniforms.moonK, floor: { value: 1 } };
    const pool = new THREE.Mesh(fg, fm); pool.userData.noPick = true;
    const grp = new THREE.Group(); grp.add(beam, grate, pool);
    ctx.addDynamic(grp, 'lower_hall');
    ctx.updaters.push(() => { bm.uniforms.moonK.value = ctx.moonScale ?? 1; });
  }

  // ---------------------------------------------------------------- water
  // Dark murky water: MeshStandard (keeps the real lights' highlights) + a cheap analytic reflection of the
  // room it lies in (box-projected: the torch pool on the walls, the caged bulb, the cold light falling down
  // the well shaft, lightning), silt lit up where the torch beam enters the surface, ring ripples from drips,
  // footsteps (world.waterRipple) and the wader's wake. One draw call per surface, no extra render pass.
  const WU = {
    wTime: U.time, wFlash: U.flash, wTorchP: torch.pos, wTorchD: torch.dir, wTorchOn: torch.on,
    wLampP: { value: new THREE.Vector3(3.0, -0.95, -11.3) }, wLampC: { value: new THREE.Color(0, 0, 0) },
    wWellP: { value: new THREE.Vector3(4, -2.4, -15.3) }, wWellC: { value: new THREE.Color(0.10, 0.14, 0.22) },
    wRip: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) },
    wWake: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const waterVariant = (base, box, opts = {}) => {
    const m = base.clone();
    m.roughness = 0.16; m.envMapIntensity = 0.35; m.opacity = 0.93;
    m.color = new THREE.Color(0.012, 0.016, 0.012);
    const own = { wBoxMin: { value: box[0] }, wBoxMax: { value: box[1] }, wSky: { value: opts.sky ? 1 : 0 }, wWall: { value: opts.wall || new THREE.Color(0.30, 0.27, 0.22) } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, WU, own);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos;
uniform float wTime, wFlash, wTorchOn, wSky;
uniform vec3 wTorchP, wTorchD, wLampP, wLampC, wWellP, wWellC, wBoxMin, wBoxMax, wWall;
uniform vec4 wRip[6]; uniform vec4 wWake;
float wSpot(vec3 p){ vec3 d = p - wTorchP; float L = length(d) + 1e-3; return wTorchOn * smoothstep(0.80, 0.975, dot(d / L, wTorchD)) / (1.0 + 0.3 * L * L); }
vec2 wRipple(vec2 p){
  vec2 g = vec2(0.0);
  for (int i = 0; i < 6; i++) { vec4 r = wRip[i]; float age = wTime - r.z; if (age < 0.0 || age > 4.5) continue;
    vec2 d = p - r.xy; float R = length(d) + 1e-3; float x = R - age * 0.42;
    float env = exp(-x * x * 22.0) * exp(-age * 0.8) * r.w / (1.0 + R * 2.5);
    g += d / R * cos(x * 42.0) * env * 0.55; }
  vec2 d = p - wWake.xy; float R = length(d) + 1e-3;
  g += d / R * cos(R * 26.0 - wTime * 6.0) * wWake.z * exp(-R * 1.8) * 0.12;
  return g;
}
vec3 wLit(vec3 h, vec3 n, vec3 alb){
  vec3 c = vec3(0.0);
  vec3 dt = h - wTorchP; float Lt = length(dt) + 1e-3;
  c += vec3(1.0, 0.9, 0.75) * wTorchOn * smoothstep(0.78, 0.975, dot(dt / Lt, wTorchD)) * max(dot(n, -dt / Lt), 0.0) * 12.0 / (1.0 + Lt * Lt * 0.3);
  vec3 dl = h - wLampP; float Ll = length(dl) + 1e-3; c += wLampC * max(dot(n, -dl / Ll), 0.0) * 4.0 / (1.0 + Ll * Ll * 0.35);
  vec3 dw = h - wWellP; float Lw = length(dw) + 1e-3; c += wWellC * max(dot(n, -dw / Lw), 0.2) * 3.0 / (1.0 + Lw * Lw * 0.6);
  c += wFlash * vec3(0.20, 0.24, 0.32) + vec3(0.004, 0.005, 0.007);
  return alb * c;
}
vec3 wReflect(vec3 o, vec3 rd){
  vec3 inv = 1.0 / rd; vec3 t1 = (wBoxMin - o) * inv, t2 = (wBoxMax - o) * inv; vec3 tf = max(t1, t2);
  float t = min(min(tf.x, tf.y), tf.z); vec3 h = o + rd * t;
  vec3 col;
  if (tf.y <= t + 1e-4) {
    col = wSky > 0.5 ? vec3(0.018, 0.024, 0.036) + wFlash * vec3(0.6, 0.68, 0.9) : wLit(h, vec3(0.0, -1.0, 0.0), wWall * 0.35);
  } else {
    vec3 n = tf.x <= t + 1e-4 ? vec3(-sign(rd.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(rd.z));
    float up = h.y - o.y;
    vec3 alb = wWall * mix(0.35, 1.0, smoothstep(0.04, 0.5, up));   // dark tide band just above the water
    alb *= 0.8 + 0.2 * sin(h.x * 3.1 + h.z * 2.3 + h.y * 1.7);
    col = wLit(h, n, alb);
  }
  // bright sources seen directly in the reflection: the bulb, the well's cold opening
  vec3 v = wLampP - o; float tl = max(dot(v, rd), 0.0); vec3 q = v - rd * tl;
  col += wLampC * (0.0016 / (dot(q, q) + 0.0012));
  v = wWellP - o; tl = max(dot(v, rd), 0.0); q = v - rd * tl;
  col += wWellC * (0.05 / (dot(q, q) + 0.12));
  return col;
}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 rg = wRipple(vWPos.xz);
  vec3 nW = inverseTransformDirection(normal, viewMatrix);
  vec2 slow = vec2(sin(vWPos.x * 1.7 + wTime * 0.9 + sin(vWPos.z * 2.3)), sin(vWPos.z * 1.9 - wTime * 0.7 + sin(vWPos.x * 1.3))) * 0.025;
  nW = normalize(nW + vec3(-rg.x - slow.x, 0.0, -rg.y - slow.y));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`)
        .replace('#include <opaque_fragment>', `{
  vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
  vec3 V = normalize(vWPos - cameraPosition);
  vec3 rd = reflect(V, nW); rd.y = max(rd.y, 0.02); rd = normalize(rd);
  float cosT = max(dot(-V, nW), 0.0);
  float fres = 0.1 + 0.9 * pow(1.0 - cosT, 3.0);
  outgoingLight += wReflect(vWPos, rd) * fres;
  // suspended silt: the torch beam / bulb light scatter in the top of the water (brown-green murk)
  float s = wSpot(vWPos);
  vec3 dl = vWPos - wLampP; float ll = dot(dl, dl);
  float silt = 0.6 + 0.4 * sin(vWPos.x * 5.3 + sin(vWPos.z * 4.1 + wTime * 0.2) * 2.0) * sin(vWPos.z * 6.1 - wTime * 0.15);
  vec3 murk = vec3(0.07, 0.068, 0.034) * s * silt * silt * 1.5 + vec3(0.06, 0.05, 0.03) * wLampC * 0.5 / (1.0 + ll * 0.6) * silt;
  murk += vec3(0.02, 0.03, 0.04) * wWellC * 4.0 / (1.0 + dot(vWPos - wWellP, vWPos - wWellP) * 0.9);
  outgoingLight += murk;
  diffuseColor.a = mix(diffuseColor.a, 0.7, clamp(s * 2.5, 0.0, 1.0)) ;  // things just under the surface show in the beam
}
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'wthk-water';
    return m;
  };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const waterMat = waterVariant(mats.water, [V3(0, -3.55, -15.0), V3(8, -0.3, -10.5)]);
  const waters = new Map();
  const floodGeo = new THREE.PlaneGeometry(8, 4.5, 1, 1); floodGeo.rotateX(-Math.PI / 2);
  const uvs = floodGeo.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 3.2, uvs.getY(i) * 1.8);
  const flood = new THREE.Mesh(floodGeo, waterMat);
  flood.position.set(4, FLOOD_WATER, -12.75); flood.userData.noPick = true; flood.receiveShadow = true;
  ctx.addDynamic(flood, 'flood_room');
  waters.set('flood_room', flood);
  // murk under the surface (gives the water body + hides the floor)
  const murkMat = new THREE.MeshBasicMaterial({ color: 0x030403, transparent: true, opacity: 0.6, depthWrite: false });
  const murk = new THREE.Mesh(floodGeo.clone(), murkMat); murk.position.set(4, FLOOD_WATER - 0.18, -12.75); murk.userData.noPick = true;
  ctx.addDynamic(murk, 'flood_room');
  for (const d of ctx.waterDiscs) {
    const g = new THREE.CircleGeometry(d.r, 24); g.rotateX(-Math.PI / 2);
    const wm = waterVariant(mats.water, [V3(d.x - d.r, d.y - 1, d.z - d.r), V3(d.x + d.r, 0.85, d.z + d.r)], { sky: true, wall: new THREE.Color(0.22, 0.12, 0.08) });
    const m = new THREE.Mesh(g, wm); m.position.set(d.x, d.y, d.z); m.userData.noPick = true;
    ctx.addDynamic(m, d.group);
  }
  const pg = new THREE.PlaneGeometry(4, 4); pg.rotateX(-Math.PI / 2);
  const pocketWater = new THREE.Mesh(pg, waterVariant(mats.water, [V3(-46, 0, 8), V3(-42, 3.2, 12)], { wall: new THREE.Color(0.2, 0.17, 0.13) })); pocketWater.position.set(-44, 0.22, 10); pocketWater.userData.noPick = true;
  ctx.addDynamic(pocketWater, 'pocket_ch4');
  waters.set('pocket_ch4', pocketWater);
  // cold moonlight falling down the well shaft (seen through the breach, and from the courtyard looking down)
  const shaftG = new THREE.CylinderGeometry(0.55, 0.68, 3.8, 16, 1, true); shaftG.translate(4, -1.15, -15.7);
  const wellBeam = new THREE.Mesh(shaftG, new THREE.ShaderMaterial({
    uniforms: { flash: U.flash, time: U.time },
    vertexShader: `varying float vY, vU; varying vec3 vN, vV; void main(){ vY = position.y; vU = uv.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float flash, time; varying float vY, vU; varying vec3 vN, vV;
      void main(){ float edge = pow(1.0 - abs(dot(vN, vV)), 1.5); float k = smoothstep(-3.08, -2.85, vY) * (0.7 + 0.3 * sin(vY * 3.0 + time * 0.4));
        float st = 0.55 + 0.45 * sin(vU * 43.0 + sin(vU * 17.0) * 2.0 + vY * 0.7) * sin(vU * 29.0 - time * 0.3);
        float a = (0.10 + flash * 0.6) * k * (0.4 + edge * 0.6) * st;
        gl_FragColor = vec4(vec3(0.5, 0.62, 0.85) * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  }));
  wellBeam.userData.noPick = true; wellBeam.renderOrder = 4;
  ctx.addDynamic(wellBeam, 'flood_room');
  // drips and footsteps make rings
  let ripI = 0, dripT = 0;
  const rr2 = mulberry(911);
  const ripple = (x, z, amp = 1) => { WU.wRip.value[ripI].set(x, z, U.time.value, amp); ripI = (ripI + 1) % 6; };
  G.bus?.on?.('step', (e) => { const p = e?.pos; if (!p || e.surface !== 'water') return; ripple(p.x, p.z, e.run ? 1.6 : 1.1); });
  const lastP = new THREE.Vector3(); let wake = 0;
  const floodLamp = lighting.lamps.find((l) => l.room === 'flood_room' && !l.moonFill);
  if (floodLamp) WU.wLampP.value.copy(floodLamp.pos);
  // ---------------------------------------------------------------- API + update
  let rainT = 1, mistT = 0.6;
  const camP = new THREE.Vector3(), fwd = new THREE.Vector3();
  function update(dt) {
    U.time.value += dt;
    flashU.value = lighting.lightningI;
    rain += (rainT - rain) * Math.min(1, dt * 0.8);
    mist += (mistT - mist) * Math.min(1, dt * 0.5);
    U.rain.value = rain; U.mist.value = mist;
    G.camera.getWorldPosition(camP);
    sky.position.copy(camP);
    rainMat.uniforms.camP.value.copy(camP);
    dustMat.uniforms.camP.value.copy(camP);
    // torch
    const f = lighting.flash;
    f.getWorldPosition(torch.pos.value);
    f.target.getWorldPosition(fwd); torch.dir.value.copy(fwd).sub(torch.pos.value).normalize();
    torch.on.value = Math.min(1, f.intensity / lighting.flashlight.intensity);
    rainMat.uniforms.hOn.value = head.visible ? 1 : 0;
    // nearest lit pool lamps colour the rain near them (verandah)
    let k = 0;
    for (const pl of lighting.pool) { if (k >= 4) break; if (pl.visible && pl.intensity > 0) { rainMat.uniforms.lampP.value[k].copy(pl.position); rainMat.uniforms.lampI.value.setComponent(k, pl.intensity * 0.05); k++; } }
    for (; k < 4; k++) rainMat.uniforms.lampI.value.setComponent(k, 0);
    // fog
    fogK += ((interior ? 1 : 0) - fogK) * Math.min(1, dt * 1.5);
    scene.fog.color.copy(fogExt).lerp(fogInt, fogK).multiplyScalar(1 + lighting.lightningI * (interior ? 1.5 : 5));
    scene.fog.density = THREE.MathUtils.lerp(0.018 + mist * 0.05, 0.012 + mist * 0.012, fogK);
    if (ctx.debugNoFog) scene.fog.density = 0;
    mistMat.uniforms.ext.value = 1 - fogK * 0.85;
    // water
    if (waterMat.normalMap) { waterMat.normalMap.offset.set(U.time.value * 0.01, U.time.value * 0.006); }
    if (ctx.camRoom === 'flood_room' || ctx.camRoom === 'pocket_ch4' || ctx.camRoom === 'courtyard') {
      let li = 0;
      for (const pl of lighting.pool) if (pl.visible && pl.userData.lamp === floodLamp) li = pl.intensity;
      WU.wLampC.value.setRGB(1.0, 0.62, 0.3).multiplyScalar(li / 6);
      WU.wWellC.value.setRGB(0.10, 0.14, 0.22).multiplyScalar(ctx.moonScale ?? 1).addScalar(lighting.lightningI * 0.25);
      dripT -= dt;
      if (dripT <= 0) {
        dripT = 0.5 + rr2() * 1.6;
        if (rr2() < 0.45) ripple(4 + (rr2() - 0.5) * 1.6, -14.4 + rr2() * 0.6, 0.8);       // off the breach / shaft
        else ripple(0.4 + rr2() * 7.2, -14.6 + rr2() * 3.8, 0.45 + rr2() * 0.4);              // off the joists
      }
      const L = G.local;
      if (L?.pos) {
        const sp = lastP.distanceTo(L.pos) / Math.max(dt, 1e-3); lastP.copy(L.pos);
        const inW = L.room === 'flood_room' || ctx.camRoom === 'flood_room';
        wake += ((inW ? Math.min(1, sp / 1.5) : 0) - wake) * Math.min(1, dt * 3);
        WU.wWake.value.set(L.pos.x, L.pos.z, wake, 0);
      }
    }
    shaftMat.uniforms.moonK.value = ctx.moonScale;
  }
  function terrainYsafe(x, z) { try { return terrainY(x, z); } catch (e) { return 0; } }
  void EXT_WALK;
  return {
    update, glassMat, sky,
    setRain(v) { rainT = Math.max(0, Math.min(1, +v || 0)); },
    setMist(v) { mistT = Math.max(0, Math.min(1, +v || 0)); },
    setInterior(b, room, level) { interior = b; dustMat.uniforms.inside.value = b ? 1 : 0.3; rainMesh.visible = !String(room || '').startsWith('pocket') && (level !== 'lower' || room === 'flood_room'); },
    setWaterLevel(roomId, y) { const w = waters.get(roomId); if (w) { w.position.y = y; if (roomId === 'flood_room') murk.position.y = y - 0.18; } },
    get rain() { return rain; },
    waterRipple(x, z, amp = 1) { ripple(x, z, amp); },
  };
}

function mergeGeos(arr) {
  if (arr.length === 1) return arr[0];
  // minimal merge (position/normal/uv/+custom attributes shared by all)
  const names = Object.keys(arr[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const sz = arr[0].attributes[n].itemSize;
    const total = arr.reduce((s, g) => s + g.attributes[n].count, 0);
    const a = new Float32Array(total * sz); let o = 0;
    for (const g of arr) { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(a, sz));
  }
  const idx = []; let base = 0;
  for (const g of arr) { const ix = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of ix) idx.push(i + base); base += g.attributes.position.count; }
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
