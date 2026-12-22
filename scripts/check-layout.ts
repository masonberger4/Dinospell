// Opens every game in a real browser at phone, tablet and laptop sizes and fails when
// anything needed to answer is off-screen, squashed, cut off or under something else.
//
//   npm run check:layout                       build, then check everything
//   npx tsx scripts/check-layout.ts --only egg,train --size 390x664 --shots /tmp/shots
//   npx tsx scripts/check-layout.ts --url http://localhost:5173/    a server already running
//   npx tsx scripts/check-layout.ts --cost --level 2    also print what each 3D picture costs to
//                                                       draw, here at the lowest quality step
//
// A game with `in3d` (Egg hatch, Letter train, Fossil dig, Ninja Bip) keeps its frame with or
// without 3D, so one entry is checked twice: in 3D, and as on a device without 3D, which gets the
// flat backup. In 3D the scene itself says what must be seen (`shown` in src/three/playHost.ts),
// and each answer letter's 3D body must stand on its button.
//
// `npm test` cannot do this: its test browser has no layout. This needs Chromium once:
//   npx playwright install chromium
//
// Each game is opened at each size from made-up saves: one whose round asks only sounds (the
// ones with the most letters, such as igh and a-e), one whose round asks only the longest
// words, and for the spelling games one whose words end in a letter team spelled as one piece
// (the ing of "sing"). Nothing here is anyone's real progress.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import { preview } from 'vite';
import { ALL_SOUNDS, ALL_WORDS, showLetter } from '../src/content';
import { emptyProgress, type Progress } from '../src/engine/session';
import type { Card, CardKind } from '../src/engine/scheduler';
import { wordCars } from '../src/train/train';

type Ask = 'sound' | 'word' | 'team';

/** A mark that shows progress: it must keep its shape. `ratio` is width / height. */
interface Mark {
  sel: string;
  min: number;
  ratio: [number, number];
  /** Not in every question. */
  optional?: boolean;
}

interface Game {
  /** The label of its button on the home screen. */
  play: string;
  /** A spelling game: it builds words a letter at a time, so a letter team is one wide piece. */
  spells?: boolean;
  /** The rounds to open, when they are not the usual ones. */
  asks?: Ask[];
  /** Open it as on a device without 3D. */
  flat?: boolean;
  /** The buttons a child answers with. */
  answers: string;
  /** The speaker button that says the question again. */
  speaker: string;
  /** The picture: each must be on screen, whole, and at least this big (width, height). */
  scene: Record<string, [number, number]>;
  /** Things that must sit wholly inside another: [inner, outer]. */
  inside: [string, string][];
  /** Things that must not sit on top of each other, in pairs. */
  apart?: [string, string][];
  marks: Mark[];
  /**
   * Its picture in 3D, where the same frame holds a 3D scene or a flat drawing: what replaces
   * `scene`, `inside` and `apart` in 3D. The game is then checked both ways.
   */
  in3d?: {
    scene: Record<string, [number, number]>;
    inside: [string, string][];
    /** The scene's own things: each must be inside the scene's part of the screen and at least this big. */
    shown: Record<string, [number, number]>;
  };
}

