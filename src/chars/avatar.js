// CHARS — Avatar runtime: skinned meshes, pose smoothing, procedural animation layers, torch, drips.
import * as THREE from 'three';
import { P, add, addPose, mixPose, clonePose, restPose, evalAnim, torchArm, curl, LOCO } from './anim.js';
import { clamp, lerp, smooth, vnoise, rng } from './geo.js';
import { dropSprite } from './materials.js';

const _e = new THREE.Euler(0, 0, 0, 'XYZ');
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

let beamMat = null;
function beamMaterial() {
  if (beamMat) return beamMat;
  beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uI: { value: 1 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(1.0, 0.86, 0.68) } },
    vertexShader: /* glsl */`
      varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vT = uv.y; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uI; uniform float uTime; uniform vec3 uColor; varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fall = pow(1.0 - vT, 2.2) * smoothstep(0.0, 0.04, vT);
        float dust = 0.75 + 0.25 * sin(vW.x * 7.0 + uTime * 0.7) * sin(vW.y * 5.0 - uTime * 0.5) * sin(vW.z * 6.0 + uTime * 0.3);
        float a = uI * edge * fall * dust * 0.16;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
  return beamMat;
}

export class Avatar {
  constructor(chars, kind, built, opts = {}) {
    this.chars = chars; this.G = chars.G; this.kind = kind;
    this.object3d = new THREE.Group();
    this.object3d.name = 'char:' + kind;
    this.object3d.userData.avatar = this; this.object3d.userData.charKind = kind;
    this.inner = new THREE.Group();
    this.object3d.add(this.inner);
    this.pos = new THREE.Vector3(); this.target = new THREE.Vector3(); this.prevTarget = null;
    this.yaw = 0; this.targetYaw = null; this.pitch = 0; this.level = null;
    this.base = 'idle'; this.cur = 'idle'; this.animT = 0; this.ph = 0; this.speed = 0; this.tSpeed = 0;
    this.fromPose = null; this.blend = 1; this.blendDur = 0.3; this.lastPose = P();
    this.flashOn = false; this.flashK = 0;
    this.userVisible = true;
    this.lookTarget = null; this.look = [0, 0];
    this.gaitFactor = 1; this.gait = { state: 'glide', t: 0, dur: 3, frozen: false };
    this.jerk = { t: 99, z: 0, next: 3 + Math.random() * 4 };
    this.rnd = rng(opts.seed || kind);
    this._frame = -1; this.disposed = false;
    this.opts = opts;
    this._build(built);
  }

  _build(built) {
    // clear old
    for (const m of this.meshes || []) { m.geometry.dispose(); m.material.dispose?.(); m.removeFromParent(); }
    this.extras?.forEach((o) => o.removeFromParent());
    this.built = built;
    this.fig = built.fig;
    this.sp = built.sp;
    this.rig = built.rig;
    this.meshes = []; this.extras = [];
    const { rig } = built;
    const skin = new THREE.SkinnedMesh(built.skinGeo, built.skinMat);
    skin.add(rig.root);
    skin.updateMatrixWorld(true);
    rig.skeleton.calculateInverses();
    skin.bind(rig.skeleton, new THREE.Matrix4());
    const meshes = [skin];
    if (built.clothGeo) { const cloth = new THREE.SkinnedMesh(built.clothGeo, built.clothMat); cloth.bind(rig.skeleton, new THREE.Matrix4()); meshes.push(cloth); }
    const H = this.sp.H;
    for (const m of meshes) {
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = true;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H * 0.5, 0), H * 0.8 + 0.3);
      m.userData.charKind = this.kind;
      this.inner.add(m);
    }
    this.meshes = meshes;
    this.skinMesh = skin;
    this.mats = meshes.map((m) => m.material);
    for (const ex of built.extras || []) { (ex.bone ? rig.bones[ex.bone] : this.inner).add(ex.obj); this.extras.push(ex.obj); }
    this.rest = restPose(this.fig);
    if (this.fig.torch) this._makeTorch();
    if (built.drips && this.chars.tier !== 'low') this._makeDrips(built.drips);
    if (built.inner) { if (built.inner.pos) this.inner.position.copy(built.inner.pos); if (built.inner.rot) this.inner.rotation.copy(built.inner.rot); }
    this._applyPose(this.rest);
  }

  // ---------------------------------------------------------------- public API
  setPose(p = {}, o = {}) {
    if (p.pos) {
      this._cullRoom = undefined;
      const snap = o.snap || !this._hasPose || this.target.distanceTo(p.pos) > (o.snapDist || 2.5) || this.pos.distanceTo(p.pos) > 3.5;
      this.target.copy(p.pos);
      if (snap) { this.pos.copy(p.pos); this.tSpeed = 0; this.speed = 0; this._tvPrev = null; }
      this._hasPose = true;
    }
    if (p.yaw != null) { this.targetYaw = p.yaw; if (o.snap || this._yawInit !== true) { this.yaw = p.yaw; this._yawInit = true; } }
    if (p.pitch != null) this.pitch = p.pitch;
    if (p.level != null) this.level = p.level;
    if (o.snap) this._place();
    return this;
  }
  play(anim, o = {}) {
    if (!anim) return this;
    if (anim === this.base && !o.restart) return this;
    this.base = anim;
    if (!LOCO.has(anim) || o.restart) this._switch(anim);
    this.loop = o.loop;
    return this;
  }
  setFlashlight(on) { this.flashOn = !!on; return this; }
  // PERF: a still watcher in a room the WORLD's portal culling can't see from here is not drawn (5-7 draw calls each)
  _roomVisible() {
    if (!this.object3d.userData.watcher) return true;
    const w = this.G.world, vr = w?.debug?.visibleRooms;
    if (!vr || !vr.size) return true;
    if (this._cullRoom === undefined) {
      let r = null;
      try { r = w.roomAt?.(this._hasPose ? this.target : this.object3d.position, this.level) || null; } catch { }
      const known = new Set([...(w.debug.groupInfo?.values?.() || [])].map((g) => g.room));
      this._cullRoom = r && known.has(r) ? r : null;
    }
    // like WORLD's torch shadow pass, only figures in the room you stand in cast torch shadows
    const cs = !this._cullRoom || this._cullRoom === w.ctx?.camRoom;
    if (cs !== this._cs) { this._cs = cs; for (const m of this.meshes || []) m.castShadow = cs; }
    return !this._cullRoom || vr.has(this._cullRoom);
  }
  setVisible(b) { this.userVisible = !!b; this.object3d.visible = !!b; if (!b && this.torch?.spot) this.torch.spot.intensity = 0; return this; }
  lookAt(v) { this.lookTarget = v ? v.clone() : null; return this; }
  setGender(g) {
    if (!this.chars._rebuild || this.gender === g) { this.gender = g; return this; }
    this.gender = g;
    const built = this.chars._rebuild(this.kind, g, this.opts);
    if (built) { const torch = this.torch; this._killTorch(); this._killDrips(); this._build(built); }
    return this;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._killTorch(); this._killDrips();
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); }
    this.extras.forEach((o) => o.traverse?.((c) => { c.geometry?.dispose?.(); }));
    this.object3d.removeFromParent();
    this.chars._unregister(this);
  }

  // ---------------------------------------------------------------- internals
  _switch(name) {
    if (name === this.cur) return;
    this.fromPose = clonePose(this.lastPose);
    this.blend = 0;
    this.blendDur = name === 'lunge' ? 0.08 : name === 'stand_still' ? 0.5 : (this.fig.mourner && name === 'walk') ? 0.6 : 0.28;
    this.cur = name; this.animT = 0;
  }

  _place() {
    this.object3d.position.copy(this.pos);
    this.object3d.rotation.set(0, this.yaw + Math.PI, 0);
  }

  _follow(dt) {
    // estimate target velocity
    if (this._tvPrev) {
      const v = _v.subVectors(this.target, this._tvPrev).setY(0).length() / Math.max(dt, 1e-3);
      this.tSpeed = lerp(this.tSpeed, Math.min(v, 6), 1 - Math.exp(-dt * 6));
    }
    this._tvPrev = (this._tvPrev || new THREE.Vector3()).copy(this.target);
    const prev = _v2.copy(this.pos);
    const d = _v.subVectors(this.target, this.pos);
    const dist = Math.hypot(d.x, d.z);
    if (this.fig.mourner && !this.fig.noGait) {
      const g = this.gait; g.t += dt;
      let v;
      const moving = this.tSpeed > 0.08 || dist > 0.25;
      if (!moving) { g.state = 'glide'; g.frozen = false; v = dist * 4; }
      else if (g.state === 'glide') {
        v = this.tSpeed * 1.12 + dist * 0.7;
        if (g.t > g.dur && dist < 0.7) { g.state = 'pause'; g.t = 0; g.dur = 0.6 + this.rnd() * 1.3; }
      } else if (g.state === 'pause') {
        v = 0; g.frozen = true;
        if (g.t > g.dur || dist > 1.25) { g.state = 'lurch'; g.t = 0; g.dur = 0.32; g.frozen = false; this._jerk(0.55); }
      } else { // lurch
        v = this.tSpeed * 2.4 + dist * 3.0;
        if (g.t > g.dur) { g.state = 'glide'; g.t = 0; g.dur = 2.2 + this.rnd() * 3.5; }
      }
      const step = Math.min(dist, v * dt);
      if (dist > 1e-4) { this.pos.x += d.x / dist * step; this.pos.z += d.z / dist * step; }
      this.pos.y = lerp(this.pos.y, this.target.y, 1 - Math.exp(-dt * 10));
      this.gaitFactor = this.tSpeed > 0.05 ? clamp(v / Math.max(this.tSpeed, 0.05), 0, 1.4) : 1;
    } else {
      const k = 1 - Math.exp(-dt * 11);
      this.pos.lerp(this.target, k);
    }
    const mv = _v.subVectors(this.pos, prev).setY(0).length() / Math.max(dt, 1e-3);
    this.speed = lerp(this.speed, mv, 1 - Math.exp(-dt * 10));
    // facing
    let ty = this.targetYaw;
    if (ty == null || this.fig.faceMove) {
      const mx = this.pos.x - prev.x, mz = this.pos.z - prev.z;
      if (mx * mx + mz * mz > 1e-7) ty = Math.atan2(-mx, -mz);
    }
    if (ty != null) {
      const rate = this.fig.mourner ? 2.2 : 9;
      this.yaw += wrapPi(ty - this.yaw) * (1 - Math.exp(-dt * rate));
    }
    this._place();
  }

  _jerk(a) { this.jerk.t = 0; this.jerk.z = (this.rnd() < 0.5 ? -1 : 1) * a; this.jerk.x = (this.rnd() - 0.3) * a * 0.4; }

  update(dt) {
    if (this.disposed) return;
    if (this._frame === this.chars.frame) return;
    this._frame = this.chars.frame;
    dt = Math.min(dt, 0.1);
    // role visibility
    const vt = this.object3d.userData.visibleTo;
    const role = this.G.local?.role;
    const roleOK = !vt || vt === 'both' || !role || vt === role;
    this.object3d.visible = this.userVisible && roleOK && this._roomVisible();
    // PERF: a hidden figure's ~60 bones are skipped by the scene's per-frame matrix update (ENGINE freezes the
    // scene root's matrix so this flag is honoured); they are recomputed the frame it shows again.
    this.object3d.matrixWorldAutoUpdate = this.object3d.visible;
    if (!this.object3d.visible) return;
    if (this.fig.lod) { // far watchers: no animation work
      const cam = this.G.camera; if (cam && cam.position.distanceToSquared(this.object3d.position) > 900) return;
    }
    if (this._hasPose) this._follow(dt);
    // choose anim
    if (LOCO.has(this.base)) {
      let want = 'idle';
      const mv = this.speed > 0.14 || (this.fig.mourner && this.gait.frozen);
      if (mv) want = (this.base === 'run' || this.speed > 2.1) ? 'run' : 'walk';
      if (this.fig.still && !mv) want = 'stand_still';
      this._switch(want);
    }
    this.animT += dt;
    if (!(this.fig.mourner && this.gait.frozen)) {
      const stride = this.cur === 'run' ? 2.3 : (this.fig.mourner ? 1.9 : 1.35) * (this.sp.H / 1.75);
      this.ph += (this.speed * dt / stride) * Math.PI * 2;
    }
    const ctx = { t: this.animT, ph: this.ph, speed: Math.max(this.speed, 0.3), fig: this.fig, pitch: this.pitch };
    let pose = evalAnim(this.cur, ctx, P());
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendDur);
      pose = mixPose(this.fromPose, pose, smooth(0, 1, this.blend));
    }
    this.lastPose = pose;
    const full = addPose(clonePose(this.rest), pose);
    full._root = pose._root.slice(); full._rootRot = (pose._rootRot || [0, 0, 0]).slice();
    this._layers(full, dt);
    this._applyPose(full);
    this.flashK = lerp(this.flashK, this.flashOn ? 1 : 0, 1 - Math.exp(-dt * 25));
    if (this.torch) this._updateTorch(dt);
    if (this.drips) this._updateDrips(dt);
  }

  _layers(p, dt) {
    const f = this.fig, t = this.chars.time;
    // view pitch (players)
    if (f.torch && this.cur !== 'wave' && this.cur !== 'reach') torchArm(p, this.pitch, this.flashOn || f.alwaysHoldTorch ? 1 : 0.55);
    if (f.player) { add(p, 'head', -this.pitch * 0.55); add(p, 'neck', -this.pitch * 0.2); add(p, 'chest', -this.pitch * 0.08); }
    // look-at
    let ly = 0, lp = 0;
    if (this.lookTarget) {
      const head = this.rig.bones.head;
      head.getWorldPosition(_v);
      _v2.subVectors(this.lookTarget, _v);
      this.object3d.getWorldQuaternion(_q).invert();
      _v2.applyQuaternion(_q);
      const lim = f.ghost || f.mourner ? 2.4 : 1.2;
      ly = clamp(Math.atan2(_v2.x, _v2.z), -lim, lim);
      lp = clamp(Math.atan2(_v2.y, Math.hypot(_v2.x, _v2.z)), -0.7, 0.6);
    }
    const lr = f.mourner || f.ghost ? 1.6 : 5;
    this.look[0] += (ly - this.look[0]) * (1 - Math.exp(-dt * lr));
    this.look[1] += (lp - this.look[1]) * (1 - Math.exp(-dt * lr));
    add(p, 'head', -this.look[1] * 0.7, this.look[0] * 0.62, 0); add(p, 'neck', -this.look[1] * 0.3, this.look[0] * 0.38, 0);
    // the Mourner: drifting head tilt, jerks, twitching fingers
    if (f.mourner) {
      const j = this.jerk; j.t += dt;
      if (this.cur !== 'veil_lift') {
        if (j.t > j.next) { this._jerk(0.22 + this.rnd() * 0.25); j.next = (this.cur === 'walk' ? 3 : 5) + this.rnd() * 6; }
        const env = j.t < 0.05 ? j.t / 0.05 : Math.exp(-(j.t - 0.05) / 0.7);
        add(p, 'head', (j.x || 0) * env, 0, j.z * env);
        add(p, 'neck', 0.06 * env, 0, j.z * 0.3 * env);
        add(p, 'clavL', 0, 0, 0.12 * env * (j.z > 0 ? 1 : 0.3)); add(p, 'clavR', 0, 0, -0.12 * env * (j.z < 0 ? 1 : 0.3));
        const drift = vnoise(t * 0.13, 3.3, this.rnd.seed || 1);
        add(p, 'head', 0.05 * vnoise(t * 0.1, 1, 9), 0.12 * vnoise(t * 0.07, 7, 2), 0.2 + 0.18 * drift);
        if (this.gait.frozen) add(p, 'head', 0, 0, 0.12 * smooth(0, 1.2, this.gait.t));
        for (const S of ['L', 'R']) {
          for (let i = 0; i < 4; i++) {
            const tw = Math.max(0, vnoise(t * 0.9 + i * 3.7, S === 'L' ? 1 : 2, 5)) ;
            const k = tw > 0.42 ? (tw - 0.42) * 2.5 : 0;
            add(p, `f${i}a${S}`, 0, 0, -(S === 'L' ? 1 : -1) * k * 0.6);
            add(p, `f${i}b${S}`, 0, 0, -(S === 'L' ? 1 : -1) * k * 0.8);
          }
        }
      }
    }
    if (f.mimic) add(p, 'head', 0.02, 0, 0.07);
    if (this.extraPose) this.extraPose(p, dt);
    if (f.ghost && f.breathless !== false) { /* perfectly still */ }
  }

  _applyPose(p) {
    const B = this.rig.bones;
    for (const name in B) {
      const b = B[name];
      const r = p[name];
      if (r) { _e.set(r[0], r[1], r[2]); b.quaternion.setFromEuler(_e); } else b.quaternion.identity();
    }
    const hips = B.hips;
    hips.position.copy(hips.userData.restPos);
    if (p._root) { hips.position.x += p._root[0]; hips.position.y += p._root[1]; hips.position.z += p._root[2]; }
  }

  // ---------------------------------------------------------------- torch
  _makeTorch() {
    const G = this.G, s = this.sp.s;
    const L = this.sp.J.handLayoutR;
    const grp = new THREE.Group();
    grp.position.copy(L.down).multiplyScalar(L.palmLen * 0.62).addScaledVector(L.lat, 0.022 * s).addScaledVector(L.front, 0.006);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.35, metalness: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.17, 10, 1).rotateX(Math.PI / 2), bodyMat);
    body.position.z = 0.0;
    const headG = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.05, 12, 1).rotateX(Math.PI / 2), bodyMat);
    headG.position.z = 0.1;
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff0d8, emissiveIntensity: 0, roughness: 0.2 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), lensMat);
    lens.position.z = 0.126;
    grp.add(body, headG, lens);
    // volumetric-looking beam
    const len = 5.5, r1 = 1.9;
    const cg = new THREE.CylinderGeometry(0.026, r1, len, 20, 1, true);
    cg.translate(0, -len / 2, 0); cg.rotateX(-Math.PI / 2); // tip at origin, opening toward +Z
    // uv.y along length: CylinderGeometry gives v=1 at top (tip) -> flip so 0 at tip
    const uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const beam = new THREE.Mesh(cg, beamMaterial().clone());
    beam.position.z = 0.13; beam.frustumCulled = false; beam.renderOrder = 5;
    beam.material.uniforms.uI.value = 0;
    grp.add(beam);
    let spot = null;
    if (this.chars.tier !== 'low' && this.opts.light !== false && !this.fig.mimic) {
      spot = new THREE.SpotLight(0xffe6c8, 0, 16, 0.44, 0.6, 2);
      spot.position.set(0, 0, 0.13);
      const tgt = new THREE.Object3D(); tgt.position.set(0, 0, 4);
      spot.target = tgt; spot.castShadow = false;
      // PERF: the spot lives at the scene root (placed from the hand each frame), so hiding the avatar never drops it
      // from the light list: a light (dis)appearing changes every shader's program key and recompiles all materials.
      const root = this.G?.scene;
      if (root) { root.add(spot, tgt); spot.userData.detached = true; } else grp.add(spot, tgt);
    }
    this.rig.bones.handR.add(grp);
    this.torch = { grp, lensMat, beam, spot, base: this.opts.torchIntensity ?? 30 };
  }
  _killTorch() { if (!this.torch) return; this.torch.grp.removeFromParent(); if (this.torch.spot) { this.torch.spot.removeFromParent(); this.torch.spot.target.removeFromParent(); } this.torch.beam.material.dispose(); this.torch = null; }
  _updateTorch(dt) {
    const T = this.torch, k = this.flashK;
    // aim along the avatar's view direction
    const yaw = this.yaw, pitch = this.pitch;
    _v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    _q.setFromUnitVectors(Z, _v.normalize());
    this.object3d.updateMatrixWorld(true);
    T.grp.parent.getWorldQuaternion(_q2).invert();
    T.grp.quaternion.copy(_q2.multiply(_q));
    const flick = this.flashOn && this._flickT > 0 ? (Math.random() < 0.5 ? 0.2 : 1) : 1;
    if (this._flickT > 0) this._flickT -= dt;
    T.lensMat.emissiveIntensity = 6 * k * flick;
    T.beam.material.uniforms.uI.value = k * flick * (this.opts.beam ?? 1);
    T.beam.material.uniforms.uTime.value = this.chars.time;
    T.beam.visible = k > 0.01;
    if (T.spot) {
      T.spot.intensity = this.object3d.visible ? T.base * k * flick : 0;
      if (T.spot.userData.detached) {
        T.grp.updateWorldMatrix(false, false);
        T.spot.position.set(0, 0, 0.13).applyMatrix4(T.grp.matrixWorld);
        T.spot.target.position.set(0, 0, 4).applyMatrix4(T.grp.matrixWorld);
      }
    }
  }
  flicker(sec = 0.6) { this._flickT = sec; }

  // ---------------------------------------------------------------- drips
  _makeDrips(cfg) {
    const n = cfg.count || 24;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ size: cfg.size || 0.012, map: dropSprite(), transparent: true, depthWrite: false, color: new THREE.Color(0.55, 0.6, 0.68), opacity: 0.55, sizeAttenuation: true });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    this.inner.add(pts);
    const st = [];
    for (let i = 0; i < n; i++) st.push({ p: new THREE.Vector3(), v: 0, wait: Math.random() * 1.5 });
    this.drips = { pts, st, cfg, pos };
  }
  _killDrips() { if (!this.drips) return; this.drips.pts.removeFromParent(); this.drips.pts.geometry.dispose(); this.drips.pts.material.dispose(); this.drips = null; }
  _updateDrips(dt) {
    const D = this.drips, src = D.cfg.points;
    for (let i = 0; i < D.st.length; i++) {
      const s = D.st[i];
      if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) { const q = src[(Math.random() * src.length) | 0]; s.p.copy(q); s.v = 0; } D.pos[i * 3 + 1] = -10; continue; }
      s.v += 9.8 * dt; s.p.y -= s.v * dt;
      if (s.p.y < 0.01) { s.wait = (D.cfg.rate || 0.6) * (0.3 + Math.random()); }
      D.pos[i * 3] = s.p.x; D.pos[i * 3 + 1] = s.p.y; D.pos[i * 3 + 2] = s.p.z;
    }
    D.pts.geometry.attributes.position.needsUpdate = true;
  }
}
