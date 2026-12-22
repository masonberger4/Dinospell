// Opens the 3D letters test page (preview/letters) in a real browser, flat and in 3D, at phone,
// tablet and laptop sizes, and fails when a 3D letter breaks the rule the makeover plan set:
// each letter's face is at least as big on screen as the flat tile at the same screen size,
// it faces the viewer, and it holds still while it is an answer. It also fails when a letter
// is off its button or off the screen, when the letters the 3D picture paints are not where
// the button's own text is, or when the scene cannot be played by touch and by keyboard.
//
//   npm run check:letters                        build the test page, then check everything
//   npx tsx scripts/check-letters.ts --size 390x664,844x340 --shape egg --shots /tmp/shots
//   npx tsx scripts/check-letters.ts --url http://localhost:5173/    a server already running
//                                                (npx vite -c preview/letters/vite.config.ts)
//
// `npm test` cannot do this: its test browser has no layout and no WebGL. This needs Chromium
// once:  npx playwright install chromium
import { existsSync, mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { preview } from 'vite';

const SIZES: [number, number][] = [
  [390, 664],
  [844, 340],
  [320, 568],
  [768, 1024],
  [1280, 800],
];
/** The two flat tiles the bodies stand for: an egg (taller than wide) and a square. */
const SHAPES = ['egg', 'crate'];
/** A word with two-letter teams among six tiles, and one whose three-letter teams are one tile each. */
const ROUNDS = [1, 2];

/** Slack for rounding, in CSS pixels. */
const SIZE_SLACK = 0.5;
const PLACE_SLACK = 1;
const INK_SLACK = 1.5;
const STILL_SLACK = 0.05;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface FlatTile extends Box {
  label: string;
  font: number;
}
interface Letter3D extends Box {
  label: string;
  mode: string;
  skew: number;
  painted: boolean;
  button: Box | null;
  /** The button's letter size, whether its own text shows, and whether its flat look is gone. */
  font: number;
  shows: string | null;
  bare: boolean;
}
interface PlayHook {
  measure(): (Box & { label: string; mode: string; skew: number; painted: boolean; still: boolean; button: Box | null })[];
  letters: { cost(): { calls: number; triangles: number } };
}
type Hooks = Window & { __letters3d?: PlayHook; __dino3d?: { calls: number; triangles: number; level: number } };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
}

const TILE = '.gf-answers button.tile';

/** The flat tiles, once they have stopped moving. */
async function flatTiles(page: Page): Promise<FlatTile[]> {
  await page.waitForSelector(TILE, { timeout: 30000 });
  await steady(page, () => measureFlat(page));
  return measureFlat(page);
}
const measureFlat = (page: Page) =>
  page.evaluate(
    (sel) =>
      [...document.querySelectorAll<HTMLElement>(sel)].map((el) => {
        const r = el.getBoundingClientRect();
        return { label: el.textContent ?? '', x: r.left, y: r.top, w: r.width, h: r.height, font: parseFloat(getComputedStyle(el).fontSize) };
      }),
    TILE,
  );

/** The 3D letters, as the page itself measures them from where the objects are drawn. */
const measure3d = (page: Page): Promise<Letter3D[]> =>
  page.evaluate((sel) => {
    const play = (window as Hooks).__letters3d;
    if (!play) return [];
    const buttons = [...document.querySelectorAll<HTMLElement>(sel)];
    return play.measure().map((f) => {
      const el = buttons.find((b) => {
        const r = b.getBoundingClientRect();
        return f.button !== null && Math.abs(r.left - f.button.x) < 0.01 && Math.abs(r.top - f.button.y) < 0.01;
      });
      const look = el ? getComputedStyle(el) : null;
      return {
        label: f.label,
        mode: f.mode,
        skew: f.skew,
        painted: f.painted,
        x: f.x,
        y: f.y,
        w: f.w,
        h: f.h,
        button: f.button,
        font: look ? parseFloat(look.fontSize) : 0,
        shows: el?.dataset.l3d ?? null,
        bare: !!look && look.backgroundColor === 'rgba(0, 0, 0, 0)' && look.boxShadow === 'none',
      };
    });
  }, TILE);

