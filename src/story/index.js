// What The House Keeps — every player-facing word.
// Owned by STORY. Data only (plus a small text-fill helper). See docs/STORY.md.
//
// Placeholders (filled by fill() below, or ENGINE's helper which may call it):
//   {heir} {spouse}           the players' typed names (the house itself only ever says "Moyna")
//   {sibling}                 what Rintu calls Moyna: "Dada" (heir male) / "Baideu" (heir female)
//   {heir_subj} {heir_obj} {heir_pos}        he/him/his or she/her/her  (same for {spouse_*})
//   {HEIR_OBJ} ... {SPOUSE}   ALL-CAPS versions (for scratched words)
//   {safe_code}               the study safe code, patched in at runtime by GAMEPLAY
// Notes: {title, body, bodyHeir?, bodySpouse?, style}. If bodyHeir/bodySpouse exist they win for that role.
// style: 'handwriting' | 'typed' | 'scrawl' | 'child'  (+ optional kind:'photo'|'object'|'place' — a hint
// for the note viewer; safe to ignore). bodyAlt (optional) = what the same paper says on its back.

const notes = {
  // ───────────────────────────── Chapter 1 ─────────────────────────────
  maa_letter: {
    title: 'A letter, in the desk',
    style: 'handwriting',
    lang: { heir: 'en', spouse: 'as' },
    bodyHeir:
`Moyna,

If you are reading this, they have let you into the house, and I am sorry it is so wet. The roof over the study has been crying since Bohag.

Everything here is sold except what I left you. It is in the Locked Room. You know the one.

You will say you don't. You were always saying you didn't know things. That is all right. The house remembers for both of us.

The key is where Rintu hid things. He never could keep a secret from you.

I never blamed you. I want you to read that twice.

Don't mind the one in your father's coat. On rainy nights it stands at the gate as if it is waiting for somebody to leave. I never did.

Come by yourself if you can. The house is shy of new people.

Your bhat is on the table. It always is.

Maa`,
    // Real Assamese — the same letter. The Spouse cannot read it; the Heir must read it aloud.
    bodySpouse:
`মইনা,

এই চিঠিখন যদি তই পঢ়ি আছ, তেন্তে তোক ঘৰত সোমাবলৈ দিলে। সকলো তিতা হৈ আছে, মোক ক্ষমা কৰিবি। বহাগৰ পৰা পঢ়া-কোঠাৰ চালখনে কান্দি আছে।

তোৰ বাবে যি থৈ গৈছোঁ, তাৰ বাহিৰে ইয়াৰ সকলো বিক্ৰী হৈ গ'ল। সেইটো বন্ধ কোঠাটোত আছে। তই জান, কোনটো।

তই ক'বি তই নাজান। তই সদায় কৈছিলি, তই একো নাজান। হ'ব দে। আমাৰ দুয়োৰে হৈ ঘৰটোৱে মনত ৰাখিছে।

চাবিটো ৰিণ্টুৱে বস্তু লুকুৱাই থোৱা ঠাইত আছে। তোৰ পৰা সি কেতিয়াও একো লুকুৱাব নোৱাৰিছিল।

মই তোক কেতিয়াও দোষ দিয়া নাছিলোঁ। এই কথাষাৰ দুবাৰ পঢ়িবি।

দেউতাৰ কোটটো পিন্ধা জনক ভয় নকৰিবি। বৰষুণৰ ৰাতি সি গেটত থিয় হৈ থাকে, যেন কোনোবা ওলাই যোৱালৈ বাট চাই আছে। মই কেতিয়াও নগ'লোঁ।

পাৰিলে অকলে আহিবি। নতুন মানুহক ঘৰটোৱে লাজ কৰে।

তোৰ ভাত মেজত বাঢ়ি থোৱা আছে। সদায় থাকে।

মা`,
    spouseCaption: 'Assamese. Her handwriting slopes like rain. You can\'t read a word of it — but {heir} can.',
  },

  photo_family: {
    title: 'Photograph, hall table',
    style: 'typed', kind: 'photo',
    bodyHeir:
`The verandah steps, 1994. Deuta squinting into the sun with his sleeves rolled. Maa in her good mekhela chador, one hand on each of her children.

You, seven, scowling because you were made to stand still.

Rintu, five, mid-laugh, a gap where a tooth had just come out. He is holding up something too small to make out. A frog, probably. It was always a frog.`,
    bodySpouse:
`The verandah steps, 1994. A man squinting into the sun. A woman in a mekhela chador, a hand on each child.

The older child is unmistakably {heir}: the same frown, thirty years early.

The smaller child's face has been scratched out. Not torn — scratched, patiently, in small circles, until the paper went soft and grey. Something has done it to every photograph in this hall.`,
  },

  photo_wedding: {
    title: 'Photograph, on the mantel',
    style: 'typed', kind: 'photo',
    body:
`Maa and Deuta on their wedding day. Garlands to their knees. She is trying very hard not to laugh at something he has just said.

Across the bottom, in her hand: "He promised me a house with a hundred windows. He only counted the ones he liked."`,
    bodyAlt: `On the back: "Seventy-one windows. I counted. — M."`,
  },

  photo_funeral: {
    title: 'Photograph, dressing table',
    style: 'typed', kind: 'photo',
    body:
`Last spring. Maa's funeral, on the lawn below the verandah. Umbrellas. The priest. Neighbours you didn't recognise.

{heir} at the front, not looking at the camera.

{spouse} at the back, in the rain, a little apart from everyone.

None of you put this here. The frame is old. The glass is clean. It is the only clean thing in the room.`,
  },

  estate_ledger: {
    title: 'Chaiguri Tea Estate — Manager\'s Day Book',
    style: 'typed', kind: 'object',
    body:
`14 Jul 1952 — Rain 4 in. Chowkidar reports a tall person in a long coat at the gate three nights running. Not one of ours. Mali says it is "waiting for someone to come out". Told him not to be a fool.

2 Aug 1971 — Rain 6 in. New manager's wife (Mrs B.) asks that the well be covered. Approved.

23 Jun 1994 — Rain 7 in. Cover on the well found broken. Ordered new. Not delivered (roads).

14 Aug 1994 — No entry.

15 Aug 1994 — Search, all lines. Divers from Dibrugarh. Paid Rs 400. Paid the boatmen. Paid. Paid. Paid.

18 Aug 1994 — Chowkidar says it was the man in the long coat who carried the boy up out of the water. Nobody else saw. Dismissed him for drink. — B.

3 Mar 1995 — Leaving. Memsahib and Moyna to stay until the school term ends. Memsahib will not say when that is.

(in Maa's hand, decades later, the last page)
Bhat for three.
Bhat for three.
Bhat for three.
Bhat for four.`,
  },

  deuta_coat: {
    title: 'Deuta\'s coat',
    style: 'handwriting', kind: 'object',
    bodyHeir:
`The heavy oilskin estate coat, still damp at the hem after thirty years, which is not possible.

In the pocket, a slip of paper folded in four, his quick slanting hand:

"M — factory till eight. Keep the children off the well, the cover's broken. Tell Moyna I'll bring the jalebi if it stops raining. — D."

It never stopped raining.`,
    bodySpouse:
`A long, heavy oilskin coat on the hall stand. It smells of rain and wet earth, and very faintly of a soap you use.

In the outer pocket: a folded note, in a language you can't read.

In the inner pocket, something small and hard. Your fingers know the shape before you do. A ring.

You check your own hand. Yours is still there.`,
  },

  // ───────────────────────────── Chapter 2 ─────────────────────────────
  photo_code: {
    title: 'Photograph, lower hall',
    style: 'typed', kind: 'photo',
    bodyHeir:
`A birthday on the verandah. A cake shaped badly like a frog. Rintu in a paper crown, five candles, cheeks full of air.

Behind him, a slice of you, seven, reaching for the icing.

On the back, Deuta's pencil:

"Rintu — five today!
Study safe: {safe_code}
(For M. She keeps forgetting. Don't tell the children.)"`,
    bodySpouse:
`A child's birthday, badly lit. The face of the child with the cake has been scratched away. There is writing on the back, but the pencil has been rubbed to a grey smear. Whatever it said, it was not meant for you.`,
  },

  safe_contents: {
    title: 'Inside the safe',
    style: 'typed', kind: 'object',
    body:
`A ceramic fuse the size of a fist, wrapped in a handkerchief.

Under it, an envelope in Maa's hand: "For the one Moyna marries."

It has been opened, long ago, and taped shut again. It is empty.`,
  },

  scratch_go: {
    title: 'Scratched into the lime',
    style: 'scrawl', kind: 'place',
    body: `GO`,
    caption: 'Gouged through the whitewash to the brick, by something with long nails and a great deal of patience.',
  },

  scratch_take: {
    title: 'Scratched into the wall',
    style: 'scrawl', kind: 'place',
    bodyHeir: `TAKE {SPOUSE_OBJ} AND GO`,
    bodySpouse: `TAKE {HEIR_OBJ} AND GO`,
    caption: 'The letters lean, as if whoever wrote them was very tired, or very old.',
  },

  budhni_card: {
    title: 'A prayer card, tucked behind the shelf',
    style: 'handwriting', kind: 'object',
    body:
`A small printed goddess, the colours gone soft with kitchen smoke. A marigold pressed flat behind it, brown as tea.

On the back, in pencil, in Hindi:

बच्चों को पानी से बचाना।

(Keep the children from the water.)

Under it, in a child's careful capitals: BUDHNI. Then a heart. Then, in different pencil, smaller: SORRY.`,
  },

  pocket_hint_ch2: {
    title: 'Chalk on the floor',
    style: 'child', kind: 'place',
    body:
`An arrow in pink chalk, pointing at the door behind you.

Under it, in a child's letters: OUT ➜

And smaller, in an old person's shaking hand, over and over around the arrow, as if the hand could not stop:

go go go go go go go go go`,
  },

  // ───────────────────────────── Chapter 3 ─────────────────────────────
  rintu_drawings: {
    title: 'Rintu\'s drawings',
    style: 'child',
    body:
`A FROG. (BIG.) (MINE.)

MY HOUS. Seventy windows, one of them black all over.

{SIBLING} HIDS THE BEST. — a stick child, grinning, behind a tree that is bigger than the house.

DEUTA'S COT — a long black shape with no face, standing in the garden. Next to it, a tiny figure. The long shape is holding the tiny figure's hand.

ME. COWNTING. ১ ২ ৩ ৪ ৫ ৬ ৭ ৮ ৯ ১০`,
  },

  drawing_melody: {
    title: 'A drawing on the wall',
    style: 'child',
    body:
`A row of crayon dots, pressed so hard the wax has flaked, marching along the skirting board like footprints.

Under them, a stick-figure child at a piano, and the words: MY SONG. PLAY IT FOR ME.`,
    // GAMEPLAY renders the dots from its melody (see game/puzzles.js); colour names come from ui.pianoColors.
    showMelody: true,
  },

  drawing_well: {
    title: 'Another drawing, low on the wall',
    style: 'child',
    body:
`A round grey thing with a black middle. The well.

Inside the black, a small face, looking up, smiling.

At the top, a bigger child leaning over the edge. Written across the bigger child, in a different, older hand, scored so deep it went through the paper:

NOT YOUR FAULT. GO.`,
  },

  music_box: {
    title: 'The music box',
    style: 'typed', kind: 'object',
    body:
`Painted tin, a dancing peacock on the lid with half its feathers worn off by small thumbs.

You know this tune. You know it the way you know your own teeth. You haven't heard it in thirty years.

Under the lid, scratched with a pin: R.`,
  },

  rintu_box: {
    title: 'Rintu\'s tin',
    style: 'typed', kind: 'object',
    body:
`An old Assam biscuit tin, the picture on its lid rusted to a ghost.

Inside, where a five-year-old kept everything that mattered:

a glass marble with a blue twist in it;
a drawing of a frog, folded very small;
and an iron key as long as your hand, wrapped round and round in one of Maa's hair ribbons, tied in the knot she taught you both.

Under everything, in pencil on the tin's floor: {SIBLING} DON'T LOOK.`,
  },

  // ───────────────────────────── Chapter 4 ─────────────────────────────
  scratch_keep: {
    title: 'Above the waterline',
    style: 'scrawl', kind: 'place',
    body: `DON'T LET THEM KEEP YOU`,
    caption: 'Scored into the plaster just above the water. Below it, more words go down into the dark, where you can\'t read them.',
  },

  scratch_wait: {
    title: 'Low on the hall wall, behind the coats',
    style: 'scrawl', kind: 'place',
    body: `DON'T WAIT FOR {HEIR_OBJ}. I WAITED.`,
    caption: 'Hidden where only someone standing at the coat stand would see it. Someone tall.',
  },

  pocket_hint_ch4: {
    title: 'The kitchen calendar, August 1994',
    style: 'handwriting', kind: 'object',
    body:
`Maa's kitchen calendar. A goddess on a lotus above the month.

Every day after the fourteenth has been crossed out, very neatly, one line each, for a long time — the ink changes colour, again and again, over what must be years.

Across the whole month, in big shaking capitals that are not Maa's:

THE DOOR IS BEHIND YOU. THEY CAN STILL LEAVE.`,
  },

  pendulum: {
    title: 'The pendulum',
    style: 'typed', kind: 'object',
    body:
`Brass, heavy, green with the water. Someone has scratched tally marks into the back of the bob, hundreds of them, in groups of five.

Like a person counting nights.`,
  },

  // ───────────────────────────── Chapter 5 ─────────────────────────────
  maa_box: {
    title: 'The box on the bed',
    style: 'handwriting', kind: 'object',
    body:
`Sandalwood. Your name on the lid in Maa's hand: MOYNA.

Inside, only one thing. A drawing, crayon on ruled school paper: the courtyard, the well, a small stick boy crouched beside it. Over his head, in the round, furious letters of a seven-year-old:

RINTU HIDE HERE. THEY WILL NEVER FIND YOU.

You know the handwriting. You learned it before any other.

Under the drawing, a slip in Maa's hand:

"I found this the morning after. I kept it so you wouldn't have to. I am giving it back now because I am tired, and because he is still waiting to be found, and I think it has to be you."`,
  },

  place_card: {
    title: 'A place card on the nearest chair',
    style: 'handwriting', kind: 'object',
    body:
`Cream card, a gold edge gone brown. Every chair in the room has one. Every one says the same name.

{spouse}

On the back, in a hand like yours but very old:

"Thank you for coming back. You always do."`,
  },

  // ─────────────────────── Optional / ambient readables ───────────────────────
  gramophone: {
    title: 'The gramophone',
    style: 'typed', kind: 'object',
    body:
`A 78 still on the platter. The label is in Assamese. Someone has scratched the record's grooves, carefully, around and around, in the same small circles as the photographs.`,
  },

  dressing_mirror: {
    title: 'The dressing mirror',
    style: 'typed', kind: 'object',
    bodyHeir:
`Maa's mirror. Her sindoor box still on the ledge, lid open. The glass has gone silver-grey at the edges, like a pond freezing from the outside in.

For a moment your reflection is seven years old. Then it isn't.`,
    bodySpouse:
`Old glass, spotted black at the edges. Your own face, tired.

Behind your reflection, the room is a little different from the room behind you. The bed has been slept in.`,
  },

  well: {
    title: 'The well',
    style: 'typed', kind: 'place',
    body:
`Laterite stones, furred green. A broken iron cover, rusted open. Rain falls into the dark and you never hear it land.

Someone has left a single marigold on the lip. It is fresh.`,
  },

  telephone: {
    title: 'The telephone',
    style: 'typed', kind: 'object',
    body: `Black Bakelite, the dial worn pale under the 0. The line was cut when the estate was sold.

The receiver is warm, as if somebody has only just put it down.`,
  },
  radio: {
    title: 'The radio',
    style: 'typed', kind: 'object',
    body: `A valve radio on the cookhouse shelf, still tuned to All India Radio, Dibrugarh. Someone has stuck a strip of paper over the dial, and on it, in Budhni's careful capitals: NEWS 8 O'CLOCK. RINTU LIKES THE SONGS.`,
  },
  car: {
    title: 'The car',
    style: 'typed', kind: 'object',
    body: `The engine ticks as it cools. Rain sheets down the windscreen. Your bags are still in the back.

It would be very easy to get in and drive away. That has always been true.`,
  },
  gate: {
    title: 'The gate',
    style: 'typed', kind: 'object',
    body: `Iron, painted green a long time ago. CHAIGURI T.E. — MANAGER'S BUNGALOW on an enamel plate, half the letters rusted through.

Someone has tied a strip of black cloth to the latch. It is wet, and it is new.`,
  },
  clock: {
    title: 'The grandfather clock',
    style: 'typed', kind: 'object',
    body:
`English, older than the house, its case dark as strong tea. Deuta wound it every Sunday. After he left, nobody did, and it kept going anyway.

On the dial, in tiny painted letters under the twelve: Tempus edax rerum.`,
  },
};