const GAMES: Record<string, Game> = {
  dino: {
    play: 'Play Dino Battle',
    answers: '.battle-panel .tile',
    speaker: '.battle-panel .replay',
    scene: { '.arena': [200, 120], '.hud-opp': [60, 30], '.hud-bip': [60, 30] },
    inside: [
      ['.hud-opp', '.arena'],
      ['.hud-bip', '.arena'],
    ],
    apart: [['.hud-opp', '.hud-bip']],
    marks: [{ sel: '.hud .heart', min: 14, ratio: [0.8, 1.25] }],
    in3d: {
      scene: { '.arena': [200, 120], '.hud-opp': [60, 30], '.hud-bip': [60, 30] },
      inside: [
        ['.hud-opp', '.arena'],
        ['.hud-bip', '.arena'],
      ],
      shown: { Bip: [16, 30], 'the opponent': [30, 40] },
    },
  },
  ninja: {
    play: 'Play Ninja Bip',
    answers: '.battle-panel .tile',
    speaker: '.battle-panel .replay',
    scene: { '.arena': [200, 120], '.hud-opp': [60, 30], '.hud-bip': [60, 30] },
    inside: [
      ['.hud-opp', '.arena'],
      ['.hud-bip', '.arena'],
    ],
    apart: [['.hud-opp', '.hud-bip']],
    marks: [{ sel: '.hud-bip .heart', min: 14, ratio: [0.8, 1.25] }],
    in3d: {
      scene: { '.arena': [200, 120], '.hud-opp': [60, 30], '.hud-bip': [60, 30] },
      inside: [
        ['.hud-opp', '.arena'],
        ['.hud-bip', '.arena'],
      ],
      shown: { Bip: [36, 56], 'the minion': [24, 40], 'the boss': [50, 70] },
    },
  },
  train: {
    play: 'Play Letter train',
    spells: true,
    answers: '.tile.crate',
    speaker: '.yard .replay',
    scene: { '.track': [200, 60], '.engine': [56, 50], '.flatcar': [32, 32] },
    inside: [
      ['.engine', '.track'],
      ['.flatcar', '.track'],
    ],
    apart: [['.flatcar', '.engine']],
    marks: [
      // A word's cars are square; a sound's one car is as wide as its sound.
      { sel: '.flatcar:not([data-car], .chunk)', min: 32, ratio: [0.9, 1.15], optional: true },
      { sel: '.train-map .stop', min: 18, ratio: [0.9, 1.1] },
      { sel: '.train-map .station', min: 24, ratio: [0.8, 1.25] },
    ],
    in3d: {
      scene: { '.train-scene': [200, 100], '.train-power': [50, 20] },
      inside: [['.train-power', '.train-scene']],
      shown: { Bip: [28, 44], 'the engine': [56, 50], 'the cars': [32, 28] },
    },
  },
  egg: {
    play: 'Play Egg hatch',
    spells: true,
    answers: '.tile.egg-tile',
    speaker: '.egg-replay',
    scene: { '.egg-stage': [200, 120], '.egg-nest': [140, 120], '.egg-bip': [60, 50], '.egg-space': [34, 34] },
    inside: [
      ['.egg-nest', '.egg-stage'],
      ['.egg-bip', '.egg-stage'],
    ],
    apart: [['.egg-bip .bip', '.egg-nest']],
    marks: [{ sel: '.egg-strip .mini-egg', min: 18, ratio: [0.7, 0.9] }],
    in3d: {
      scene: { '.egg-stage': [200, 120], '.egg-meter3d': [50, 20] },
      inside: [['.egg-meter3d', '.egg-stage']],
      shown: { Bip: [36, 60], 'the egg': [44, 60], 'the word row': [34, 34] },
    },
  },
  dig: {
    play: 'Play Fossil dig',
    answers: '.battle-panel .tile',
    speaker: '.battle-panel .replay',
    scene: { '.dig-wall': [150, 100], '.dig-skeleton': [100, 60], '.dig-bip': [60, 50] },
    inside: [
      ['.dig-skeleton', '.dig-wall'],
      ['.dig-count', '.dig-wall'],
    ],
    apart: [['.dig-bip', '.dig-wall']],
    marks: [],
    in3d: {
      scene: { '.dig-top': [200, 120], '.dig-meter3d': [50, 20], '.dig-count': [44, 20] },
      inside: [
        ['.dig-meter3d', '.dig-top'],
        ['.dig-count', '.dig-top'],
      ],
      shown: { Bip: [36, 60], 'the skeleton': [150, 90] },
    },
  },
  // Its rounds ask words, or sounds only of a child who has met very few.
  river: {
    play: 'Play volcano run',
    asks: ['word', 'team'],
    answers: '.river3d button.tile',
    speaker: '.river3d .replay',
    scene: { '.river3d .gf-scene': [200, 120], '.lava-pill': [40, 24] },
    inside: [['.lava-pill', '.river3d .gf-scene']],
    apart: [['.lava-pill', '.lava-pill']],
    marks: [{ sel: '.lava-hud .heart', min: 14, ratio: [0.8, 1.25] }],
  },
  // Volcano run without 3D has a layout of its own (src/lava/lava.css).
  'river-flat': {
    play: 'Play volcano run',
    asks: ['word', 'team'],
    flat: true,
    answers: 'button.river-tile',
    speaker: '.river-tray .replay',
    scene: { '.river-scene': [200, 120], '.river-rock.next': [32, 30], '.lava-pill': [40, 24] },
    inside: [
      ['.lava-pill', '.river-scene'],
      ['.river-rock.next', '.river-scene'],
    ],
    apart: [['.lava-pill', '.lava-pill']],
    marks: [{ sel: '.lava-hud .heart', min: 14, ratio: [0.8, 1.25] }],
  },
};

