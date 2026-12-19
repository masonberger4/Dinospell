// The attack choices page: a live arena that plays any of Bip's attacks, plus
// keep/change/drop for each, design questions, rules, notes and Save.
import { ATTACKS, type AttackId } from '../src/battle/attacks';

type Verdict = 'keep' | 'change' | 'drop';
interface State {
  moves: Record<string, Verdict>;
  change: Record<string, string>;
  picks: Record<string, string>;
  other: Record<string, string>;
  rules: Record<string, boolean>;
  notes: string;
}

const GROUPS: Record<string, string> = { laser: 'Lasers', bite: 'Bites and chomps', rocket: 'Rockets', body: 'Body moves', power: 'Power moves' };
const Q: { id: string; t: string; w: string; o: [string, string, string, number?][] }[] = [
  {
    id: 'pick',
    t: 'How does Bip choose an attack?',
    w: 'A right answer fires one attack. A battle has about 10 questions.',
    o: [
      ['random', 'Surprise, no repeats', 'A random attack each time; all 20 play before any comes back. This is built now.', 1],
      ['type', 'By question type', 'Sound hunt fires lasers, Blend it fires bites, magic e fires rockets and power moves.'],
      ['choose', 'Your kid picks', 'After a right answer, three big attack buttons appear and your kid taps one.'],
      ['unlock', 'Unlock as you win', 'Start with 5 attacks. Each battle won unlocks a new one, with a "New attack!" moment.'],
    ],
  },
  {
    id: 'finish',
    t: 'What is the last hit of a battle?',
    w: 'The final right answer beats the opponent.',
    o: [
      ['big', 'A big finisher', 'The last hit is always one of the biggest: Rocket Head, Mega Charge Beam or Star Storm.', 1],
      ['same', 'Same as the rest', 'The last hit is just the next attack in line.'],
    ],
  },
  {
    id: 'speed',
    t: 'How long should an attack take?',
    w: 'Your kid waits for the attack before the next question.',
    o: [
      ['now', 'As they are', 'About 1 to 2.5 seconds; the rocket and star moves are the longest.', 1],
      ['quick', 'Quicker', 'Speed every attack up so none is over 1.5 seconds.'],
      ['big', 'Bigger and slower', 'Longer, showier versions with a slow-motion moment on the hit.'],
    ],
  },
];
const R: [string, string, string][] = [
  ['gentle', 'Gentle hits', 'Opponents only flash, wobble and sparkle. Nothing breaks, no scary faces.'],
  ['back', "Bip's parts always come back", 'The rocket head, spring jaw and rocket fist fly home and click back on.'],
  ['land', 'Every attack lands', 'No misses on a right answer.'],
  ['team', 'Team attack stays small', 'After Bip shows the answer, the small yellow team beam plays, not one of the 20.'],
  ['sound', 'A sound for every attack', 'Short, friendly beeps and booms made in the browser, never loud or scary.'],
];

const st: State = { moves: {}, change: {}, picks: {}, other: {}, rules: Object.fromEntries(R.map((r) => [r[0], true])), notes: '' };
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const $ = (id: string) => document.getElementById(id)!;
const verdict = (id: string): Verdict => st.moves[id] ?? 'keep';

// ---------------------------------------------------------------- the cards
const groups = [...new Set(ATTACKS.map((a) => a.group))];
$('moves').innerHTML = groups
  .map(
    (g) =>
      `<h3 class="grp">${GROUPS[g]}</h3><div class="moves">${ATTACKS.filter((a) => a.group === g)
        .map(
          (a) => `<div class="mv" id="m-${a.id}"><h3>${esc(a.name)}</h3><p>${esc(a.blurb)}</p>
<button class="watch" type="button" data-play="${a.id}">▶ Watch</button>
<div class="seg" role="group" aria-label="${esc(a.name)}">${(['keep', 'change', 'drop'] as Verdict[])
            .map((v) => `<button type="button" data-m="${a.id}" data-v="${v}" aria-pressed="false">${v[0].toUpperCase() + v.slice(1)}</button>`)
            .join('')}</div>
<textarea data-c="${a.id}" aria-label="What to change in ${esc(a.name)}" placeholder="What should change?"></textarea></div>`,
        )
        .join('')}</div>`,
  )
  .join('');