// ─── Subtitles for voiced lines (docs/voice_lines.json ids). who = display label ('' = unseen speaker). ───
const lines = {
  vo_mourner_moina_near: { who: '', text: 'Moyna.' },
  vo_mourner_moina_far:  { who: '', text: 'Moyna...' },
  vo_mourner_go:         { who: '', text: 'Go.' },
  vo_rintu_count:        { who: 'Rintu', text: 'Aek... dui... tini... sari... pas... soy... saat... aath... no... doh.' },
  vo_rintu_count_01:     { who: 'Rintu', text: 'Aek.' },
  vo_rintu_count_02:     { who: 'Rintu', text: 'Dui.' },
  vo_rintu_count_03:     { who: 'Rintu', text: 'Tini.' },
  vo_rintu_count_04:     { who: 'Rintu', text: 'Sari.' },
  vo_rintu_count_05:     { who: 'Rintu', text: 'Pas.' },
  vo_rintu_count_06:     { who: 'Rintu', text: 'Soy.' },
  vo_rintu_count_07:     { who: 'Rintu', text: 'Saat.' },
  vo_rintu_count_08:     { who: 'Rintu', text: 'Aath.' },
  vo_rintu_count_09:     { who: 'Rintu', text: 'No.' },
  vo_rintu_count_10:     { who: 'Rintu', text: 'Doh.' },
  vo_rintu_found_you:    { who: 'Rintu', text: 'Found you.' },
  vo_rintu_shh:          { who: 'Rintu', text: 'Shh.' },
  vo_rintu_took_long:    { who: 'Rintu', text: 'You took so long.' },
  vo_rintu_at_well:      { who: 'Rintu', text: 'You said come out. At the well.' },
  vo_rintu_morning:      { who: 'Rintu', text: 'Is it morning?' },
  vo_child_heir_come_out:{ who: 'Moyna, aged seven', text: 'Rintu! Come out, I give up!' },
  vo_well_sib_dada:      { who: 'Rintu', text: 'Dada!' },
  vo_well_sib_baideu:    { who: 'Rintu', text: 'Baideu!' },
  vo_well_moina:         { who: 'Maa', text: 'Moyna...' },
  vo_well_rintu:         { who: 'Maa', text: 'Rintu...' },
  vo_whisper_here:       { who: '', text: 'Here.' },
  vo_meta_shh:           { who: '', text: 'Shh.' },
  vo_maa_moina:          { who: 'Maa', text: 'Moyna.' },
  vo_maa_rintu_call:     { who: 'Maa', text: 'Rintu? Rintu, enough now.' },
  vo_maa_come_eat:       { who: 'Maa', text: 'Moyna, come and eat. It\'s getting cold.' },
  vo_maa_stay:           { who: 'Maa', text: 'Stay, Moyna.' },
  vo_maa_waiting:        { who: 'Maa', text: 'He\'s been waiting so long.' },
  vo_maa_go:             { who: 'Maa', text: 'Go on, Moyna.' },
  vo_deuta_coat:         { who: 'Deuta, far off', text: 'Who\'s that in my coat?' },
  vo_budhni_water:       { who: 'Budhni', text: 'Paani ke paas mat jao. (Don\'t go near the water.)' },
  vo_search_calls_a:     { who: 'Voices in the valley', text: 'Rintu! Rintu-o!' },
  vo_search_calls_b:     { who: 'Voices in the valley', text: 'Rintu! Rintu-o!' },
  vo_search_calls_c:     { who: 'Deuta, far off', text: 'Rintu! Rintu-o!' },
};

