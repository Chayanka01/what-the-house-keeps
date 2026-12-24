// Director / pacing. Host: picks scares from the catalogue (budget per chapter, cooldowns, never the same
// scare twice in a run, at most `loud` loud ones per chapter). Every phone: tension → audio, heartbeat,
// occasional lightning outside. Scares are executed on the target phone (fx 'scare').
import { PACING, SCARES } from './data.js';
import { clamp, lerp, shuffle, later, sleep } from './util.js';

export function createDirector(S) {
  const { G, H } = S;
  const { V, toV, arr } = H;
  let cooldown = 45, quiet = 0, lightningT = 8;

  // ── host ──
  function hostUpdate(dt) {
    const ch = S.chapter();
    const pace = PACING[ch]; if (!pace) return;
    if (S.flag('ended')) return;
    // lightning (shared, so both phones flash together)
    lightningT -= dt;
    if (lightningT <= 0) {
      lightningT = ch === 0 ? 9 + S.rand() * 12 : 18 + S.rand() * 30;
      S.fx('lightning', { intensity: 0.6 + S.rand() * 0.4, near: S.rand() < 0.3 }, 'both');
    }
    if (S.busy()) return;
    cooldown -= dt;
    if (cooldown > 0) return;
    const used = G.state.get('dir.used') || [];
    const n = G.state.get(`dir.n${ch}`) || 0;
    const loud = G.state.get(`dir.l${ch}`) || 0;
    if (n >= pace.budget) { cooldown = 30; return; }
    const ps = S.players().filter((p) => !p.bot || G.solo);
    const mournerOn = !!G.state.get('mourner.on');
    const cands = shuffle(SCARES.filter((s) => s.ch.includes(ch) && !used.includes(s.id) && (!s.loud || loud < pace.loud)
      && !(s.mourner === false && mournerOn)), S.rand);
    for (const s of cands) {
      const targets = pickTargets(s, ps);
      if (!targets) continue;
      if (s.apart) {
        const [a, b] = S.players();
        if (!a || !b || a.pos.distanceTo(b.pos) < 7 || a.room === b.room) continue;
      }
      used.push(s.id);
      G.state.set('dir.used', used);
      G.state.set(`dir.n${ch}`, n + 1);
      if (s.loud) G.state.set(`dir.l${ch}`, loud + 1);
      for (const t of targets) S.fx('scare', { id: s.id, seed: Math.floor(S.rand() * 1e6) }, t);
      cooldown = s.loud ? 120 + S.rand() * 60 : 70 + S.rand() * 60;
      return;
    }
    cooldown = 20;
  }

  function pickTargets(s, ps) {
    const live = ps.filter((p) => !S.isTaken(p.role) && p.state !== 'cutscene' && !p.bot);
    if (!live.length) return null;
    if (s.who === 'both') return ['both'];
    let pool = s.who === 'any' ? live : live.filter((p) => p.role === s.who);
    if (s.rooms) pool = pool.filter((p) => s.rooms.includes(p.room));
    if (!pool.length) return null;
    return [pool[Math.floor(S.rand() * pool.length)].role];
  }

  // ── every phone: tension / heartbeat ──
  let tensionShown = 0, hb = 0, buzzT = 0;
  function clientUpdate(dt) {
    const ch = S.chapter();
    const pace = PACING[ch] || PACING[0];
    const chT = (S.time() - (S.local.chapterStart || 0)) / 60;
    let t = lerp(pace.t[0], pace.t[1], clamp(chT / pace.min, 0, 1));
    const md = S.local.mournerDist ?? Infinity;
    const st = G.state?.get?.('mourner.st');
    if (Number.isFinite(md)) {
      t += clamp(1 - md / 16, 0, 1) * 0.45;
      if (st === 'pursuing') t += 0.25;
    }
    if (S.local.counting) t += 0.15;
    if (G.local.state === 'taken' || G.local.state === 'pocket') t = 0.2;
    t = clamp(t, 0, 1);
    tensionShown += (t - tensionShown) * Math.min(1, dt * 0.8);
    H.audio.tension(tensionShown);
    const want = Number.isFinite(md) && md < 11 ? clamp(1 - md / 11, 0, 1) : 0;
    hb += (want - hb) * Math.min(1, dt * 2);
    H.audio.heartbeat(hb < 0.03 ? 0 : hb);
    buzzT -= dt;
    if (hb > 0.6 && st === 'pursuing' && buzzT <= 0 && G.settings?.vibrate !== false) { buzzT = 0.9; G.ui?.vibrate?.([30, 120, 40]); }
  }

  // ── scare execution on the target phone ──
  // quiet, uncanny scares: the house goes silent first (AUDIO's hush), then the sound comes into the silence
  const HUSHED = new Set(['knock_hatch', 'glass_tap', 'piano_lone', 'door_creak', 'object_fall', 'footsteps_above', 'whisper_here', 'maa_come_eat']);
  function runScare(d) {
    const id = d?.id;
    if (HUSHED.has(id) && typeof G.audio?.hush === 'function') {
      try { G.audio.hush(1000); } catch (e) { /* */ }
      later(() => execScare(d), 1000);
    } else execScare(d);
  }
  function execScare({ id }) {
    const me = G.local.pos ? G.local.pos.clone() : V();
    const behind = () => { const f = V(); G.camera.getWorldDirection(f); f.y = 0; f.normalize(); return me.clone().addScaledVector(f, -1.2).setY(me.y + 1.5); };
    const ahead = (d) => { const f = V(); G.camera.getWorldDirection(f); f.y = 0; f.normalize(); return me.clone().addScaledVector(f, d); };
    const above = () => me.clone().setY(me.y + 3.6);
    const sub = (k) => { if (G.story?.subtitles?.[k]) G.ui?.subtitle?.(H.text(G.story.subtitles[k]), { ms: 3000 }); };
    switch (id) {
      case 'lightning_tea': {
        S.lightningLocal(1, true);
        const p = H.anchorPos('ghost_01');
        if (p) H.call(G.chars?.scare, 'flashFigure', 'watcher:woman', p, 260);
        break;
      }
      case 'search_calls': {
        const far = me.clone().add(V(40, -8, -30));
        S.say('vo_search_calls_a', { pos: far });
        later(() => S.say('vo_search_calls_b', { pos: me.clone().add(V(-50, -10, -20)) }), 3800);
        later(() => S.say('vo_search_calls_c', { pos: me.clone().add(V(10, -14, -60)) }), 8200);
        break;
      }
      case 'piano_lone': {
        const p = H.placePos('piano');
        H.audio.play('piano_lone', { pos: p || ahead(-6) }); sub('snd_piano_note');
        break;
      }
      case 'footsteps_above': {
        const p0 = above();
        for (let i = 0; i < 7; i++) later(() => H.audio.play('creak_' + (1 + (i % 6)), { pos: p0.clone().add(V(i * 0.7, 0, 0)), volume: 0.8 }), i * 900);
        sub('snd_footsteps_above');
        break;
      }
      case 'mirror_face': {
        const mirror = H.ia('dressing_mirror')?.object3d || null;
        if (G.chars?.scare?.faceInMirror) H.call(G.chars.scare, 'faceInMirror', mirror, 900);
        else H.call(G.chars?.scare, 'flashFigure', 'maa', behind(), 500);
        H.audio.stinger('sting_hit'); G.ui?.vibrate?.([60, 40, 120]);
        break;
      }
      case 'maa_come_eat': {
        const p = H.placePos('dining_room') || ahead(-8);
        S.say('vo_maa_come_eat', { pos: p });
        break;
      }
      case 'knock_hatch': {
        const p = H.placePos('dumbwaiter_top') || ahead(3);
        H.audio.play('knock_3', { pos: p }); sub('snd_knock');
        break;
      }
      case 'wet_footprints': {
        const from = ahead(6), to = me.clone().addScaledVector(V().subVectors(me, from).normalize(), 0.6);
        H.call(G.chars?.scare, 'wetFootprints', from, to);
        later(() => H.audio.play('mourner_drip', { pos: to, volume: 0.6 }), 600);
        sub('snd_drip_steps');
        break;
      }
      case 'whisper_here': S.say('vo_whisper_here', { private: true }); break;
      case 'door_creak': {
        const p = ahead(-5); H.audio.play('door_creak_slow', { pos: p });
        break;
      }
      case 'mimic': S.mimic(); break;
      case 'rintu_shh': S.say('vo_rintu_shh', { private: true }); break;
      case 'object_fall': H.audio.play('object_fall', { pos: me.clone().add(V(6 * (Math.random() - 0.5), 0, 6 * (Math.random() - 0.5))) }); break;
      case 'lightning_figure': {
        S.lightningLocal(1, true);
        // a figure in the doorway, for one flash
        const p = ahead(5.5);
        H.call(G.chars?.scare, 'flashFigure', 'mourner', p, 220);
        H.audio.stinger('sting_soft_' + (1 + Math.floor(Math.random() * 3)));
        break;
      }
      case 'well_sib': {
        const p = H.placePos('well_top') || H.placePos('well') || ahead(-10);
        const hg = G.genders?.heir || (G.local.role === 'heir' ? G.local.gender : G.remote?.gender);
        S.say(hg === 'm' ? 'vo_well_sib_dada' : 'vo_well_sib_baideu', { pos: p });
        break;
      }
      case 'budhni_water': {
        const p = behind();
        S.say('vo_budhni_water', { pos: p });
        break;
      }
      case 'glass_tap': H.audio.play('glass_tap', { pos: ahead(2.5) }); break;
      default: break;
    }
    if (G.dev) console.debug('[game] scare', id);
  }

  return { hostUpdate, clientUpdate, runScare, resetCooldown(s = 45) { cooldown = s; } };
}