/** Waits until two looks a quarter of a second apart are the same, four times running. */
async function steady(page: Page, look: () => Promise<Box[]>): Promise<void> {
  let last = '';
  let same = 0;
  for (let i = 0; i < 60 && same < 4; i++) {
    await page.waitForTimeout(250);
    const now = (await look()).map((b) => [b.x, b.y, b.w, b.h].map((n) => n.toFixed(1)).join(',')).join(' ');
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

/** Waits for 3D to be on and every answer to be at rest on its button. */
async function atRest(page: Page): Promise<void> {
  await page.waitForFunction(
    (sel) => {
      const play = (window as Hooks).__letters3d;
      const n = document.querySelectorAll(sel).length;
      if (!play || !n) return false;
      const seated = play.measure().filter((f) => f.mode === 'seat');
      return seated.length === n && seated.every((f) => !f.painted);
    },
    TILE,
    { timeout: 45000 },
  );
  await steady(page, () => measure3d(page));
}

/**
 * Where the dark ink is inside each box of a picture of the page: its own box, in CSS pixels.
 * The picture is read in the page, which can open a PNG without anything installed.
 */
async function inkBoxes(page: Page, boxes: Box[]): Promise<(Box | null)[]> {
  const png = (await page.screenshot()).toString('base64');
  const wide = page.viewportSize()!.width;
  return page.evaluate(
    async ({ png, boxes, wide }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      // Not innerWidth: a phone page that is too wide reports the page's width there.
      const scale = bitmap.width / wide;
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const g = canvas.getContext('2d')!;
      g.drawImage(bitmap, 0, 0);
      return boxes.map((b) => {
        const x0 = Math.round(b.x * scale);
        const y0 = Math.round(b.y * scale);
        const w = Math.round(b.w * scale);
        const h = Math.round(b.h * scale);
        const px = g.getImageData(x0, y0, w, h).data;
        let l = w;
        let r = -1;
        let t = h;
        let d = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            // The letters are the only thing on a body this dark.
            if (px[i] + px[i + 1] + px[i + 2] > 210) continue;
            if (x < l) l = x;
            if (x > r) r = x;
            if (y < t) t = y;
            if (y > d) d = y;
          }
        }
        return r < 0 ? null : { x: l / scale, y: t / scale, w: (r - l) / scale, h: (d - t) / scale };
      });
    },
    { png, boxes, wide },
  );
}

const within = (a: Box, b: Box, slack: number) => Math.abs(a.x - b.x) <= slack && Math.abs(a.y - b.y) <= slack && Math.abs(a.x + a.w - b.x - b.w) <= slack && Math.abs(a.y + a.h - b.y - b.h) <= slack;
const overlap = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
const fmt = (b: Box) => `${b.w.toFixed(1)}x${b.h.toFixed(1)} at ${b.x.toFixed(1)},${b.y.toFixed(1)}`;

interface Job {
  size: [number, number];
  shape: string;
  round: number;
  /** Ask the device for reduced motion. */
  calm?: boolean;
}

async function open(context: BrowserContext, url: string, query: string): Promise<Page> {
  const page = await context.newPage();
  // tsx names the functions it compiles; the page has no such helper.
  await page.addInitScript('globalThis.__name = (f) => f');
  await page.goto(`${url}?${query}`);
  return page;
}