// ─── Non-voice captions (sound subtitles) and short in-world text GAMEPLAY shows via ui.subtitle ───
const subtitles = {
  snd_piano_note: '[a single piano note, in an empty room]',
  snd_clock_stop: '[the clock stops]',
  snd_clock_start: '[the clock begins to tick again]',
  snd_clock_chime: '[the clock in the hall strikes]',
  snd_door_slam: '[a door slams]',
  snd_power_out: '[every light in the house goes out]',
  snd_power_on: '[the generator coughs, then catches]',
  snd_dumbwaiter: '[ropes creak in the wall; something is coming down]',
  snd_dumbwaiter_up: '[ropes creak in the wall; something is going up]',
  snd_footsteps_above: '[slow footsteps, overhead]',
  snd_drip_steps: '[wet footsteps, somewhere close]',
  snd_music_box: '[a music box, a little out of tune]',
  snd_water_move: '[something moves in the water]',
  snd_breath_behind: '[someone breathing, just behind you]',
  snd_car_door: '[a car door shuts]',
  snd_gate: '[the gate swings on its hinge]',
  snd_floorboard: '[a floorboard lifts]',
  snd_crank_stop: '[the generator slows... and dies]',
  snd_ring: '[something small and metal, rolling on wood]',
  snd_knock: '[three knocks, from inside the wall]',
  partner_taken_heir: '[somewhere in the house, {heir} screams — and then doesn\'t]',
  partner_taken_spouse: '[somewhere in the house, {spouse} screams — and then doesn\'t]',
  // Memory sequence (ch4) narration between voiced lines
  memory_intro: '1994. Dusk. The rain has only just begun.',
  memory_whisper: '(whispering, to Rintu) Hide at the well. They\'ll never find you there.',
  memory_after: 'Then you went inside, and ate your dinner, and said nothing for three hours.',
  // Ch5
  heir_room_enter: 'Your old room. The same blue walls. The same crack in the ceiling shaped like a river.',
  spouse_room_enter: 'Rows of wedding chairs, gold sashes gone grey, every one of them turned to face you.',
  mourner_reveal: 'Under the wet cloth: a face you know from mirrors. Old. So old. Wearing your ring.',
  heir_reveal: 'You remember now. All of it. The well. What you said. How long you were quiet.',
  choice_wait: 'Waiting for the other choice…',
};

