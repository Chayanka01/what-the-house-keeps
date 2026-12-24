// G — the runtime object passed to every module (ENGINE). See docs/ENGINE.md.
import * as THREE from 'three';
import { createBus } from './bus.js';
import { createQuality } from './quality.js';
import { createPost } from './post.js';
import { flag, local } from './util.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, stencil: false, depth: true,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;   // ACES happens in post
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x000000, 1);
  return renderer;
}

export function createG({ canvas }) {
  const bus = createBus();
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020304);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 150);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 1.6, 0);
  scene.add(camera);

  const G = {
    THREE, bus, renderer, scene, camera,
    composer: null, quality: null, post: null,
    local: {
      id: null, role: null, name: '', gender: 'm',
      pos: new THREE.Vector3(0, 0, 0), yaw: 0, pitch: 0, level: 'main', room: null,
      flashOn: false, still: false, state: 'normal', inputLocked: false, lookLocked: false,
      canRun: false, moving: false, speed: 0,
    },
    remote: null,
    net: null, state: null, world: null, chars: null, audio: null, story: null, game: null, ui: null,
    time: 0, dt: 0, frame: 0,
    dev: flag('dev'),
    // dev/test time scale (?ts=4 with ?dev=1): everything — movement, scripts, UI waits — runs N× faster
    renderSkip: flag('dev') ? Math.max(1, Number(new URLSearchParams(location.search).get('rs')) || 1) : 1, // dev/tests: render every Nth frame
    timeScale: flag('dev') ? Math.max(0.25, Math.min(12, Number(new URLSearchParams(location.search).get('ts')) || 1)) : 1,
    solo: flag('solo'),
    started: false, sid: null,
    names: { heir: '', spouse: '' },
    genders: { heir: 'm', spouse: 'f' },
    settings: Object.assign({ volume: 0.9, brightness: 0.5, subtitleSize: 'm', vibrate: true },
      local.get('wthk.settings', {}) || {}),
    fxHandlers: Object.create(null),
    cam: { override: null, fov: 70 },
    _updates: new Set(),
  };

  G.quality = createQuality(G);
  G.composer = createPost(renderer, G.quality);
  G.post = G.composer.params;

  G.onUpdate = (fn) => { G._updates.add(fn); return () => G._updates.delete(fn); };
  G.onFx = (name, fn) => { G.fxHandlers[name] = fn; return () => { if (G.fxHandlers[name] === fn) delete G.fxHandlers[name]; }; };

  G.otherRole = (r = G.local.role) => (r === 'heir' ? 'spouse' : 'heir');

  // Placeholder filling for story text. Prefers story.fill (STORY implements pronouns etc).
  G.text = (s) => {
    if (s == null) return '';
    s = String(s);
    const opts = {
      heirName: G.names.heir || 'Moyna', spouseName: G.names.spouse || '',
      heirGender: G.genders.heir || 'm', spouseGender: G.genders.spouse || 'f',
    };
    try { if (typeof G.story?.fill === 'function') return G.story.fill(s, opts); } catch (e) { console.warn('[engine] story.fill failed', e); }
    const sib = opts.heirGender === 'f' ? 'Baideu' : 'Dada';
    return s.replace(/\{heir\}/g, opts.heirName).replace(/\{spouse\}/g, opts.spouseName)
      .replace(/\{sibling\}/g, sib).replace(/\{name\}/g, G.local.name || '')
      .replace(/\{partner\}/g, G.remote?.name || '');
  };

  // Run an fx locally (after role filtering). meta = {from, to, name, local}
  G._runFx = (name, data, meta) => {
    const to = meta.to || 'both';
    if (to !== 'both' && to !== 'local' && to !== G.local.role) return false;
    const fn = G.fxHandlers[name];
    if (fn) { try { fn(data, meta); } catch (e) { console.error(`[fx] ${name} threw`, e); } }
    bus.emit('fx:' + name, { data, meta });
    if (!fn && !bus.has('fx:' + name) && G.dev) console.debug('[fx] no handler for', name);
    return true;
  };
  G.fx = (name, data = {}, opts = {}) => {
    let to = opts.to || 'both';
    if (to === 'partner') to = G.otherRole();
    if (to === 'self') to = 'local';
    const meta = { from: G.local.role, to, name, local: true };
    if (to !== 'local' && G.net?.sendFx) G.net.sendFx(name, data, to);
    if (to === 'local' || to === 'both' || to === G.local.role) G._runFx(name, data, meta);
  };

  return G;
}
