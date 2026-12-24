// Puzzles & interactables. hostInteract = authoritative logic (host); localInteract = what this phone shows
// right away (notes, keypad, piano, crank button). Interactable enable/prompt state is derived from shared
// state on every phone (syncInteractables), so it survives host changes and Continue.
import { later, sleep } from './util.js';
import { READABLES, READ_MAP } from './data.js';

export function createPuzzles(S) {
  const { G, H } = S;
  const { toV, arr } = H;
  const P = (k, d) => G.story?.ui?.[k] || d;

  // ───────── interactable rules (every phone) ─────────
  const lastIA = {};
  function rules(st) {
    const ch = st.chapter ?? 0;
    const f = st.f || {};
    const it = st.items || {};
    const me = G.local.role;
    const r = {};
    const set = (id, enabled, prompt, visibleTo) => { r[id] = { enabled: !!enabled, prompt, visibleTo }; };
    set('key_urli', ch === 0 && !f.key, P('p_lift', 'Lift'));
    set('front_door', ch === 0 && !f.frontDoor, f.key ? P('p_unlock', 'Unlock') : P('p_open', 'Open'));
    set('maa_letter', ch >= 1, P('p_read', 'Read'));
    set('deuta_coat', ch === 1, P('p_look', 'Look'));
    set('photo_code', ch >= 2, P('p_look', 'Look'));
    set('study_safe', ch === 2 && !f.safeOpen, P('p_open', 'Open'));
    set('dumbwaiter_top', ch === 2 && (it.fuse === me || !f.fuseDown), it.fuse === me ? P('p_send', 'Send it down') : P('p_open', 'Open'));
    set('dumbwaiter_bottom', ch === 2 && (it.fuse === 'dw' || !f.fuseIn), P('p_receive', 'Take it out'));
    set('fuse_board', ch === 2 && !f.fuseIn, it.fuse === me ? P('p_use', 'Use') : P('p_look', 'Look'));
    set('music_box', ch === 3, P('p_listen', 'Listen'), 'heir');
    set('piano', ch >= 1 && ch <= 4, P('p_play', 'Play'));
    set('floorboard', ch === 3 && f.melody && !f.boardUp, P('p_lift', 'Lift'));
    set('rintu_box', ch === 3 && f.boardUp && !f.hasKey, P('p_open', 'Open'));
    set('clock', ch >= 1 && ch <= 4, it.pendulum === me ? P('p_place', 'Put it back') : P('p_look', 'Look'));
    set('generator_crank', ch === 4 && !f.pendulumIn, P('p_crank', 'Crank'));
    set('pendulum', ch === 4 && !f.pendulum, P('p_pick', 'Pick up'));
    set('locked_room_door', ch >= 3 && !f.lockedOpen, it.key === me && ch === 5 ? P('p_unlock', 'Unlock') : P('p_look', 'Look'));
    set('gramophone', ch >= 1, P('p_look', 'Look'));
    set('dressing_mirror', ch >= 1, P('p_look', 'Look'));
    set('well', ch >= 1, P('p_look', 'Look'));
    set('maa_box', ch === 5 && f.lockedOpen, P('p_open', 'Open'), 'heir');
    set('place_card', ch === 5 && f.lockedOpen, P('p_read', 'Read'), 'spouse');
    // generic readables
    const roleOnly = { rintu_drawings: 'heir', drawing_melody: 'spouse', nursery_drawings: 'spouse', drawing_well: 'spouse', scratch_wait: 'spouse' };
    const meTaken = !!(st.taken && st.taken[me]);
    set('pocket_ch2_exit', meTaken, P('pocketExitPrompt', 'Go out'));
    set('pocket_ch4_exit', meTaken, P('pocketExitPrompt', 'Go out'));
    const chFrom = { nursery_drawings: 3, ledger: 1, family_photos: 1, telephone: 1, radio: 1, photo_code: 2, scratch_go: 2, scratch_take: 2, scratch_keep: 4, scratch_wait: 2, rintu_drawings: 3, drawing_melody: 3, drawing_well: 3, budhni_card: 1, estate_ledger: 1, photo_family: 1, photo_wedding: 1, photo_funeral: 1 };
    for (const id of READABLES) if (!r[id]) set(id, ch >= (chFrom[id] ?? 0), P('p_read', 'Read'), roleOnly[id]);
    return r;
  }

  function syncInteractables(st) {
    const w = G.world; if (!w?.setInteractable) return;
    const r = rules(st);
    for (const id of Object.keys(r)) {
      if (!w.interactables?.has?.(id)) continue;
      const v = r[id];
      const opts = { enabled: v.enabled, prompt: H.text(v.prompt || '') };
      if (v.visibleTo) opts.visibleTo = v.visibleTo;
      const k = JSON.stringify(opts);
      if (lastIA[id] === k) continue;
      lastIA[id] = k;
      try { w.setInteractable(id, opts); } catch (e) { console.error('[game] setInteractable', id, e); }
    }
  }

  // ───────── notes with runtime text ─────────
  const tmpl = {};
  function prepNote(id) {
    const n = G.story?.notes?.[id];
    if (!n) return id;
    if (id === 'photo_code') {
      tmpl.photo_code ??= n.bodyHeir;
      n.bodyHeir = tmpl.photo_code.split('{safe_code}').join((S.st('code') || '0000').split('').join(' '));
    }
    if (id === 'drawing_melody') {
      tmpl.drawing_melody ??= n.body;
      const cols = colourNames();
      const dots = S.melody().map((k) => '● ' + (cols[k - 1] || ('key ' + k))).join('   ');
      n.body = tmpl.drawing_melody + '\n\n' + dots;
    }
    if (id === 'maa_letter' && G.solo && G.local.role === 'spouse') {
      // alone: the bot "reads it aloud" — show the English
      G.story.notes.maa_letter_aloud ??= { title: H.text('{heir} reads it to you, slowly'), style: 'handwriting', body: n.bodyHeir };
      return 'maa_letter_aloud';
    }
    return id;
  }
  function colourNames() {
    const pc = G.ui?.PIANO_COLORS;
    if (Array.isArray(pc) && pc.length >= 8) return pc.map((c) => (typeof c === 'string' ? (c.startsWith('#') ? null : c) : c?.name) || null).map((n, i) => n || G.story?.ui?.pianoColors?.[i]);
    return G.story?.ui?.pianoColors || ['red', 'orange', 'yellow', 'green', 'sky blue', 'dark blue', 'purple', 'white'];
  }
  S.colourNames = colourNames;
  function showNote(id) {
    if (!G.story?.notes?.[id]) return Promise.resolve();
    const nid = prepNote(id);
    try { return G.ui?.showNote?.(nid) || Promise.resolve(); } catch (e) { console.error(e); return Promise.resolve(); }
  }
  S.showNote = showNote;

  // ───────── local reactions (this phone) ─────────
  let crank = null, crankNear = false;
  let pianoUI = null;
  function localInteract(id) {
    const st = G.state?.get?.() || {};
    const ch = st.chapter ?? 0; const f = st.f || {}; const it = st.items || {};
    const me = G.local.role;
    if (id === 'study_safe' && ch === 2 && !f.safeOpen) { openKeypad(); return; }
    if (id === 'piano' && ch >= 1) { openPiano(); return; }
    if (id === 'generator_crank' && ch === 4) { showCrank(); return; }
    if (id === 'clock' && it.pendulum !== me) { showNote('clock'); return; }
    if (id === 'locked_room_door' && !(ch === 5 && it.key === me)) {
      H.audio.play('door_locked', { pos: H.iaPos(id) });
      G.ui?.toast?.(H.text(ch < 5 ? G.story?.hints?.ch3_key_door : G.story?.hints?.ch5_door));
      return;
    }
    if (id === 'deuta_coat') { H.audio.play('coat_rustle', { pos: H.iaPos(id) }); showNote('deuta_coat'); return; }
    if (id === 'music_box') { showNote('music_box'); return; }
    if (id === 'rintu_box' && f.boardUp && !f.hasKey) { H.audio.play('tinbox_open', { pos: H.iaPos(id) }); showNote('rintu_box'); return; }
    if (id === 'maa_letter') { H.audio.play('paper'); }
    if (id === 'pocket_ch2_exit' || id === 'pocket_ch4_exit') return;
    const nid = READ_MAP[id];
    if (nid && G.story?.notes?.[nid]) { showNote(nid); }
  }

  async function openKeypad() {
    let code = null;
    if (G.ui?.keypad) { try { code = await G.ui.keypad({ title: H.text(P('safeTitle', 'The safe')), digits: 4, help: H.text(P('safeHelp', '')) || undefined }); } catch (e) { code = null; } }
    else code = await fallbackKeypad();
    if (code == null) return;
    G.net?.intent?.('game.safe', { code: String(code) });
  }
  function fallbackKeypad() {
    // minimal DOM keypad if ENGINE's isn't there
    return new Promise((res) => {
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ddd;font:20px Georgia,serif';
      let v = '';
      const out = document.createElement('div'); out.style.cssText = 'font-size:34px;letter-spacing:12px;margin:10px;min-height:44px';
      const grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(5,64px);gap:8px';
      const done = (r) => { el.remove(); res(r); };
      for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']) {
        const b = document.createElement('button'); b.textContent = k;
        b.style.cssText = 'height:56px;font-size:24px;background:#222;color:#eee;border:1px solid #555;border-radius:8px';
        b.onclick = () => { v += k; out.textContent = v; if (v.length >= 4) later(() => done(v), 250); };
        grid.appendChild(b);
      }
      const x = document.createElement('button'); x.textContent = P('keypadCancel', 'Step away');
      x.style.cssText = 'margin-top:16px;background:none;color:#aaa;border:none;font-size:18px';
      x.onclick = () => done(null);
      const t = document.createElement('div'); t.textContent = H.text(P('safeTitle', 'The safe'));
      el.append(t, out, grid, x);
      document.body.appendChild(el);
    });
  }

  function openPiano() {
    if (pianoUI) return;
    try { pianoUI = G.ui?.piano?.(true) || null; } catch (e) { pianoUI = null; }
    if (!pianoUI) { S.warnOnce('piano', 'G.ui.piano missing'); return; }
    G.ui?.setHint?.(H.text(G.story?.hints?.ch3_piano));
  }
  G.bus?.on?.('piano:key', (e) => {
    if (!e) return;
    G.net?.intent?.('game.piano', { key: e.key });
  });
  S.closePiano = () => { try { pianoUI?.close?.(); } catch (e) { /* */ } pianoUI = null; };

  function showCrank() {
    if (crank) return;
    try { crank = G.ui?.crankButton?.(true) || null; } catch (e) { crank = null; }
    crankNear = true;
    G.ui?.setHint?.(H.text(G.story?.hints?.ch4_crank_hold));
    if (crank?.onChange) crank.onChange((held) => G.net?.intent?.('game.crank', { down: !!held }));
  }
  G.bus?.on?.('crank:hold', (e) => { if (crank && !crank.onChange) G.net?.intent?.('game.crank', { down: !!e?.down }); });
  function hideCrank() {
    if (!crank) return;
    try { G.ui?.crankButton?.(false); } catch (e) { /* */ }
    crank = null; crankNear = false;
    G.net?.intent?.('game.crank', { down: false });
  }

  function clientUpdate() {
    if (crank) {
      const p = H.iaPos('generator_crank');
      const far = p && G.local.pos && G.local.pos.distanceTo(p) > 3.2;
      if (far || S.chapter() !== 4 || S.flag('pendulumIn') || S.isTaken(G.local.role)) hideCrank();
    }
    if (pianoUI && (S.flag('melody') || S.chapter() > 4 || S.isTaken(G.local.role))) {
      const p = H.iaPos('piano');
      if (S.flag('melody') || (p && G.local.pos && G.local.pos.distanceTo(p) > 4)) S.closePiano();
    }
  }

  // ───────── host logic ─────────
  let pianoBuf = [];
  function hostInteract(id, by) {
    const st = G.state.get() || {};
    const ch = st.chapter ?? 0; const f = st.f || {}; const it = st.items || {};
    const pos = H.iaPos(id);
    const sound = (name, to = 'both', extra = {}) => S.fx('sound', { name, pos: arr(pos), ...extra }, to);
    switch (id) {
      case 'key_urli':
        if (ch === 0 && !f.key) {
          S.setFlag('key'); sound('key_pickup', by);
          S.fx('toast', { text: H.text(G.story?.hints?.ch0_door) }, by);
        }
        break;
      case 'front_door':
        if (ch !== 0 || f.frontDoor) break;
        if (!f.key) { sound('door_locked', 'both'); S.fx('hint', { text: H.text(G.story?.hints?.ch0_key) }, 'both'); break; }
        S.setFlag('frontDoor'); S.set('doors.front_door', 'open'); sound('door_unlock', 'both');
        later(() => sound('door_creak_slow', 'both'), 500);
        break;
      case 'maa_letter':
        if (by === 'heir') S.setFlag('letterHeir'); else S.setFlag('letterSpouse');
        if (by === 'spouse' && !f.letterHeir && !G.solo) S.fx('hint', { text: H.text(G.story?.hints?.ch1_letter_spouse) }, 'spouse');
        if (by === 'heir' && !G.solo) S.fx('hint', { text: H.text(G.story?.hints?.ch1_letter_heir) }, 'heir');
        break;
      case 'deuta_coat':
        if (ch === 1 && !f.coatEcho) { S.setFlag('coatEcho'); later(() => S.fx('say', { id: 'vo_deuta_coat', pos: arr(pos ? pos.clone().add(H.V(-14, 2, -10)) : null) }, 'both'), 2500); }
        S.setFlag('coatSeen');
        break;
      case 'photo_code':
        if (by === 'heir') S.setFlag('codeSeen');
        break;
      case 'dumbwaiter_top':
        if (ch === 2 && it.fuse === by) {
          S.setItem('fuse', 'dw'); S.setFlag('fuseDown');
          sound('dumbwaiter_rope', 'both'); S.fx('toast', { text: P('dumbwaiterSent', '') }, by);
          const bp = H.iaPos('dumbwaiter_bottom');
          later(() => S.fx('sound', { name: 'dumbwaiter_bump', pos: arr(bp) }, 'both'), 3500);
          S.fx('subtitle', { text: H.text(G.story?.subtitles?.snd_dumbwaiter), ms: 3500 }, H.partnerRole(by));
          later(() => S.fx('hint', { text: H.text(G.story?.hints?.ch2_dumbwaiter_bottom) }, H.partnerRole(by)), 3600);
        } else S.fx('toast', { text: P('dumbwaiterEmpty', '') }, by);
        break;
      case 'dumbwaiter_bottom':
        if (it.fuse === 'dw') {
          S.setItem('fuse', by); sound('drawer_open', by);
          S.fx('toast', { text: H.text(G.story?.hints?.ch2_fuse) }, by);
        } else S.fx('toast', { text: P('dumbwaiterEmpty', '') }, by);
        break;
      case 'fuse_board':
        if (ch === 2 && it.fuse === by && !f.fuseIn) {
          S.setItem('fuse', null); S.setFlag('fuseIn'); sound('fuse_clunk', 'both');
          S.fx('toast', { text: P('fuseIn', '') }, by);
        } else if (!f.fuseIn) S.fx('toast', { text: H.text(G.story?.hints?.ch2_heir) }, by);
        break;
      case 'music_box':
        if (ch === 3) { S.setFlag('musicHeard'); sound('musicbox_wind', 'both'); later(() => S.fx('sound', { name: 'musicbox_tune', pos: arr(pos) }, 'both'), 900); }
        break;
      case 'floorboard':
        if (f.melody && !f.boardUp) { S.setFlag('boardUp'); sound('floorboard_pry', 'both'); }
        break;
      case 'rintu_box':
        if (f.boardUp && !f.hasKey) { S.setFlag('hasKey'); S.setItem('key', by); sound('key_pickup', by); }
        break;
      case 'clock':
        if (ch === 4) S.setFlag('clockSeen');
        if (ch === 4 && it.pendulum === by && !f.pendulumIn) {
          S.setItem('pendulum', null); S.setFlag('pendulumIn');
        }
        break;
      case 'pendulum':
        if (ch === 4 && !f.pendulum) {
          const lit = (G.state.get('crank.l') || 0) > 0.35 || G.solo;
          if (lit) { S.setItem('pendulum', by); S.setFlag('pendulum'); sound('splash', 'both'); S.fx('note', { id: 'pendulum' }, by); }
          else { S.fx('scare_hands', {}, by); }
        }
        break;
      case 'locked_room_door':
        if (ch === 5 && it.key === by && !f.lockedOpen) {
          S.setFlag('lockedOpen'); S.set('doors.locked_room_door', 'open'); sound('door_unlock', 'both');
        } else if (ch === 3 && f.hasKey) S.setFlag('triedDoor');
        break;
      case 'gramophone':
        sound('gramophone_needle', 'both');
        later(() => S.fx('sound', { name: 'gramophone_record', pos: arr(pos), dur: 22 }, 'both'), 700);
        break;
      case 'maa_box':
        if (by === 'heir') S.setFlag('boxRead');
        break;
      case 'place_card':
        if (by === 'spouse') S.setFlag('cardRead');
        break;
      case 'ring_heir': case 'ring_spouse':
        S.taken.rescue(id === 'ring_heir' ? 'heir' : 'spouse', by);
        break;
      case 'nursery_drawings': case 'drawing_melody':
        if (by === 'spouse') S.setFlag('melodyRead');
        break;
      case 'pocket_ch2_exit': case 'pocket_ch4_exit':
      case 'pocket_exit':
        S.taken.selfExit(by);
        break;
      default: break;
    }
    // doors make noise (the Mourner hears)
    if (G.world?.doors?.has?.(id) && pos) S.mourner.noise(pos, 13);
  }

  // intents (host)
  G.net?.onIntent?.('game.safe', (d, meta) => {
    const by = meta?.role || G.local.role;
    const pos = H.iaPos('study_safe');
    if (S.flag('safeOpen')) return;
    if (String(d?.code) === String(S.st('code'))) {
      S.setFlag('safeOpen'); S.setItem('fuse', by);
      S.fx('sound', { name: 'safe_open', pos: arr(pos) }, 'both');
      S.fx('toast', { text: P('safeOpen', '') }, by);
      later(() => S.fx('note', { id: 'safe_contents' }, by), 900);
      later(() => S.fx('hint', { text: H.text(G.story?.hints?.ch2_dumbwaiter_top) }, by), 4000);
    } else {
      S.fx('sound', { name: 'safe_spin', pos: arr(pos) }, by);
      S.fx('toast', { text: P('safeWrong', '') }, by);
    }
  });
  G.net?.onIntent?.('game.piano', (d, meta) => {
    const k = d?.key | 0; if (k < 1 || k > 8) return;
    const by = meta?.role || G.local.role;
    S.fx('sound', { name: 'piano_' + k, pos: arr(H.iaPos('piano')) }, H.partnerRole(by));
    if (S.chapter() !== 3 || S.flag('melody')) return;
    pianoBuf.push(k); const mel = S.melody();
    if (pianoBuf.length > mel.length) pianoBuf = pianoBuf.slice(-mel.length);
    if (pianoBuf.length === mel.length && pianoBuf.every((v, i) => v === mel[i])) {
      S.setFlag('melody'); pianoBuf = [];
    } else if (pianoBuf.length === mel.length && pianoBuf[0] === mel[0] && Math.random() < 0.3) {
      S.fx('toast', { text: P('pianoWrong', '') }, by);
    }
  });
  G.net?.onIntent?.('game.crank', (d, meta) => {
    S.set('crank.d', d?.down ? 1 : 0);
    S.set('crank.by', meta?.role || G.local.role);
  });

  return { rules, syncInteractables, localInteract, hostInteract, clientUpdate, showNote, hideCrank };
}