// ─── Chapter title cards ───
const chapters = [
  { n: 0, title: 'Arrival', time: '10:40 pm', sub: 'Chaiguri Tea Estate. The last night before Monday.' },
  { n: 1, title: 'The Hall', time: '11:00 pm', sub: 'Everything here is sold except what she left you.' },
  { n: 2, title: 'Split', time: '11:47 pm', sub: 'The clock has stopped.' },
  { n: 3, title: 'Rintu\'s Room', time: '12:30 am', sub: 'He never could keep a secret from you.' },
  { n: 4, title: 'The Well', time: '2:10 am', sub: 'Paani ke paas mat jao.' },
  { n: 5, title: 'The Locked Room', time: '3:33 am', sub: 'You know the one.' },
];

// ─── Hints (objectives & nudges, shown by ui.setHint / toast). Keep them short. ───
const hints = {
  // tutorial
  tut_look: 'Drag on the right side of the screen to look around.',
  tut_walk: 'Put your left thumb down and slide it to walk.',
  tut_use: 'When the USE button lights up, tap it.',
  tut_light: 'The round button is your torch.',
  tut_talk: 'You can\'t see each other\'s screens. Talk.',
  // ch0
  ch0_arrive: 'Walk up the drive to the house. The front door is on the verandah.',
  ch0_arrive_stuck: 'Slide your left thumb up to walk up the drive. The house is at the top, past the gate.',
  ch0_key: 'The door is locked. Maa always hid the key under something heavy.',
  ch0_door: 'The front door.',
  // ch1
  ch1_explore: 'Look around the house. Maa left a letter.',
  ch1_letter_spouse: 'The letter is in Assamese. Ask {heir} to read it to you.',
  ch1_letter_heir: '{spouse} can\'t read Maa\'s hand. Read it aloud.',
  ch1_after_letter: 'A locked room. A key where Rintu hid things.',
  // ch2
  ch2_heir: 'You\'re below the house. The power is out. The fuse board is missing its fuse.',
  ch2_spouse: 'You\'re cut off upstairs. Something below needs power.',
  ch2_photo: 'There\'s writing on the back of a photograph down here.',
  ch2_safe: 'The study safe has a four-digit code. {heir} may have found it.',
  ch2_dumbwaiter_top: 'The dumbwaiter in the dining room goes down to the storeroom.',
  ch2_dumbwaiter_bottom: 'Something came down the dumbwaiter.',
  ch2_fuse: 'Put the fuse in the fuse board.',
  ch2_reunite: 'The door at the top of the stairs has given. Find each other in the hall.',
  // hiding
  hide_now: 'Hide. Stand still. Light off.',
  hide_ok: 'Don\'t move.',
  hide_gone: 'It\'s gone. For now. Still and dark: it can\'t see you.',
  hide_first: 'Rintu is going to count to ten. Then something comes looking. Stand still with your light off, and it can\'t see you.',
  hide_wait: 'Don\'t move. Let it pass.',
  // ch3
  ch3_nursery: 'Rintu\'s room is upstairs. It is not the same room for both of you.',
  ch3_melody: 'One of you can see the tune. The other must play it on the piano downstairs.',
  ch3_piano: 'Eight keys. Play the tune from the drawing.',
  ch3_floorboard: 'Something in the nursery has come loose.',
  ch3_box: 'Rintu\'s hiding place.',
  ch3_key_door: 'The Locked Room door is in the hall. It has no keyhole.',
  // ch4
  ch4_clock: 'The clock has no pendulum. Until it runs, the door won\'t take a key.',
  ch4_flood: 'The pendulum is below, in the flooded room by the well.',
  ch4_crank: 'Someone has to keep the generator turning, or the lights go out.',
  ch4_crank_hold: 'Hold to crank. Don\'t stop.',
  ch4_wade: 'Find the pendulum under the water. Quickly.',
  ch4_return: 'Bring the pendulum back to the clock.',
  // ch5
  ch5_door: 'The door that isn\'t on any plan.',
  ch5_box: 'The box on the bed has your name on it.',
  ch5_close: 'It isn\'t moving. It is waiting for you to come closer.',
  ch5_card: 'Every chair has a card on it.',
  ch5_choose: 'Choose. Your partner won\'t see what you chose until you both have.',
  // taken / rescue
  taken_pocket: 'You are somewhere the house remembers. {partner} can bring you back.',
  rescue_find: 'Something glints where {partner} was taken. Find it.',
  rescue_ring: 'A wedding ring, on the floor.',
  // ch2, the door between you is shut: the partner can't reach the ring, so the pocket lets you back by itself
  taken_pocket_split: 'You are somewhere the house remembers. Wait. Or find the door.',
  rescue_split: 'Below you, {partner} has gone quiet. You can\'t get down there. Call to {partner}.',
  both_taken: 'The house lets you go. For now.',
  // stuck nudges
  stuck_generic: 'Ask your partner what they can see.',
  stuck_light: 'Some things only show at the edge of the light.',
  // objectives + stuck nudges (GAMEPLAY objectives.js: shown again, more plainly, when nothing has moved for a while)
  ch0_inside: 'Go in. Find each other in the hall.',
  ch0_key_stuck: 'Look under the big brass planter on the verandah, by the front door.',
  ch1_letter: "Maa's letter is on the desk in the study.",
  ch1_wait: 'Stay near the hall. Listen to the clock.',
  ch2_code_tell: 'Read the four numbers aloud to {spouse}. Then wait in the storeroom, where the dumbwaiter comes down.',
  ch2_photo_stuck: 'The photograph hangs on the wall of the lower hall, near the foot of the stairs. Tap it.',
  ch2_safe_wait: 'Ask {heir} what is written down there. The safe is in the study.',
  ch2_safe_stuck: 'The safe is in the study wall. Tap it and type the four numbers {heir} reads you.',
  ch2_sent: 'It has gone down. Tell {heir} to fetch it from the storeroom.',
  ch2_fuse_stuck: 'The fuse board is in the generator room, at the end of the lower hall.',
  ch3_melody_heir: 'Ask {spouse} what is drawn on the nursery wall. Then play it on the piano in the drawing room.',
  ch3_melody_spouse: 'The coloured dots on the nursery wall are a tune. Read the colours out to {heir}, slowly.',
  ch3_melody_stuck: 'Eight coloured keys on the piano. The drawing in the nursery shows which ones, left to right.',
  ch4_split: 'One of you turns the generator below. The other wades into the flooded room for the pendulum.',
  ch4_crank_stuck: 'The generator is in the generator room, down the stairs. Tap the crank, then hold the button.',
  ch4_wade_stuck: 'The pendulum is under the water in the flooded room, at the far end. Wait for the light.',
  ch4_follow: 'Go back up to the clock with {partner}.',
  ch5_door_key: 'You have the key. The door in the hall that is on no plan.',
  ch5_together: 'Go in together.',
};