$('qs').innerHTML = Q.map(
  (q, i) =>
    `<section class="q"><h2>${i + 1}. ${esc(q.t)}</h2><p class="why">${esc(q.w)}</p><div class="opts">${q.o
      .map(
        (o) =>
          `<button class="opt" type="button" data-q="${q.id}" data-v="${o[0]}" aria-pressed="false"><h3>${esc(o[1])}${o[3] ? '<span class="tag">Claude\'s pick</span>' : ''}</h3><p>${esc(o[2])}</p></button>`,
      )
      .join('')}</div><label class="other" id="ol-${q.id}">Something else? Type your own idea<textarea data-o="${q.id}" id="o-${q.id}" placeholder="Leave empty to use the option you picked above"></textarea></label></section>`,
).join('');
$('rules').innerHTML = R.map((r) => `<label><input type="checkbox" id="r-${r[0]}" checked><div><b>${esc(r[1])}</b><span>${esc(r[2])}</span></div></label>`).join('');
const notes = $('notes') as HTMLTextAreaElement;

function paint() {
  for (const a of ATTACKS) {
    const card = $('m-' + a.id);
    const v = verdict(a.id);
    card.classList.toggle('change', v === 'change');
    card.classList.toggle('drop', v === 'drop');
    card.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    const t = card.querySelector('textarea')!;
    if (document.activeElement !== t) t.value = st.change[a.id] ?? '';
  }
  document.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => b.setAttribute('aria-pressed', String(st.picks[b.dataset.q!] === b.dataset.v)));
  for (const q of Q) {
    const t = $('o-' + q.id) as HTMLTextAreaElement;
    const v = st.other[q.id] ?? '';
    if (document.activeElement !== t) t.value = v;
    $('ol-' + q.id).classList.toggle('on', !!v.trim());
  }
  for (const r of R) ($('r-' + r[0]) as HTMLInputElement).checked = st.rules[r[0]] !== false;
  if (document.activeElement !== notes) notes.value = st.notes;
  const n = { keep: 0, change: 0, drop: 0 };
  for (const a of ATTACKS) n[verdict(a.id)]++;
  $('count').textContent = `${n.keep} kept · ${n.change} to change · ${n.drop} dropped`;
}
function say(t: string) {
  $('status').textContent = t;
  $('status2').textContent = t;
}
function local() {
  try {
    localStorage.setItem('ds-attack-choices', JSON.stringify(st));
  } catch {
    /* private mode */
  }
  say('Not saved yet');
}

document.addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  const m = el.closest<HTMLButtonElement>('.seg button');
  if (m) {
    st.moves[m.dataset.m!] = m.dataset.v as Verdict;
    paint();
    local();
    if (m.dataset.v === 'change') ($('m-' + m.dataset.m).querySelector('textarea') as HTMLTextAreaElement).focus();
    return;
  }
  const o = el.closest<HTMLButtonElement>('.opt');
  if (o) {
    const q = o.dataset.q!;
    if (st.picks[q] === o.dataset.v) delete st.picks[q];
    else st.picks[q] = o.dataset.v!;
    paint();
    local();
    return;
  }
  const w = el.closest<HTMLButtonElement>('[data-play]');
  if (w) void play([w.dataset.play as AttackId]);
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLTextAreaElement;
  if (t.dataset.c) st.change[t.dataset.c] = t.value;
  else if (t.dataset.o) st.other[t.dataset.o] = t.value;
  else if (t === notes) st.notes = t.value;
  else return;
  paint();
  local();
});
$('rules').addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  st.rules[t.id.slice(2)] = t.checked;
  local();
});

function text(): string {
  const mv = ATTACKS.map((a) => {
    const v = verdict(a.id);
    const c = (st.change[a.id] ?? '').trim();
    return `- ${a.name}: ${v}${v === 'change' && c ? ` (${c})` : ''}`;
  });
  const qs = Q.map((q, i) => {
    const o = q.o.find((o) => o[0] === st.picks[q.id]);
    const x = (st.other[q.id] ?? '').trim();
    return `${i + 1}. ${q.t} ${o ? o[1] : x ? '' : '(not picked)'}${x ? (o ? ' | Also typed: ' : 'Typed: ') + x : ''}`;
  });
  const off = R.filter((r) => st.rules[r[0]] === false).map((r) => r[1]);
  return `Attack choices\n${mv.join('\n')}\n${qs.join('\n')}\nRules not approved: ${off.length ? off.join('; ') : 'none'}${st.notes ? `\nNotes: ${st.notes}` : ''}`;
}

