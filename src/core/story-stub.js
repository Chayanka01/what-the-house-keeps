// STORY fallback used only when src/story/index.js is missing (ENGINE). Real text lives in src/story.
export default {
  stub: true,
  notes: {
    maa_letter: {
      title: 'A letter, folded twice', style: 'handwriting',
      bodyHeir: 'Moyna,\n\nIf you are reading this then the house has let you in.\n\n— Maa',
      bodySpouse: 'মইনা,\n\nযদি তুমি এইখন পঢ়িছা...\n\n— মা',
    },
    photo_family: { title: 'A photograph', style: 'typed', body: 'Chaiguri Tea Estate, 1993.' },
  },
  lines: {},
  subtitles: {},
  chapters: [
    { n: 0, title: 'Arrival', time: '10:40 pm' }, { n: 1, title: 'The Hall', time: '11:00 pm' },
    { n: 2, title: 'Split', time: '11:47 pm' }, { n: 3, title: "Rintu's Room", time: '12:30 am' },
    { n: 4, title: 'The Well', time: '2:10 am' }, { n: 5, title: 'The Locked Room', time: '3:33 am' },
  ],
  hints: {},
  endings: { go_go: { title: 'Morning', cards: ['The rain has stopped.'] } },
  ghosts: {},
  ui: {},
};