async function check(browser: Browser, url: string, job: Job, shots?: string): Promise<string[]> {
  const [w, h] = job.size;
  const phone = Math.min(w, h) < 600;
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    hasTouch: phone,
    isMobile: phone,
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
    reducedMotion: job.calm ? 'reduce' : 'no-preference',
  });
  const name = `${job.shape.padEnd(5)} ${`${w}x${h}`.padEnd(9)} word ${job.round}${job.calm ? ' calm' : ''}`;
  const query = `shape=${job.shape}&round=${job.round}`;
  const problems: string[] = [];
  const bad = (p: string) => problems.push(p);
  try {
    // 1. The flat tiles: today's size at this screen size.
    const flatPage = await open(context, url, `${query}&flat`);
    const flat = await flatTiles(flatPage);
    if (shots) await flatPage.screenshot({ path: `${shots}/${job.shape}-${w}x${h}-${job.round}-flat.png` });
    await flatPage.close();

    // 2. The same question in 3D.
    const page = await open(context, url, query);
    await atRest(page);
    const first = await measure3d(page);
    await page.waitForTimeout(400);
    const letters = await measure3d(page);
    if (shots) await page.screenshot({ path: `${shots}/${job.shape}-${w}x${h}-${job.round}-3d.png` });
    const view = await page.evaluate(([w, h]) => {
      const c = document.querySelector('.gf-stage3d')!.getBoundingClientRect();
      const stats = (window as Hooks).__dino3d;
      return {
        canvas: { x: c.left, y: c.top, w: c.width, h: c.height },
        // Against the screen asked for: a phone page that is too wide says the page's width in innerWidth.
        scrolls: document.documentElement.scrollHeight > h + 1 || document.documentElement.scrollWidth > w + 1,
        cost: (window as Hooks).__letters3d!.letters.cost(),
        scene: stats ? { calls: stats.calls, triangles: stats.triangles, level: stats.level } : null,
      };
    }, job.size);
    if (view.scrolls) bad('the page scrolls');
    if (letters.length !== flat.length) bad(`${letters.length} letters in 3D for ${flat.length} flat tiles`);
    letters.forEach((l, i) => {
      const f = flat[i];
      const who = `"${l.label}"`;
      if (!f || f.label !== l.label) return bad(`${who} has no flat tile to measure against`);
      // The size rule: at least as big as today's flat tile, face and letters both.
      if (l.w < f.w - SIZE_SLACK || l.h < f.h - SIZE_SLACK) bad(`${who} is smaller in 3D (${l.w.toFixed(1)}x${l.h.toFixed(1)}) than its flat tile (${f.w.toFixed(1)}x${f.h.toFixed(1)})`);
      if (l.font < f.font - SIZE_SLACK) bad(`${who} has smaller letters in 3D (${l.font}px) than flat (${f.font}px)`);
      // Facing the viewer.
      if (l.skew > 0.5) bad(`${who} is not square on to the viewer: its corners are ${l.skew.toFixed(2)}px off`);
      // An invisible button exactly over it.
      if (!l.button) bad(`${who} has no button`);
      else if (!within(l, l.button, PLACE_SLACK)) bad(`${who} is off its button: drawn ${fmt(l)}, button ${fmt(l.button)}`);
      if (!l.bare) bad(`${who}: its button still shows its flat look`);
      if (l.shows !== 'rest') bad(`${who}: its button's own text is not showing at rest`);
      // On the screen and in the picture, whole.
      if (l.x < view.canvas.x - 0.5 || l.y < view.canvas.y - 0.5 || l.x + l.w > view.canvas.x + view.canvas.w + 0.5 || l.y + l.h > view.canvas.y + view.canvas.h + 0.5) bad(`${who} is not wholly inside the 3D picture`);
      if (l.x < 0 || l.y < 0 || l.x + l.w > w || l.y + l.h > h) bad(`${who} is not wholly on screen`);
      // Still.
      const was = first[i];
      if (!was || !within(l, was, STILL_SLACK) || Math.abs(l.skew - was.skew) > STILL_SLACK) bad(`${who} moved while it was an answer`);
      for (const other of letters.slice(i + 1)) if (overlap(l, other)) bad(`${who} and "${other.label}" sit on top of each other`);
    });

    // 3. The letters the picture paints while a letter moves are where the button's own text is.
    const boxes = letters.map(({ x, y, w, h }) => ({ x, y, w, h }));
    const own = await inkBoxes(page, boxes);
    const paintPage = await open(context, url, `${query}&paint`);
    await paintPage.waitForFunction(
      (sel) => {
        const seen = (window as Hooks).__letters3d?.measure() ?? [];
        return seen.length > 0 && seen.length === document.querySelectorAll(sel).length && seen.every((f) => f.painted && f.still);
      },
      TILE,
      { timeout: 45000 },
    );
    await steady(paintPage, () => measure3d(paintPage));
    // A letter is in its place a moment before it is solid, most of all one that fades in.
    await paintPage.waitForTimeout(500);
    const painted = await inkBoxes(paintPage, boxes);
    if (shots) await paintPage.screenshot({ path: `${shots}/${job.shape}-${w}x${h}-${job.round}-painted.png` });
    await paintPage.close();
    letters.forEach((l, i) => {
      const a = own[i];
      const b = painted[i];
      if (!a) bad(`"${l.label}": no letters to be seen on it at rest`);
      else if (!b) bad(`"${l.label}": the 3D picture painted no letters on it`);
      else if (!within(a, b, INK_SLACK)) bad(`"${l.label}": painted letters (${fmt(b)}) are not where the button's text is (${fmt(a)})`);
    });

    // 4. Play it: a wrong tap, then the word, by touch (or the mouse) and by the keyboard.
    const docked = async () => (await measure3d(page)).filter((l) => l.mode === 'dock').length;
    const tap = (sel: string) => (phone ? page.locator(sel).first().tap() : page.locator(sel).first().click());
    const wrong = `${TILE}:not([data-right])`;
    if (await page.locator(wrong).count()) {
      await tap(wrong);
      await page.waitForTimeout(900);
      const faded = await page.locator(`${TILE}.faded`).count();
      if (faded !== 1) bad('a wrong tap did not fade its tile');
      if ((await docked()) !== 0) bad('a wrong tap sent a letter flying');
    }
    await tap(`${TILE}[data-right]`);
    await page.waitForFunction(() => (window as Hooks).__letters3d!.measure().some((f) => f.mode === 'dock'), undefined, { timeout: 8000 }).catch(() => {});
    if ((await docked()) !== 1) bad('a tap on the right letter did not land it in the scene');
    if (await page.locator(`${TILE}[data-right]`).count()) {
      // The next one by keyboard: Tab to it, Enter.
      let found = false;
      for (let i = 0; i < 24 && !found; i++) {
        await page.keyboard.press('Tab');
        found = await page.evaluate(() => document.activeElement?.hasAttribute('data-right') ?? false);
      }
      if (!found) bad('the keyboard cannot reach the right letter');
      else {
        const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
        if (ring === 'none') bad('the focused letter shows no focus ring');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => (window as Hooks).__letters3d!.measure().filter((f) => f.mode === 'dock').length === 2, undefined, { timeout: 8000 }).catch(() => {});
        if ((await docked()) !== 2) bad('Enter on the right letter did not land it in the scene');
      }
    }
    // The rest of the word, then the show, then the next word's letters.
    for (let i = 0; i < 6 && (await page.locator(`${TILE}[data-right]`).count()); i++) {
      await tap(`${TILE}[data-right]`);
      await page.waitForTimeout(900);
    }
    const next = page.getByLabel('Next word');
    await next.waitFor({ timeout: 12000 }).catch(() => bad('the show after the word never ended'));
    if (await next.count()) {
      // The show is over: the letters that were left are back on their buttons.
      for (const l of (await measure3d(page)).filter((x) => x.mode === 'seat' && x.button)) {
        if (!within(l, l.button!, PLACE_SLACK)) bad(`after the show "${l.label}" is off its button`);
      }
      // The button bobs, so it never counts as still.
      await (phone ? next.tap({ force: true }) : next.click({ force: true }));
      await atRest(page).catch(() => bad('the next word brought no letters'));
      if ((await docked()) !== 0) bad('the last word is still on the bench');
    }
    await page.close();

    const smallest = letters.length ? Math.min(...letters.map((l) => Math.min(l.w, l.h))) : 0;
    console.log(
      `${problems.length ? 'FAIL' : 'ok  '} ${name}  ${letters.length} letters, smallest side ${smallest.toFixed(0)}px, letters cost ${view.cost.calls} draw calls and ${view.cost.triangles} triangles` +
        (view.scene ? ` of the scene's ${view.scene.calls} and ${view.scene.triangles} (quality step ${view.scene.level})` : ''),
    );
    for (const p of problems) console.log(`       ${p}`);
    return problems.map((p) => `${name}: ${p}`);
  } catch (e) {
    console.log(`FAIL ${name}: ${(e as Error).message.split('\n')[0]}`);
    return [`${name}: did not run`];
  } finally {
    await context.close();
  }
}