try {
  const s = JSON.parse(localStorage.getItem('ds-attack-choices') ?? 'null');
  if (s) Object.assign(st, s);
} catch {
  /* nothing saved */
}
paint();

// ------------------------------------------------------------------- saving
interface DocRef {
  get(): Promise<{ exists: boolean; data(): Partial<State> }>;
  set(v: unknown): Promise<void>;
}
interface Db {
  doc(path: string): DocRef;
}
let db: Db | null = null;
let warned = false;
async function save() {
  if (Q.some((q) => !st.picks[q.id] && !(st.other[q.id] ?? '').trim()) && !warned) {
    warned = true;
    say('Some questions are still unpicked. Press Save again to save anyway.');
    return;
  }
  if (!db) {
    say("Saving isn't available here. Use Copy as text and paste it to Claude.");
    return;
  }
  say('Saving…');
  try {
    await db.doc('choices/attacks').set({ ...st, summary: text(), savedAt: new Date().toString() });
    say('Saved! Tell Claude "saved" in the thread.');
  } catch {
    say("Couldn't save. Use Copy as text and paste it to Claude.");
  }
}
$('save').addEventListener('click', save);
$('save2').addEventListener('click', save);
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(text());
    say('Copied. Paste it to Claude in the thread.');
  } catch {
    say('Copy was blocked by the browser.');
  }
});
void (async () => {
  try {
    const c = (window as unknown as { claude?: { use(n: string): Promise<Db | null> } }).claude;
    if (!c) return;
    db = await c.use('db');
    if (!db) return;
    const s = await db.doc('choices/attacks').get();
    if (s.exists) {
      const d = s.data();
      Object.assign(st, {
        moves: { ...d.moves },
        change: { ...d.change },
        picks: { ...d.picks },
        other: { ...d.other },
        rules: { ...st.rules, ...d.rules },
        notes: d.notes ?? '',
      });
      paint();
      say('Loaded your saved choices');
    }
  } catch {
    /* no saving here */
  }
})();

// ---------------------------------------------------------------- the arena
type Views = typeof import('../src/three/views');
type Kind = import('../src/three/views').Kind;
const OPPS: [Kind, string][] = [
  ['rex', 'Rusty'],
  ['triceratops', 'Clank'],
  ['raptor', 'Zippy'],
];
let views: Views | null = null;
let arena: ReturnType<Views['showArena']> | null = null;
let kind: Kind = 'rex';
let busy = false;
const now = $('now');

$('opps').innerHTML = OPPS.map(([k, n]) => `<button class="pill" type="button" data-opp="${k}" aria-pressed="${k === kind}">${n}</button>`).join('');
$('opps').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-opp]');
  if (!b || busy || !views) return;
  kind = b.dataset.opp as Kind;
  document.querySelectorAll('[data-opp]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.opp === kind)));
  arena?.unmount();
  arena = views.showArena($('stage'), kind, true);
  now.textContent = `Bip vs ${b.textContent}`;
});
$('all').addEventListener('click', () => void play(ATTACKS.map((a) => a.id)));

function lock(on: boolean) {
  busy = on;
  document.querySelectorAll<HTMLButtonElement>('.watch, #all').forEach((b) => (b.disabled = on));
}

async function play(ids: AttackId[]) {
  if (!arena || busy) return;
  lock(true);
  $('stage').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  for (const id of ids) {
    const a = ATTACKS.find((x) => x.id === id)!;
    now.textContent = a.name;
    const card = $('m-' + id);
    card.classList.add('playing');
    await arena.attack(id);
    card.classList.remove('playing');
    await new Promise((r) => setTimeout(r, 250));
  }
  lock(false);
}

import('../src/three/views')
  .then((v) => {
    if (!v.webglOk()) throw new Error('no webgl');
    views = v;
    arena = v.showArena($('stage'), kind, true);
    now.textContent = 'Bip vs Rusty: tap Watch';
  })
  .catch(() => {
    now.style.display = 'none';
    $('nogl').style.display = 'grid';
  });
