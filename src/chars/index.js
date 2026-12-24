// CHARS module (src/chars): avatars, the Mourner, apparitions, Watchers, mimic, scare FX. See docs/CHARS.md.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { buildPlayer, buildMourner, buildMaa, buildBudhni, buildDeuta, buildRintu, buildChildMoyna, buildWatcher, WATCHER_VARIANTS, WATCHER_ALIASES, WATCHER_PEOPLE } from './figures.js';
import { shared, cfg } from './materials.js';
import { RES } from './geo.js';
import { createScare } from './scare.js';
import { ANIMS } from './anim.js';

export { WATCHER_VARIANTS, ANIMS };

export default async function createChars(G) {
  const live = new Set();
  const chars = {
    G, time: 0, frame: 0,
    tier: G.quality?.tier || 'med',
    kinds: ['heir', 'spouse', 'mourner', 'old_spouse', 'maa', 'rintu', 'budhni', 'deuta', 'child_moyna', ...WATCHER_VARIANTS.map((v) => 'watcher:' + v), 'mimic:heir', 'mimic:spouse'],
    anims: ANIMS,
    variants: WATCHER_VARIANTS,
  };

  cfg.tier = chars.tier;
  RES.k = chars.tier === 'low' ? 0.72 : 1; // lighter figures on the low tier (≤ 12k tris each)
  const genderOf = (role) => {
    if (G.local?.role === role && G.local.gender) return G.local.gender;
    if (G.remote?.role === role && G.remote.gender) return G.remote.gender;
    return G.genders?.[role] || (role === 'heir' ? 'm' : 'f');
  };
  chars.genderOf = genderOf;

  function build(kind, gender, opts = {}) {
    const [base, arg] = kind.split(':');
    switch (base) {
      case 'heir': case 'spouse': return buildPlayer(base, gender || genderOf(base), opts);
      case 'mimic': return buildPlayer(arg === 'spouse' ? 'spouse' : 'heir', gender || genderOf(arg === 'spouse' ? 'spouse' : 'heir'), { mimic: true });
      case 'mourner': return buildMourner(gender || genderOf('spouse'), opts);
      case 'old_spouse': return buildMourner(gender || genderOf('spouse'), Object.assign({ unveiled: true, noGait: true }, opts));
      case 'maa': return buildMaa(opts);
      case 'rintu': return buildRintu(opts);
      case 'budhni': return buildBudhni(opts);
      case 'deuta': return buildDeuta(opts);
      case 'child_moyna': return buildChildMoyna(gender || genderOf('heir'));
      case 'watcher': {
        const v = WATCHER_ALIASES[arg] || arg || 'tall_woman';
        if (WATCHER_PEOPLE.includes(v)) { // a family member, standing perfectly still, a little wrong
          const b = build(v, v === 'child_moyna' ? genderOf('heir') : null, opts);
          Object.assign(b.fig, { ghost: true, still: true, lod: true, defaultAnim: v === 'rintu' ? 'hide' : 'stand_still' });
          b.drips = v === 'rintu' ? b.drips : null;
          return b;
        }
        if (v === 'couple') return buildWatcher('woman', String(opts.seed ?? opts.id ?? 'w'));
        if (!WATCHER_VARIANTS.includes(v)) console.warn('[chars] unknown watcher variant', arg, '- using tall_woman');
        return buildWatcher(WATCHER_VARIANTS.includes(v) ? v : 'tall_woman', String(opts.seed ?? opts.id ?? 'w'));
      }
      default:
        console.warn('[chars] unknown kind', kind, '- using a watcher');
        return buildWatcher('tall_woman', kind);
    }
  }
  chars._rebuild = (kind, g, opts) => { try { return build(kind, g, opts); } catch (e) { console.error('[chars] rebuild failed', e); return null; } };
  chars._unregister = (a) => live.delete(a);

  chars.createAvatar = (kind, opts = {}) => {
    let built;
    try { built = build(kind, opts.gender, opts); } catch (e) { console.error('[chars] build failed for', kind, e); built = build('watcher:tall_woman', null, {}); }
    const a = new Avatar(chars, kind, built, opts);
    const [base, arg] = kind.split(':');
    a.gender = opts.gender || (base === 'heir' || base === 'spouse' ? genderOf(base) : base === 'mimic' ? genderOf(arg) : base === 'mourner' || base === 'old_spouse' ? genderOf('spouse') : null);
    a.play(built.fig.defaultAnim || (built.fig.still ? 'stand_still' : 'idle'));
    if (kind === 'watcher:couple' && !opts._partner) { // two of them, side by side, not touching
      const b = chars.createAvatar('watcher:man', Object.assign({}, opts, { add: false, _partner: true, seed: String(opts.seed ?? 'w') + 'b' }));
      a.object3d.add(b.object3d);
      b.setPose({ pos: new THREE.Vector3(-0.62, 0, -0.05), yaw: Math.PI + 0.08 }, { snap: true });
      a.partner = b;
      const d0 = a.dispose.bind(a); a.dispose = () => { b.dispose(); d0(); };
      const v0 = a.setVisible.bind(a); a.setVisible = (v) => { v0(v); b.setVisible(v); return a; };
    }
    if (opts.add !== false && G.scene) G.scene.add(a.object3d);
    if (opts.pos) a.setPose({ pos: opts.pos, yaw: opts.yaw ?? 0 }, { snap: true });
    live.add(a);
    return a;
  };
  chars.list = () => [...live];

  // ---------------------------------------------------------------- watchers
  const wmap = new Map();
  chars.watchers = {
    spawn(id, variant, anchorId, visibleTo = 'both', opts = {}) {
      if (wmap.has(id)) chars.watchers.remove(id);
      const a = chars.createAvatar('watcher:' + (variant || 'tall_woman'), Object.assign({ seed: id }, opts));
      a.object3d.userData.visibleTo = visibleTo || 'both';
      a.object3d.userData.ghostId = id;
      a.object3d.userData.watcher = true;
      a.id = id;
      const anc = anchorId && G.world?.anchors?.get?.(anchorId);
      if (anc) {
        a.setPose({ pos: anc.pos, yaw: anc.yaw ?? (anc.rotY || 0) + Math.PI }, { snap: true });
        a.level = anc.level;
      } else if (opts.pos) a.setPose({ pos: opts.pos, yaw: opts.yaw || 0 }, { snap: true });
      else if (anchorId) { console.warn('[chars] watcher anchor missing:', anchorId); a.setVisible(false); }
      // Watchers are static: update the skeleton once, then only when visible & near
      wmap.set(id, a);
      return a;
    },
    get: (id) => wmap.get(id),
    remove(id) { const a = wmap.get(id); if (a) { a.dispose(); wmap.delete(id); } },
    list: () => [...wmap.values()],
    clear() { for (const id of [...wmap.keys()]) chars.watchers.remove(id); },
  };

  // ---------------------------------------------------------------- lightning
  let flash = 0, flashT = 0, flashPeak = 0;
  chars.lightning = (intensity = 1) => { flashPeak = Math.max(flashPeak, intensity); flashT = 0; };
  G.bus?.on?.('world:lightning', (d) => chars.lightning(typeof d === 'number' ? d : (d?.intensity ?? 1)));

  const _m = new THREE.Matrix3();
  const flashWorld = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
  chars.update = (dt) => {
    dt = Math.min(dt || 0.016, 0.1);
    chars.time += dt; chars.frame++;
    shared.uTime.value = chars.time;
    // lightning: double flicker then decay
    if (flashPeak > 0) {
      flashT += dt;
      const t = flashT;
      flash = flashPeak * (t < 0.06 ? 1 : t < 0.12 ? 0.2 : t < 0.2 ? 0.85 : Math.exp(-(t - 0.2) * 6));
      if (t > 1.2) { flashPeak = 0; flash = 0; }
    }
    shared.uFlash.value = flash * 0.6;
    if (G.camera) { _m.setFromMatrix4(G.camera.matrixWorldInverse); shared.uFlashDir.value.copy(flashWorld).applyMatrix3(_m).normalize(); }
    for (const a of live) a.update(dt);
    chars.scare.update(dt);
  };

  chars.scare = createScare(chars);
  // build the close-up figures ahead of time so the first scare doesn't hitch
  setTimeout(() => { try { chars.scare.prewarm(); } catch (e) { /* */ } }, 2500);
  chars.dispose = () => { for (const a of [...live]) a.dispose(); chars.scare.dispose?.(); };
  return chars;
}