const SIZES: [number, number][] = [
  [390, 664],
  [844, 340],
  [320, 568],
  [768, 1024],
  [1280, 800],
];

/** The smallest an answer may be, and the smallest its letters may be, in CSS pixels. */
const MIN_ANSWER = 48;
const MIN_LETTERS = 26;
const MIN_SPEAKER = 44;

// ---------- the two made-up saves ----------

const known = (kind: CardKind, target: string): Card => ({
  id: `${kind}:${target}`,
  kind,
  target,
  box: 5,
  dueSession: 999,
  seen: true,
  right: 5,
  helped: 0,
});

function save(ask: Ask): Progress {
  const cards: Record<string, Card> = {};
  const put = (c: Card) => (cards[c.id] = c);
  const byLength = (a: string, b: string) => showLetter(b).length - showLetter(a).length;
  const sounds = ALL_SOUNDS.map((s) => s.letter);
  const again = (c: Card): Card => ({ ...c, box: 1, dueSession: 1 });
  // The ten widest sounds are the ones due, so they are the ones asked: a full round of ten.
  const due = ask === 'sound' ? [...sounds].sort(byLength).slice(0, 10) : [];
  for (const l of sounds) put(due.includes(l) ? again(known('sound', l)) : known('sound', l));
  // The five longest words are not met yet, so they are the round's new words, and the next
  // five are due: ten questions, every one a long word. For `team`, only words with a letter
  // team that is spelled as one piece.
  const team = (w: string) => wordCars(w).some((c) => c.letter.length > 2);
  const pool = ask === 'team' ? ALL_WORDS.filter(team) : ALL_WORDS;
  const long = ask === 'sound' ? [] : [...pool].sort(byLength).slice(0, 10);
  for (const w of ALL_WORDS) {
    const i = long.indexOf(w);
    if (i >= 0 && i < 5) continue;
    put(i >= 5 ? again(known('read', w)) : known('read', w));
    put(i >= 5 ? again(known('spell', w)) : known('spell', w));
  }
  return {
    ...emptyProgress(),
    sessions: 6,
    // A low score brings no new sounds; a high one brings the most new words.
    lastAccuracy: ask === 'sound' ? 0.5 : 1,
    cards,
    trophies: 99,
    revealed: 99,
  };
}

// ---------- what is measured in the page ----------

interface Report {
  problems: string[];
  /** Smallest answer and letters, for the summary. */
  answer: string;
  answers: number;
}

