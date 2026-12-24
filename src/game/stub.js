// GAMEPLAY stub (ENGINE-owned fallback): enough to exercise the engine — chapter cards, notes, interactions.
export default async function createGame(G) {
  const { bus } = G;
  const chapterCard = (n) => {
    const ch = G.story?.chapters?.find?.((c) => c.n === n) || { title: 'Chapter ' + n, time: '' };
    G.fx('card', { title: ch.title, sub: ch.time, ms: 3500 });
  };
  bus.on('game:start', ({ mode }) => {
    if (G.net.isHost()) {
      if (G.state.get('chapter') == null) G.state.set('chapter', 0);
      if (mode !== 'rejoin') chapterCard(G.state.get('chapter') || 0);
    }
    G.ui.setHint('Left thumb: walk. Right thumb: look around.', { ms: 8000 });
  });
  bus.on('interact', (e) => {
    if (!G.net.isHost()) return;            // host decides
    const notes = G.story?.notes || {};
    if (notes[e.id]) G.fx('note', { id: e.id }, { to: e.by });
    else if (e.id === 'piano') G.fx('piano', {}, { to: e.by });
    else G.fx('toast', { text: `${e.id}` }, { to: e.by });
    G.state.set('used.' + e.id, (G.state.get('used.' + e.id) || 0) + 1);
  });
  G.onFx('piano', () => G.ui.piano(true));
  return {
    stub: true,
    update() { },
    jumpToChapter(n) { G.state.set('chapter', n); G.bus.emit('game:checkpoint', { name: 'ch' + n }); chapterCard(n); },
  };
}