// ─── Endings ─── cards shown in order: string | {text, ms?, voice?} (voice = line id to play with the card).
const endings = {
  go_go: {
    title: 'Morning',
    cards: [
      'The rain stops a little before five.',
      'Mist comes off the tea in long breaths. The road down the hill is wet, silver, and empty.',
      'Neither of you speaks until the gate.',
      'In the upstairs window: a woman in a pale mekhela chador, and a small boy up on his toes to see over the sill.',
      'This time, they wave.',
      { text: '“Is it morning?”', voice: 'vo_rintu_morning', ms: 3500 },
      { text: '“Go on, Moyna.”', voice: 'vo_maa_go', ms: 4000 },
      'On Monday the bungalow came down in an afternoon. The well they filled with river stones.',
      'Nobody on the crew would say why they all stopped work, at once, at a quarter to four — only that it had felt, for a moment, like being counted.',
    ],
    music: 'music_ending_morning',
  },
  stay_go: {
    title: 'The Long Coat',
    cards: [
      '{spouse} drove down the hill alone. The rain followed for a while, then let go.',
      'For a time they told people Moyna had stayed on to see to the house. Then they stopped telling people anything.',
      'The bungalow was never pulled down. The buyers lost interest. The tea grew wild and then grew trees.',
      'Every year, on the first night of the monsoon, a car stopped at the gate. Every year it stayed a little longer.',
      'The last time, {spouse} was very old.',
      'The coat was still on its hook in the hall. It fitted, now.',
      { text: '“Moyna...”', voice: 'vo_mourner_moina_far', ms: 4000 },
      'Far below, in a garden that no longer existed, a young couple were getting out of a car in the rain.',
      { text: 'Somewhere in the house, a child began to count.', voice: 'vo_rintu_count', ms: 9000 },
    ],
    music: 'music_ending_dark',
  },
  go_stay: {
    title: 'The Door',
    cards: [
      'The door would not stay shut by itself. So {spouse} held it.',
      'Moyna ran. Down the hall, past the clock, out into the rain, and did not look back until the car.',
      'Then did.',
      'The window over the verandah was lit. Two figures stood in it: a small boy, and someone holding his hand.',
      'Rintu was laughing. {spouse} was not looking at the boy at all.',
      'Every year after, Moyna came back and stood at the gate. The door never opened again.',
      'But on rainy nights, if you stood very still on the verandah, you could hear someone inside counting slowly to ten — and a voice that was not a child\'s saying, gently, “Found you.”',
    ],
    music: 'music_ending_dark',
  },
  stay_stay: {
    title: 'What the House Keeps',
    cards: [
      'Nobody came looking. The demolition was postponed, and then forgotten.',
      'Thirty years later, a young family bought the bungalow and painted it yellow.',
      'Their daughter turned six on the verandah, under paper lanterns. Somebody took a photograph.',
      'Behind the cake and the children, at the far end of the verandah, a couple stood very still.',
      'No one at the party could remember inviting them. Everyone agreed it was a lovely photograph.',
      'Inside, the clock struck — though no one had wound it in years.',
    ],
    music: 'music_ending_dark',
  },
};