// `vw` and `vh` are the screen asked for, not innerWidth and innerHeight: a phone page that is too
// wide reports the page's size there, so nothing would count as off the screen.
function measure(g: Game, min: { answer: number; letters: number; speaker: number }, [vw, vh]: [number, number]): Report {
  const problems: string[] = [];
  const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
  const box = (e: Element) => e.getBoundingClientRect();
  const fmt = (r: DOMRect) => `${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}`;
  const onScreen = (name: string, r: DOMRect) => {
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) problems.push(`${name} is off the screen (${fmt(r)})`);
  };
  const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

  const page = document.scrollingElement!;
  if (page.scrollHeight > vh + 1) problems.push(`the page scrolls down (${page.scrollHeight} tall on a ${vh} screen)`);
  if (page.scrollWidth > vw + 1) problems.push(`the page scrolls sideways (${page.scrollWidth} wide on a ${vw} screen)`);

  const answers = all(g.answers);
  const speaker = all(g.speaker);
  if (answers.length < 2) problems.push(`found ${answers.length} answers`);
  if (speaker.length !== 1) problems.push(`found ${speaker.length} speaker buttons`);
  let smallest = Infinity;
  let letters = Infinity;
  answers.forEach((e, i) => {
    const r = box(e);
    const name = `answer ${i + 1} "${e.textContent}"`;
    onScreen(name, r);
    if (r.width < min.answer || r.height < min.answer) problems.push(`${name} is too small (${fmt(r)})`);
    if (r.width < r.height * 0.7) problems.push(`${name} is squashed (${fmt(r)})`);
    if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) problems.push(`${name} does not fit its tile`);
    const size = parseFloat(getComputedStyle(e).fontSize);
    if (size < min.letters) problems.push(`${name} has letters ${Math.round(size)} px tall`);
    smallest = Math.min(smallest, r.width, r.height);
    letters = Math.min(letters, size);
  });
  for (const e of speaker) {
    const r = box(e);
    onScreen('the speaker button', r);
    if (r.width < min.speaker || r.height < min.speaker) problems.push(`the speaker button is too small (${fmt(r)})`);
  }
  // Nothing a child taps may sit on another, or on the top bar's buttons.
  const taps: [string, DOMRect][] = [
    ...answers.map((e, i): [string, DOMRect] => [`answer ${i + 1}`, box(e)]),
    ...speaker.map((e): [string, DOMRect] => ['the speaker button', box(e)]),
    ...all('header button').map((e): [string, DOMRect] => [`the ${e.getAttribute('aria-label')} button`, box(e)]),
  ];
  taps.forEach(([a, ra], i) =>
    taps.slice(i + 1).forEach(([b, rb]) => {
      if (overlap(ra, rb)) problems.push(`${a} is on top of ${b}`);
    }),
  );
  for (const e of all('header button')) onScreen(`the ${e.getAttribute('aria-label')} button`, box(e));

  for (const [sel, [w, h]] of Object.entries(g.scene)) {
    const found = all(sel);
    if (!found.length) problems.push(`${sel} is missing`);
    found.forEach((e) => {
      const r = box(e);
      onScreen(sel, r);
      if (r.width < w || r.height < h) problems.push(`${sel} is too small (${fmt(r)}, needs ${w}x${h})`);
      // The picture and the answers are side by side or one above the other, never mixed.
      taps.slice(0, answers.length + speaker.length).forEach(([name, rt]) => {
        if (overlap(r, rt)) problems.push(`${name} is on top of ${sel}`);
      });
    });
  }
  for (const [inner, outer] of g.inside) {
    const o = document.querySelector(outer);
    if (!o) continue;
    const ro = box(o);
    all(inner).forEach((e) => {
      const r = box(e);
      if (r.left < ro.left - 1 || r.top < ro.top - 1 || r.right > ro.right + 1 || r.bottom > ro.bottom + 1)
        problems.push(`${inner} is cut off by ${outer} (${fmt(r)} in ${fmt(ro)})`);
    });
  }
  for (const [a, b] of g.apart ?? [])
    all(a).forEach((ea) =>
      all(b).forEach((eb) => {
        if (ea !== eb && overlap(box(ea), box(eb))) problems.push(`${a} is on top of ${b}`);
      }),
    );
  for (const m of g.marks) {
    const found = all(m.sel);
    if (!found.length && !m.optional) problems.push(`${m.sel} is missing`);
    const bad = found.map(box).find((r) => r.width < m.min || r.height < m.min || r.width / r.height < m.ratio[0] || r.width / r.height > m.ratio[1]);
    if (bad) problems.push(`${m.sel} is squashed (${fmt(bad)})`);
    found.forEach((e) => onScreen(m.sel, box(e)));
  }
  return { problems: [...new Set(problems)], answer: `${Math.round(smallest)} px, letters ${Math.round(letters)} px`, answers: answers.length };
}

