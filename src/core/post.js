// Render pipeline (ENGINE): scene → HDR target → half-res dual-filter bloom → one final pass
// (FXAA, CA, bloom + dirt, exposure, ACES, grade, brightness, vignette, grain, taken warp, glitch, fade).
import * as THREE from 'three';
import { fullscreenVert, prefilterFrag, downFrag, upFrag, finalFrag } from './shaders.js';

export const POST_DEFAULTS = {
  exposure: 1.0, bloom: 0.85, threshold: 0.85, knee: 0.5, bloomRadius: 1.0, dirt: 0.3,
  ca: 0.35, vignette: 0.6, grain: 0.05, fade: 0, fadeColor: [0, 0, 0], taken: 0, glitch: 0,
  saturation: 0.86, contrast: 1.07, lift: [0.010, 0.012, 0.020], gamma: [1, 1, 1], gain: [1.03, 1.0, 0.96],
  tint: [1, 1, 1], userGamma: 1, toneMap: 0,
};

function makeDirt() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 144);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256, y = rnd() * 144, r = 3 + rnd() * (i < 8 ? 40 : 12);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.08 + rnd() * (i < 8 ? 0.12 : 0.35);
    gr.addColorStop(0, `rgba(255,240,220,${a})`); gr.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function createPost(renderer, quality) {
  const caps = renderer.capabilities;
  const ext = renderer.extensions;
  const canHalf = caps.isWebGL2 && (ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float'));
  const hdrType = canHalf ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const params = { ...POST_DEFAULTS };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const quad = new THREE.Mesh(geo);
  quad.frustumCulled = false;
  const qscene = new THREE.Scene();
  qscene.add(quad);
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const mk = (frag, uniforms) => new THREE.ShaderMaterial({
    vertexShader: fullscreenVert, fragmentShader: frag, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const rtOpts = { type: hdrType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };

  const sceneRT = new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, depthBuffer: true, stencilBuffer: false });
  sceneRT.texture.name = 'sceneHDR';

  const prefilter = mk(prefilterFrag, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uKnee: { value: 0.5 } });
  const down = mk(downFrag, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const up = mk(upFrag, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 } });
  const dirtTex = makeDirt();
  const finalU = {
    tScene: { value: sceneRT.texture }, tBloom: { value: null }, tDirt: { value: dirtTex },
    uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
    uExposure: { value: 1 }, uBloom: { value: 1 }, uDirt: { value: 0 }, uCA: { value: 0 }, uVignette: { value: 0 },
    uGrain: { value: 0 }, uFade: { value: 0 }, uFadeColor: { value: new THREE.Color(0, 0, 0) }, uTaken: { value: 0 },
    uGlitch: { value: 0 }, uSaturation: { value: 1 }, uContrast: { value: 1 }, uLift: { value: new THREE.Vector3() },
    uGamma: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    uUserGamma: { value: 1 }, uFxaa: { value: 1 }, uHasBloom: { value: 1 }, uToneMap: { value: 0 },
  };
  const finalM = mk(finalFrag, finalU);

  let downs = [], ups = [];
  let W = 1, H = 1;

  function alloc() {
    downs.forEach((r) => r.dispose()); ups.forEach((r) => r.dispose());
    downs = []; ups = [];
    const n = Math.max(2, quality.bloomMips || 4);
    let w = Math.max(1, W >> 1), h = Math.max(1, H >> 1);
    for (let i = 0; i < n; i++) {
      downs.push(new THREE.WebGLRenderTarget(w, h, rtOpts));
      ups.push(new THREE.WebGLRenderTarget(w, h, rtOpts));
      w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    }
  }

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(qscene, qcam);
  }

  const post = {
    params, hdr: canHalf, sceneRT,
    sceneCalls: 0, sceneTris: 0,
    setSize(w, h) {
      W = Math.max(1, Math.floor(w)); H = Math.max(1, Math.floor(h));
      sceneRT.setSize(W, H);
      alloc();
    },
    render(scene, camera, time) {
      const info = renderer.info;
      info.reset();
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      post.sceneCalls = info.render.calls; post.sceneTris = info.render.triangles;

      const p = params;
      const bloomOn = quality.bloom !== false && p.bloom > 0.001;
      if (bloomOn) {
        const n = downs.length;
        prefilter.uniforms.tSrc.value = sceneRT.texture;
        prefilter.uniforms.uTexel.value.set(1 / W, 1 / H);
        prefilter.uniforms.uThreshold.value = p.threshold;
        prefilter.uniforms.uKnee.value = p.knee;
        pass(prefilter, downs[0]);
        for (let i = 1; i < n; i++) {
          down.uniforms.tSrc.value = downs[i - 1].texture;
          down.uniforms.uTexel.value.set(1 / downs[i - 1].width, 1 / downs[i - 1].height);
          pass(down, downs[i]);
        }
        // up chain: ups[n-1] isn't needed; start from smallest down level
        let src = downs[n - 1];
        for (let i = n - 2; i >= 0; i--) {
          up.uniforms.tSrc.value = src.texture;
          up.uniforms.tBase.value = downs[i].texture;
          up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
          up.uniforms.uRadius.value = p.bloomRadius;
          pass(up, ups[i]);
          src = ups[i];
        }
        finalU.tBloom.value = ups[0].texture;
      }
      const u = finalU;
      u.uRes.value.set(W, H);
      u.uTime.value = time % 1000;
      u.uExposure.value = p.exposure;
      u.uBloom.value = p.bloom / Math.max(1, downs.length - 1);
      u.uDirt.value = p.dirt;
      u.uCA.value = p.ca;
      u.uVignette.value = p.vignette;
      u.uGrain.value = p.grain;
      u.uFade.value = p.fade;
      u.uFadeColor.value.setRGB(p.fadeColor[0], p.fadeColor[1], p.fadeColor[2]);
      u.uTaken.value = p.taken;
      u.uGlitch.value = p.glitch;
      u.uSaturation.value = p.saturation;
      u.uContrast.value = p.contrast;
      u.uLift.value.fromArray(p.lift);
      u.uGamma.value.fromArray(p.gamma);
      u.uGain.value.fromArray(p.gain);
      u.uTint.value.fromArray(p.tint);
      u.uUserGamma.value = p.userGamma;
      u.uFxaa.value = quality.fxaa === false ? 0 : 1;
      u.uHasBloom.value = bloomOn ? 1 : 0;
      u.uToneMap.value = p.toneMap;
      pass(finalM, null);
    },
    dispose() {
      sceneRT.dispose(); downs.forEach((r) => r.dispose()); ups.forEach((r) => r.dispose());
      [prefilter, down, up, finalM].forEach((m) => m.dispose()); dirtTex.dispose(); geo.dispose();
    },
  };
  return post;
}
