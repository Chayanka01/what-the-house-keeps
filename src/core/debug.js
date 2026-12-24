// ?dev=1 debug panel (ENGINE): fps, draw calls, tris, net status, teleport, chapter jump, power/rain, bot.
export function createDebug(G) {
  const box = document.createElement('div');
  box.id = 'devpanel';
  box.style.cssText = 'position:fixed;right:6px;top:6px;z-index:100;font:11px/1.35 ui-monospace,Menlo,monospace;color:#cfe;background:rgba(0,0,0,.72);border:1px solid #345;padding:6px 8px;max-width:260px;max-height:92vh;overflow:auto;pointer-events:auto;border-radius:3px';
  const stats = document.createElement('div');
  const body = document.createElement('div');
  const head = document.createElement('div');
  head.textContent = '▾ dev';
  head.style.cssText = 'cursor:pointer;color:#8cf;margin-bottom:3px';
  box.append(head, stats, body);
  document.body.appendChild(box);
  let open = false;
  const setOpen = (b) => { open = b; body.style.display = stats.style.display = open ? '' : 'none'; };
  setOpen(false);
  head.onclick = () => setOpen(!open);
  ['pointerdown', 'pointermove', 'pointerup', 'keydown'].forEach((ev) => box.addEventListener(ev, (e) => e.stopPropagation()));

  const btn = (label, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'font:11px ui-monospace,monospace;margin:2px 2px 0 0;padding:2px 5px;background:#123;color:#cfe;border:1px solid #356;border-radius:2px;cursor:pointer';
    b.onclick = (e) => { e.stopPropagation(); try { fn(); } catch (err) { console.error(err); } };
    body.appendChild(b);
    return b;
  };
  const sel = (label, getOpts, fn) => {
    const s = document.createElement('select');
    s.style.cssText = 'font:11px ui-monospace,monospace;max-width:240px;background:#123;color:#cfe;border:1px solid #356;margin:2px 0';
    const fill = () => {
      s.innerHTML = '';
      const o0 = document.createElement('option'); o0.textContent = label; o0.value = ''; s.appendChild(o0);
      for (const v of getOpts()) { const o = document.createElement('option'); o.value = o.textContent = v; s.appendChild(o); }
    };
    s.onfocus = fill; s.onpointerdown = fill;
    s.onchange = () => { if (s.value) fn(s.value); s.value = ''; };
    fill();
    body.appendChild(s);
    body.appendChild(document.createElement('br'));
    return s;
  };
  const line = () => body.appendChild(document.createElement('br'));

  sel('teleport → room', () => [...(G.world?.rooms?.keys?.() || [])], (id) => {
    const r = G.world.rooms.get(id);
    const a = [...(G.world.anchors?.values?.() || [])].find((x) => x.room === id);
    if (a) G.player.teleport(a.id || [...G.world.anchors.entries()].find(([, v]) => v === a)[0]);
    else if (r?.bounds) { const c = r.bounds.getCenter(new G.THREE.Vector3()); G.player.teleport(c, { level: r.level }); }
  });
  sel('teleport → anchor', () => [...(G.world?.anchors?.keys?.() || [])].sort(), (id) => G.player.teleport(id));
  sel('chapter jump', () => ['0', '1', '2', '3', '4', '5'], (n) => {
    if (G.net?.isHost()) G.game?.jumpToChapter?.(+n);
    else G.net?.intent('dev.chapter', { n: +n });
  });
  btn('power', () => { const on = !(G.state.get('power') ?? true); G.state.set('power', on); G.fx('power', { on }); });
  btn('rain', () => { G._devRain = G._devRain === 0 ? 1 : 0; G.fx('rain', { v: G._devRain }); });
  btn('lightning', () => G.fx('lightning', { intensity: 1, near: true }));
  btn('torch', () => G.flashlight.toggle());
  line();
  btn('bot follow', () => { if (G.bot) G.bot.follow = !G.bot.follow; });
  btn('bot→me', () => G.bot?.teleport(G.local.pos.clone().add(new G.THREE.Vector3(1, 0, 0))));
  btn('run', () => { G.local.canRun = !G.local.canRun; G.local.wantRun = G.local.canRun; });
  btn('save', () => G.net?.save('dev'));
  btn('q', () => { const t = { low: 'med', med: 'high', high: 'low' }[G.quality.tier]; G.quality.setTier(t); });
  btn('state', () => console.log(JSON.stringify(G.state.all(), null, 1)));
  btn('noclip', () => { G._noclip = !G._noclip; });

  if (G.net) G.net.onIntent('dev.chapter', (d) => G.game?.jumpToChapter?.(d.n));

  let t = 0;
  const dbg = {
    toggle() { box.style.display = box.style.display === 'none' ? '' : 'none'; },
    update(dt) {
      t -= dt;
      if (t > 0) return;
      t = 0.5;
      const q = G.quality, n = G.net?.status || {}, L = G.local;
      stats.textContent =
        `${q.fps.toFixed(0)} fps ${q.frameMs.toFixed(1)}ms  ${q.tier} ×${q.scale.toFixed(2)}${G.composer.hdr ? '' : ' LDR'}\n` +
        `calls ${G.composer.sceneCalls}  tris ${(G.composer.sceneTris / 1000).toFixed(0)}k\n` +
        `${L.role || '-'} ${n.isHost ? 'HOST' : 'peer'} t${n.term} r${n.rev} ${n.room ? (n.connected ? 'online' : 'offline') : 'no-room'}${n.db ? ' db' : ''}${G.solo ? ' SOLO' : ''}\n` +
        `partner ${n.partner ? (G.remote?.name || '?') + ' @' + (G.remote?.room || '?') : '—'}\n` +
        `pos ${L.pos.x.toFixed(1)},${L.pos.y.toFixed(1)},${L.pos.z.toFixed(1)} ${L.level} ${L.room || '-'}\n` +
        `ch ${G.state?.get('chapter') ?? '-'} ${L.state}${L.inputLocked ? ' locked' : ''}${L.still ? ' still' : ''}\n` +
        Object.entries(G.modules || {}).map(([k, v]) => `${k}:${v === 'real' ? 'ok' : v.slice(5)}`).join(' ');
      stats.style.whiteSpace = 'pre';
      head.textContent = `${open ? '▾' : '▸'} dev ${q.fps.toFixed(0)}fps ${n.isHost ? 'H' : 'p'}${n.partner ? '+' : ''}`;
    },
  };
  return dbg;
}