// ─── The Watchers (hidden ghosts) — name + ledger description (written for hindsight). ───
// GAMEPLAY owns placement (variant, visibleTo, chapters) in src/game/data.js; room = intended room.
const ghosts = {
  ghost_01: { room: 'drive', name: 'The Woman in the Tea', desc: 'Waist-deep in the bushes west of the drive, seen only in the lightning. A plucker\'s basket on her back. She has been picking the same row since 1952.' },
  ghost_02: { room: 'drive', name: 'The Man by the Gate', desc: 'By the gate post, watching the car come in, the way the chowkidar used to. The chowkidar was dismissed in 1994 for saying what he saw.' },
  ghost_03: { room: 'verandah', name: 'The Child on the Roof', desc: 'Standing on the edge of the verandah roof as you came up the path. Small. Wet. Exactly the right height.' },
  ghost_04: { room: 'verandah', name: 'The Old Couple', desc: 'At the far end of the verandah, an old man and an old woman, very still, holding hands. You have seen them before. One day you will be in a photograph with them.' },
  ghost_05: { room: 'drive', name: 'The Long Coat Under the Tree', desc: 'Under the shade tree by the drive, a tall figure in a long coat, as if waiting for somebody to leave. Maa told you not to mind it. It was never once in your way.' },
  ghost_06: { room: 'hall', name: 'Moyna, Seven', desc: 'At the back door, a child of seven looking out at the courtyard, at the well, for hours. Only {spouse} could have seen it. Only {spouse} needed to.' },
  ghost_07: { room: 'drawing_room', name: 'Round the Door', desc: 'Half a face round the drawing-room door frame, at the height of a grown man kneeling. It watched you read. It wanted to know if you would remember.' },
  ghost_08: { room: 'drawing_room', name: 'The Bride', desc: 'Behind the curtain at the front window, a figure in wedding red and gold, looking out at the drive. Looking for a car. Your car.' },
  ghost_09: { room: 'drawing_room', name: 'The Listener', desc: 'In the corner beside the piano, a woman with her head tilted, waiting for the next note. She waited all night.' },
  ghost_10: { room: 'dining_room', name: 'The Last Guest', desc: 'Seated at the head of the long table, napkin folded, plate clean. Maa always laid one place too many.' },
  ghost_11: { room: 'pantry', name: 'Deuta, in the Pantry Door', desc: 'Sleeves rolled, a glass of tea going cold in his hand, amused at something only he could see. He saw the coat, too, in 1994. He thought it was a joke.' },
  ghost_12: { room: 'study', name: 'The Clerk', desc: 'In the study corner by the window, a man with an estate ledger held against his chest, adding something up. The total was always one short.' },
  ghost_13: { room: 'study', name: 'The Accountant', desc: 'Between the bookcases, an old woman in a shawl, a pencil behind her ear. Bhat for four. She looked up when you came in. Only you.' },
  ghost_14: { room: 'master_bedroom', name: 'The Second Sleeper', desc: 'Beside the bed, in the shadow of the mosquito net, someone lying very straight on Maa\'s side. The net moved when it breathed. It did not breathe often.' },
  ghost_15: { room: 'master_bedroom', name: 'In the Glass', desc: 'Behind you, at the dressing mirror: Maa, combing out her hair. She was never in the room. She was only ever in the glass.' },
  ghost_16: { room: 'bathroom', name: 'The Bather', desc: 'Behind the clawfoot tub, fully dressed, quite dry, facing the tap. Waiting for it to run.' },
  ghost_17: { room: 'nursery', name: 'The Wet Child', desc: 'In the corner of the water-stained room, face to the wall, dripping. It was not hiding. It was the one counting.' },
  ghost_18: { room: 'nursery', name: 'The Boy at the Window', desc: 'Rintu, at the nursery window, looking down at the well. He was looking at it the way you look at a good hiding place.' },
  ghost_19: { room: 'locked_room', name: 'The Keeper', desc: 'Inside the Locked Room, facing the door, someone who had stood there since 1994 so that it would never be empty when you came.' },
  ghost_20: { room: 'passage', name: 'The Sweeper', desc: 'At the far end of the covered passage, bent over a short broom, sweeping rainwater that would not stay swept.' },
  ghost_21: { room: 'kitchen', name: 'The Cook', desc: 'By the cold stove, stirring an empty pot. Bhat for three. Bhat for three. Bhat for four.' },
  ghost_22: { room: 'courtyard', name: 'Budhni at the Well', desc: 'Kneeling at the well with her arms over the opening, the way you shield a candle. She has been there since August 1994. She is still there.' },
  ghost_23: { room: 'courtyard', name: 'The Search Party', desc: 'In the far corner of the courtyard, by the wall, someone with a lantern who had been calling a name for thirty years and had lost his voice.' },
  ghost_24: { room: 'courtyard', name: 'Under the Swing Tree', desc: 'Under the tree where the swing used to hang, a small child in shorts and a vest, waiting for a push.' },
  ghost_25: { room: 'lower_hall', name: 'The One on the Stairs', desc: 'At the foot of the lower stair, a child sitting with its head on its knees. Counting, but never out loud.' },
  ghost_26: { room: 'godown', name: 'Among the Tea Chests', desc: 'Folded into the gap between the plywood chests, knees to chin, a man who should not have fit. His eyes were open.' },
  ghost_27: { room: 'servants_rooms', name: 'The Sleeping Ayah', desc: 'Sitting up on the charpoy in the servants\' room. She slept through the evening of 14 August 1994. She has not slept since.' },
  ghost_28: { room: 'generator_room', name: 'The Fitter', desc: 'Behind the generator, a man in a vest, oil to the elbows, staring at the crank as if it had only just stopped turning.' },
  ghost_29: { room: 'flood_room', name: 'Standing in the Water', desc: 'In the far corner of the flooded room, a woman holding her mekhela out of the water, looking down. Maa, the night she looked for hours.' },
  ghost_30: { room: 'flood_room', name: 'Under the Water', desc: 'In the breach where the well comes through: a small face just under the surface, looking up at the light. When the light went out, it came closer.' },
  ghost_31: { room: 'attic', name: 'Among the Dust Sheets', desc: 'In the attic, one of the sheeted shapes was not furniture. It was the only one that had turned to face the ladder.' },
  ghost_32: { room: 'attic', name: 'At the Attic Window', desc: 'At the attic window, looking down the drive at your car. The window you would look back at, in the morning — if there was a morning.' },
};