async function main() {
  const sizes = arg('size') ? arg('size')!.split(',').map((s) => s.split('x').map(Number) as [number, number]) : SIZES;
  const shapes = arg('shape')?.split(',') ?? SHAPES;
  const shots = arg('shots');
  if (shots) mkdirSync(shots, { recursive: true });
  let url = arg('url');
  let server: Awaited<ReturnType<typeof preview>> | undefined;
  if (!url) {
    if (!existsSync('dist-preview/letters/index.html')) throw new Error('No built test page in dist-preview/letters. Run `npm run check:letters`, which builds it first.');
    server = await preview({ configFile: 'preview/letters/vite.config.ts', preview: { port: 4189, strictPort: false }, logLevel: 'silent' });
    url = server.resolvedUrls!.local[0];
  }
  const browser = await chromium.launch();
  const jobs: Job[] = [];
  for (const size of sizes) for (const shape of shapes) for (const round of ROUNDS) jobs.push({ size, shape, round });
  // Once more with reduced motion, upright and sideways: the calmer letters must still land.
  for (const size of sizes.slice(0, 2)) jobs.push({ size, shape: shapes[0], round: 1, calm: true });
  // A few at a time: each page draws a 3D scene without a graphics card.
  const failed: string[] = [];
  const workers = Array.from({ length: Number(arg('workers') ?? 3) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) failed.push(...(await check(browser, url!, job, shots)));
  });
  await Promise.all(workers);
  await browser.close();
  await server?.close();
  if (failed.length) {
    console.log(`\n${failed.length} problems with the 3D letters.`);
    process.exit(1);
  }
  console.log('\nEvery 3D letter is at least as big as its flat tile, faces the viewer, holds still and can be played.');
}

void main();