/** What only a 3D picture can get wrong: its own things out of view, or a letter off its button. */
function measure3d(shown: Record<string, [number, number]>): string[] {
  interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const hook = (window as unknown as { __letters3d?: { shown(): (Box & { name: string })[]; measure(): (Box & { label: string; mode: string; button: Box | null })[] } }).__letters3d;
  const part = document.querySelector('.gf-scene')?.getBoundingClientRect();
  const canvas = document.querySelector<HTMLCanvasElement>('.gf-stage3d canvas');
  if (!hook || !part || !canvas || canvas.width < 10 || canvas.height < 10) return ['the 3D picture is not drawn'];
  const problems: string[] = [];
  const fmt = (b: Box) => `${Math.round(b.w)}x${Math.round(b.h)} at ${Math.round(b.x)},${Math.round(b.y)}`;
  const things = hook.shown();
  for (const [name, [w, h]] of Object.entries(shown)) {
    const t = things.find((x) => x.name === name);
    if (!t) {
      problems.push(`${name} is missing from the 3D picture`);
      continue;
    }
    if (t.x < part.left - 1 || t.y < part.top - 1 || t.x + t.w > part.right + 1 || t.y + t.h > part.bottom + 1)
      problems.push(`${name} is outside the scene's part of the screen (${fmt(t)} in ${Math.round(part.width)}x${Math.round(part.height)} at ${Math.round(part.left)},${Math.round(part.top)})`);
    if (t.w < w || t.h < h) problems.push(`${name} is too small in the 3D picture (${fmt(t)}, needs ${w}x${h})`);
  }
  for (const f of hook.measure()) {
    if (f.mode !== 'seat' || !f.button) continue;
    const b = f.button;
    if (Math.abs(f.x - b.x) > 1.5 || Math.abs(f.y - b.y) > 1.5 || Math.abs(f.w - b.w) > 1.5 || Math.abs(f.h - b.h) > 1.5)
      problems.push(`the 3D letter "${f.label}" is not on its button (${fmt(f)}, button ${fmt(b)})`);
  }
  return problems;
}

// ---------- running it ----------

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
}

async function loadSave(page: Page, value: Progress): Promise<void> {
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('dinospell');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ key: 'progress', value });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
    value,
  );
}

