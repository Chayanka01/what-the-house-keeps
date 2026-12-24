// Lobby (ENGINE): name, role cards (Heir / Spouse), gender, Continue / New game, Try alone.
import { esc } from '../core/util.js';

export function createLobby(G, ui) {
  const { el, tr } = ui;
  let d = null, refs = null, visible = false;

  function build() {
    d = el('div', 'layer lobby live');
    const wrap = el('div', 'wrap');
    const left = el('div', 'left');
    const top = el('div');
    top.appendChild(el('h1', null, tr('lobby.title', 'What the House Keeps')));
    top.appendChild(el('div', 'tag', tr('lobby.tagline', 'Chaiguri Bungalow, Assam. A monsoon night. Two phones, two people, one house.')));
    const nameBox = el('div');
    nameBox.appendChild(el('label', 'name', tr('lobby.nameLabel', 'Your name')));
    const input = document.createElement('input');
    input.maxLength = 20; input.autocomplete = 'off'; input.spellcheck = false;
    input.placeholder = tr('lobby.namePlaceholder', 'type your name');
    input.value = G.net?.lobby.view().me.name || '';
    input.addEventListener('change', () => G.net?.lobby.setName(input.value));
    input.addEventListener('blur', () => G.net?.lobby.setName(input.value));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); e.stopPropagation(); });
    nameBox.appendChild(input);
    const status = el('div', 'status');
    left.append(top, nameBox, status);

    const right = el('div', 'right');
    const roles = el('div', 'roles');
    const mkRole = (role) => {
      const c = el('button', 'role');
      c.appendChild(el('div', 'rn', tr(`lobby.${role}`, role === 'heir' ? 'The Heir' : 'The Spouse')));
      c.appendChild(el('div', 'rd', tr(`lobby.${role}Desc`, role === 'heir'
        ? 'You grew up in this house. The house calls you Moyna.'
        : 'You married into this family. You have been here once.')));
      const g = el('div', 'gender');
      g.appendChild(el('span', null, tr(`lobby.${role}GenderLabel`, role === 'heir' ? 'Rintu calls you' : 'You are')));
      const opts = role === 'heir'
        ? [['m', tr('lobby.dada', 'Dada')], ['f', tr('lobby.baideu', 'Baideu')]]
        : [['m', tr('lobby.he', 'he')], ['f', tr('lobby.she', 'she')]];
      const gb = {};
      for (const [v, label] of opts) {
        const b = el('button', null, label);
        b.addEventListener('click', (e) => { e.stopPropagation(); G.net?.lobby.setGender(v); });
        g.appendChild(b); gb[v] = b;
      }
      c.appendChild(g);
      const who = el('div', 'who');
      c.appendChild(who);
      c.addEventListener('click', () => {
        const v = G.net?.lobby.view();
        if (!v) return;
        if (input.value.trim() !== v.me.name) G.net.lobby.setName(input.value);
        G.net.lobby.setRole(v.me.role === role ? null : role);
        play();
      });
      return { c, who, g, gb };
    };
    const heir = mkRole('heir'), spouse = mkRole('spouse');
    roles.append(heir.c, spouse.c);
    const actions = el('div', 'actions');
    const cont = el('button', 'btn primary');
    const fresh = el('button', 'btn');
    fresh.textContent = tr('lobby.new', 'New game');
    const pick = (p) => {
      ui.fullscreen();
      ui.unlockAudio();
      if (input.value.trim() !== G.net?.lobby.view().me.name) G.net?.lobby.setName(input.value);
      const v = G.net?.lobby.view();
      if (!v?.me.role) { ui.toast(tr('lobby.pickRole', 'First choose who you are.')); return; }
      G.net.lobby.setReady(v.me.ready && v.me.pick === p ? null : p);
      play();
    };
    cont.addEventListener('click', () => pick('continue'));
    fresh.addEventListener('click', () => pick('new'));
    const join = el('button', 'btn primary hidden');
    join.addEventListener('click', () => {
      ui.fullscreen(); ui.unlockAudio();
      if (input.value.trim() !== G.net?.lobby.view().me.name) G.net?.lobby.setName(input.value);
      G.net?.lobby.joinRunning();
      play();
    });
    actions.append(join, cont, fresh);
    const small = el('div', 'small');
    const solo = el('button', 'btn ghost', tr('lobby.solo', 'Try alone'));
    solo.addEventListener('click', () => {
      ui.fullscreen(); ui.unlockAudio();
      if (input.value.trim()) G.net?.lobby.setName(input.value);
      const v = G.net?.lobby.view();
      const p = v?.me.pick === 'continue' || (v?.save?.exists && !v?.me.pick) ? 'continue' : 'new';
      G.net?.lobby.startSolo(v?.me.pick || (v?.save?.exists ? 'continue' : 'new') || p);
    });
    const gear = el('button', 'btn ghost', tr('lobby.settings', 'Settings'));
    gear.addEventListener('click', () => ui.settings());
    small.append(solo, gear);
    const count = el('div', 'countdown');
    right.append(roles, actions, small, count);
    wrap.append(left, right);
    d.appendChild(wrap);
    ui.root.appendChild(d);
    refs = { input, status, heir, spouse, cont, fresh, solo, count, join };
  }
  function play() { try { G.audio?.play?.('ui_tap', { private: true, volume: 0.5 }); } catch { } }

  function render(v) {
    if (!refs || !v) return;
    const { me, partner, save, roomState } = v;
    const others = v.peers || [];
    for (const role of ['heir', 'spouse']) {
      const r = refs[role];
      const mine = me.role === role;
      const theirs = !mine && others.find((p) => p.role === role && p.phase === 'lobby' && !p.solo);
      r.c.classList.toggle('mine', mine);
      r.c.classList.toggle('theirs', !!theirs);
      r.who.textContent = mine ? tr('lobby.you', 'You') + (me.ready ? ' · ' + tr('lobby.ready', 'ready') : '')
        : theirs ? (theirs.name || tr('lobby.someone', 'Someone')) + (theirs.ready ? ' · ' + tr('lobby.ready', 'ready') : '')
          : tr('lobby.open', 'Open');
      r.g.style.visibility = mine ? 'visible' : 'hidden';
      for (const [k, b] of Object.entries(r.gb)) b.classList.toggle('sel', me.gender === k);
    }
    // buttons
    const hasSave = save?.exists;
    refs.cont.classList.toggle('hidden', !hasSave);
    if (hasSave) {
      const ch = S().chapters?.find?.((c) => c.n === save.chapter);
      refs.cont.textContent = G.text(tr('lobby.continue', 'Continue · Chapter {n}').replace('{n}', save.chapter)) + (ch?.title ? ' — ' + G.text(ch.title) : '');
    }
    refs.cont.classList.toggle('primary', !me.ready || me.pick === 'continue');
    refs.fresh.classList.toggle('primary', !hasSave ? !me.ready || me.pick === 'new' : me.ready && me.pick === 'new');
    refs.cont.style.opacity = me.ready && me.pick !== 'continue' ? '.5' : '';
    refs.fresh.style.opacity = me.ready && me.pick !== 'new' ? '.5' : '';
    const run = !v.rejoining && v.running;
    refs.join.classList.toggle('hidden', !run);
    if (run) refs.join.textContent = G.text(tr('lobby.joinRunning', 'Go back in with {p}').replace('{p}', run.name || tr('lobby.someone', 'Someone')));
    // status
    const pn = partner?.name ? `<b>${esc(partner.name)}</b>` : esc(tr('lobby.someone', 'Someone'));
    const f = (key, fb) => esc(tr(key, fb)).replace('{p}', pn);
    let s;
    if (v.rejoining) s = f('lobby.rejoining', 'Finding your way back in…');
    else if (roomState === 'connecting') s = f('lobby.connecting', 'Listening for the other phone…');
    else if (roomState === 'none') s = f('lobby.noRoom', 'No connection to the other phone. You can still try alone.');
    else if (!partner) s = me.role ? f('lobby.waiting', 'Waiting for the other phone. Open this page there too, or tap Try alone.') : f('lobby.chooseRole', 'Choose who you are.');
    else if (!me.role) s = f('lobby.partnerHere', '{p} is here.') + ' ' + f('lobby.chooseRole', 'Choose who you are.');
    else if (!partner.role) s = f('lobby.partnerChoosing', '{p} is choosing…');
    else {
      // always say which button to tap (first-time players)
      const btnFor = (pick) => esc(pick === 'continue' && hasSave ? tr('lobby.continueShort', 'Continue') : tr('lobby.new', 'New game'));
      if (me.ready && !partner.ready) s = f('lobby.waitPartner', 'Waiting for {p}…') + ' ' + esc(tr('lobby.waitPartnerTap', 'They tap {btn} too.')).replace('{btn}', btnFor(me.pick));
      else if (!me.ready && partner.ready) s = f('lobby.partnerReady', '{p} is ready.') + ' ' + esc(tr('lobby.partnerReadyTap', 'Tap {btn}.')).replace('{btn}', btnFor(partner.pick));
      else if (me.ready && partner.ready) s = f('lobby.partnerHere', '{p} is here.');
      else s = f('lobby.partnerHere', '{p} is here.') + ' ' + esc(tr('lobby.bothTap', 'Both tap {btn} to begin.')).replace('{btn}', btnFor(hasSave ? 'continue' : 'new'));
    }
    refs.status.innerHTML = s;
    refs.count.textContent = v.countdown != null ? tr('lobby.starting', 'The house is waiting…') + ' ' + Math.ceil(v.countdown / 1000) : '';
    if (document.activeElement !== refs.input && !refs.input.value && me.name) refs.input.value = me.name;
  }
  const S = () => G.story || {};

  let rejoining = false;
  G.bus.on('lobby:update', (v) => { if (visible) render({ ...v, rejoining }); });
  G.bus.on('lobby:rejoining', () => { rejoining = true; lobby.refresh(); });
  G.bus.on('lobby:clash', ({ by }) => ui.toast(G.text(tr('lobby.taken', '{p} already chose that.').replace('{p}', by || tr('lobby.someone', 'Someone')))));
  G.bus.on('game:start', () => lobby.hide());
  let tick = null;

  const lobby = {
    show() {
      if (!d) build();
      visible = true;
      requestAnimationFrame(() => d.classList.add('show'));
      lobby.refresh();
      clearInterval(tick);
      tick = setInterval(() => lobby.refresh(), 250);
    },
    hide() {
      visible = false;
      clearInterval(tick);
      if (!d) return;
      d.classList.remove('show');
      d.style.pointerEvents = 'none';
      setTimeout(() => { d?.remove(); d = null; refs = null; }, 1300);
    },
    refresh() { if (visible && G.net) render({ ...G.net.lobby.view(), rejoining }); },
    get visible() { return visible; },
  };
  return lobby;
}