// ─── Ledger extras: shown after the ghosts. GAMEPLAY picks which to show from its counters. ───
const ledger = {
  title: 'The Ledger',
  sub: 'Everything that watched you tonight.',
  seenBy: 'seen by {name}',
  seenBoth: 'seen by both of you',
  seenNone: 'seen by no one',
  tally: '{n} of {total} noticed',
  afterword: [
    'Every time it took one of you, it left you closer to a door.',
    'It never once stood between you and the way out.',
    'It wore your ring.',
  ],
  takenCount: 'Times the house took {name}: {n}',
  takenNone: 'It never caught you. It never really tried.',
  replay: 'Play again with your roles swapped. The house will show you different things.',
};

// ─── UI strings ───
const ui = {
  // subtitle speaker labels (ENGINE: who id → name). '' = unseen speaker, show no label.
  speakers: { maa: 'Maa', rintu: 'Rintu', heir_child: 'Moyna, aged seven', deuta: 'Deuta', budhni: 'Budhni',
    mourner: '', whisper: '', man_a: 'Voices in the valley', man_b: 'Voices in the valley' },
  gameTitle: 'What The House Keeps',
  tagline: 'Two phones. One house. Talk to each other.',
  roleHeir: 'The Heir',
  roleHeirSub: 'You grew up here. The house calls you Moyna.',
  roleSpouse: 'The Spouse',
  roleSpouseSub: 'You have been here once. The house does not know you.',
  namePrompt: 'Your name',
  genderPrompt: 'The house should call you',
  genderM: 'he / him',
  genderF: 'she / her',
  ready: 'Ready',
  waiting: 'Waiting for the other phone…',
  newGame: 'New game',
  continueGame: 'Continue — Chapter {n}',
  tryAlone: 'Try alone',
  headphones: 'Headphones on. Lights off. Sit apart, but close enough to talk.',
  rotate: 'Turn your phone sideways.',
  loading: 'Opening the house…',
  tapToBegin: 'Tap to begin',
  // prompts (verbs on interactables)
  p_read: 'Read', p_look: 'Look', p_open: 'Open', p_take: 'Take', p_use: 'Use', p_send: 'Send it down',
  p_receive: 'Take it out', p_play: 'Play', p_crank: 'Crank', p_unlock: 'Unlock', p_lift: 'Lift',
  p_pick: 'Pick up', p_listen: 'Listen', p_place: 'Put it back', p_ring: 'Pick it up',
  // safe keypad
  safeTitle: 'The safe',
  safeSub: 'Four numbers.',
  safeWrong: 'The handle won\'t turn.',
  safeOpen: 'Something clicks deep in the door.',
  keypadCancel: 'Step away',
  keypadErase: 'Erase',
  safeHelp: 'Type the four numbers {heir} reads to you.',
  // piano
  pianoTitle: 'The piano',
  pianoSub: 'Play the tune from the drawing.',
  pianoWrong: 'Not quite. The house is listening.',
  pianoRight: 'Upstairs, a board lifts in the nursery floor.',
  pianoColors: ['red', 'orange', 'yellow', 'green', 'sky blue', 'dark blue', 'purple', 'white'],
  pianoColorHex: ['#c8322b', '#e07b28', '#e8c53a', '#4f9a3a', '#5fb6e0', '#2c4fa8', '#7a3fa0', '#eeeae0'],
  // dumbwaiter / items
  itemFuse: 'the fuse',
  itemKey: 'the iron key',
  itemPendulum: 'the pendulum',
  dumbwaiterSent: 'The ropes run. The box goes down into the dark.',
  dumbwaiterEmpty: 'The dumbwaiter is empty.',
  dumbwaiterArrived: 'Something has come down the dumbwaiter.',
  fuseIn: 'The fuse seats with a heavy click.',
  // crank
  crankLabel: 'HOLD',
  crankHint: 'Keep it turning.',
  crankLost: 'The lights in the flood room die.',
  // hiding / threat
  hideNow: 'Hide.',
  // the hiding cue during Rintu's count (big, centre screen)
  cueHead: 'Rintu is counting',
  cueBoth: 'Stand still. Light off.',
  cueLight: 'Light off.',
  cueStill: 'Stand still.',
  cueOk: 'Good. Don\'t move.',
  cueComing: 'It\'s coming. Don\'t move.',
  cueSeen: 'It has seen you. Stand still. Light off.',
  stillOk: 'Still.',
  // taken
  takenTitle: '',
  takenSub: 'Somewhere the house remembers.',
  pocketExit: 'The door',
  pocketExitPrompt: 'Go out',
  rescued: 'You are back. Your ring is on your finger. It is wet.',
  rescuer: 'You pick up the ring. When you look up, {partner} is beside you.',
  // choice
  choiceTitle: 'Stay, or go?',
  choiceSub: 'Only you will see this.',
  choiceStay: 'Stay',
  choiceGo: 'Go',
  choiceStayHeir: 'Stay with them. Be found.',
  choiceGoHeir: 'Let them go. Go.',
  choiceStaySpouse: 'Stay. Never be the one left behind.',
  choiceGoSpouse: 'Go. Take {heir_obj} with you.',
  choiceLocked: 'Locked in.',
  choiceWaiting: 'Waiting for {partner}…',
  // ledger / end
  theEnd: 'The End',
  playAgain: 'Play again',
  swapRoles: 'Swap roles',
  credits: 'Written and built for two people who watch too much horror.',
  // misc
  partnerLeft: '{partner}\'s phone has gone quiet.',
  partnerBack: '{partner} is back.',
  hostMoved: 'This phone is keeping the house now.',
  saved: 'The house remembers where you were.',
  chapterLabel: 'Chapter {n}',
  devSkip: 'Skip to chapter',
};