/** Waits until the answers have stopped moving, then measures. */
async function settle(page: Page, g: Game): Promise<void> {
  await page.waitForSelector(g.answers, { timeout: 30000 });
  let last = '';
  let same = 0;
  for (let i = 0; i < 60 && same < 4; i++) {
    await page.waitForTimeout(250);
    const now = await page.evaluate(
      (sels) =>
        sels
          .flatMap((s) => [...document.querySelectorAll(s)])
          .map((e) => {
            const r = e.getBoundingClientRect();
            return [r.left, r.top, r.width, r.height].map(Math.round).join(',');
          })
          .join(' '),
      [g.answers, g.speaker, ...Object.keys(g.scene)],
    );
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

async function check(browser: Browser, url: string, name: string, [w, h]: [number, number], ask: Ask, shots?: string, mode?: 'flat' | '3D'): Promise<string[]> {
  const g = mode === '3D' ? { ...GAMES[name], ...GAMES[name].in3d, apart: [] } : GAMES[name];

  const phone = Math.min(w, h) < 600;
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const page = await context.newPage();
  // tsx names the functions it compiles; the page has no such helper.
  await page.addInitScript('globalThis.__name = (f) => f');
  if (g.flat || mode === 'flat')
    await page.addInitScript(
      'for (const C of [HTMLCanvasElement, OffscreenCanvas]) { const get = C.prototype.getContext; C.prototype.getContext = function (kind, ...o) { return /^webgl/.test(kind) ? null : get.call(this, kind, ...o); }; }',
    );
  // The quality step a slow device would have settled on (src/three/stage.ts).
  if (arg('level')) await page.addInitScript(`localStorage.setItem('dinospell-3d-quality', '${Number(arg('level'))}')`);
  try {
    await page.goto(url);
    await page.getByLabel(g.play).waitFor({ timeout: 30000 });
    await loadSave(page, save(ask));
    await page.reload();
    // The home buttons bob up and down, so they never count as still.
    await page.getByLabel(g.play).click({ force: true });
    if (mode === '3D') {
      // The 3D code loads after the game opens; then the letters grow into their places.
      await page.waitForSelector('.game-frame[data-gf3d]', { timeout: 60000 });
      await page.waitForTimeout(1200);
    }
    await settle(page, g);
    // `measure` runs in the page, so it goes there as text with everything it uses.
    const min = { answer: MIN_ANSWER, letters: MIN_LETTERS, speaker: MIN_SPEAKER };
    const report: Report = await page.evaluate(`(${measure})(${JSON.stringify(g)}, ${JSON.stringify(min)}, ${JSON.stringify([w, h])})`);
    if (mode === '3D') report.problems.push(...(await page.evaluate<string[]>(`(${measure3d})(${JSON.stringify(GAMES[name].in3d!.shown)})`)));
    if (shots) await page.screenshot({ path: `${shots}/${name}${mode ? `-${mode}` : ''}-${w}x${h}-${ask}.png` });
    let drawn = '';
    if (process.argv.includes('--cost')) {
      // Counted by the one renderer for its last frame. A browser with no graphics card is slow,
      // so it may have stepped quality down by itself: the step is printed with the counts.
      const cost = await page.evaluate(() => {
        const s = (window as unknown as { __dino3d?: { level: number; calls: number; triangles: number } }).__dino3d;
        return s && document.querySelector('canvas.stage3d') ? s : null;
      });
      if (cost) drawn = `\n       drawn in ${cost.calls} draw calls and ${cost.triangles} triangles at quality step ${cost.level}`;
    }
    const label = `${name.padEnd(5)} ${(mode ?? '').padEnd(4)} ${`${w}x${h}`.padEnd(9)} ${ask.padEnd(5)}`;
    console.log(`${report.problems.length ? 'FAIL' : 'ok  '} ${label} ${report.answers} answers, smallest ${report.answer}${drawn}`);
    for (const p of report.problems) console.log(`       ${p}`);
    return report.problems.map((p) => `${label} ${p}`);
  } catch (e) {
    console.log(`FAIL ${name} ${mode ?? ''} ${w}x${h} ${ask}: ${(e as Error).message.split('\n')[0]}`);
    return [`${name} ${mode ?? ''} ${w}x${h} ${ask}: did not open`];
  } finally {
    await context.close();
  }
}

async function main() {
  const only = arg('only')?.split(',') ?? Object.keys(GAMES);
  const sizes = arg('size')
    ? arg('size')!.split(',').map((s) => s.split('x').map(Number) as [number, number])
    : SIZES;
  const shots = arg('shots');
  if (shots) mkdirSync(shots, { recursive: true });
  let url = arg('url');
  let server: Awaited<ReturnType<typeof preview>> | undefined;
  if (!url) {
    if (!existsSync('dist/index.html')) throw new Error('No built game in dist/. Run `npm run build` first, or `npm run check:layout`.');
    server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'silent' });
    url = server.resolvedUrls!.local[0];
  }
  const browser = await chromium.launch();
  const jobs: (() => Promise<string[]>)[] = [];
  for (const name of only) {
    if (!GAMES[name]) throw new Error(`No game called ${name}. Games: ${Object.keys(GAMES).join(', ')}`);
    const asks: Ask[] = GAMES[name].asks ?? (GAMES[name].spells ? ['sound', 'word', 'team'] : ['sound', 'word']);
    const modes: ('flat' | '3D' | undefined)[] = GAMES[name].in3d ? ['3D', 'flat'] : [undefined];
    for (const mode of modes) for (const size of sizes) for (const ask of asks) jobs.push(() => check(browser, url!, name, size, ask, shots, mode));
  }
  // A few at a time: each page draws a 3D scene without a graphics card.
  const failed: string[] = [];
  const workers = Array.from({ length: Number(arg('workers') ?? 3) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) failed.push(...(await job()));
  });
  await Promise.all(workers);
  await browser.close();
  await server?.close();
  if (failed.length) {
    console.log(`\n${failed.length} layout problems.`);
    process.exit(1);
  }
  console.log('\nEvery game fits at every size.');
}

void main();