// ─── Text helper ───
const PRON = {
  m: { subj: 'he', obj: 'him', pos: 'his' },
  f: { subj: 'she', obj: 'her', pos: 'her' },
};

/**
 * fill(text, ctx) — replace placeholders. ctx: {heirName, spouseName, heirGender:'m'|'f', spouseGender,
 * partner?, name?, n?, total?, safe_code?, ...any extra key}. Unknown placeholders are left as-is.
 */
export function fill(text, ctx = {}) {
  if (text == null) return '';
  const hg = ctx.heirGender === 'm' ? 'm' : 'f';
  const sg = ctx.spouseGender === 'f' ? 'f' : (ctx.spouseGender === 'm' ? 'm' : (hg === 'm' ? 'f' : 'm'));
  const map = {
    heir: ctx.heirName || 'Moyna',
    spouse: ctx.spouseName || 'your partner',
    sibling: hg === 'm' ? 'Dada' : 'Baideu',
    heir_subj: PRON[hg].subj, heir_obj: PRON[hg].obj, heir_pos: PRON[hg].pos,
    spouse_subj: PRON[sg].subj, spouse_obj: PRON[sg].obj, spouse_pos: PRON[sg].pos,
  };
  for (const k of Object.keys(ctx)) if (map[k] === undefined && ctx[k] != null && typeof ctx[k] !== 'object') map[k] = String(ctx[k]);
  return String(text).replace(/\{([A-Za-z_]+)\}/g, (m, key) => {
    const lower = key.toLowerCase();
    const v = map[key] ?? map[lower];
    if (v === undefined) return m;
    if (key === key.toUpperCase() && key !== key.toLowerCase()) return v.toUpperCase();
    if (key[0] === key[0].toUpperCase() && key.slice(1) === key.slice(1).toLowerCase() && key[0] !== key[0].toLowerCase()) return v[0].toUpperCase() + v.slice(1);
    return v;
  });
}

/** noteText(id, role, ctx) → {title, body, caption, style, kind, alt} with the right body for the role, filled. */
export function noteText(id, role, ctx = {}) {
  const n = notes[id];
  if (!n) return null;
  const body = (role === 'heir' && n.bodyHeir) || (role === 'spouse' && n.bodySpouse) || n.body || n.bodyHeir || n.bodySpouse || '';
  const caption = role === 'spouse' && n.spouseCaption ? n.spouseCaption : n.caption;
  return {
    title: fill(n.title, ctx), body: fill(body, ctx), caption: caption ? fill(caption, ctx) : '',
    alt: n.bodyAlt ? fill(n.bodyAlt, ctx) : '', style: n.style, kind: n.kind || 'note',
  };
}

const story = { notes, lines, subtitles, chapters, hints, endings, ghosts, ledger, ui, fill, noteText };
export default story;
export { notes, lines, subtitles, chapters, hints, endings, ghosts, ledger, ui };
