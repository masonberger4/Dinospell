// @vitest-environment happy-dom
// Source: the captain's ask to "Plan the letter train spelling game", approved with one car per
// letter: the child taps a word's letter cars in spelling order; a first wrong car brings the word
// said slowly and the next sound, a second makes the right car glow, and a full train leaves.
// Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';
import { TrainShell } from './TrainShell';
import css from '../index.css?raw';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));

vi.mock('../audio', () => {
  const label = (speech: unknown) =>
    ((Array.isArray(speech) ? speech : [speech]) as { text: string; pure?: boolean; clip?: string }[])
      .map((l) => (l.pure ? `/${l.clip}/` : l.text))
      .join(' ');
  return {
    say: vi.fn((speech: unknown) => {
      voice.log.push(label(speech));
      return Promise.resolve();
    }),
    stopSpeaking: vi.fn(),
    beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
    sfx: { clank: vi.fn(), chug: vi.fn(), whistle: vi.fn(), sparkle: vi.fn(), spring: vi.fn(), pop: vi.fn(), pip: vi.fn(), charge: vi.fn() },
  };
});

let root: Root;
let host: HTMLDivElement;
const onAnswer = vi.fn();
const introduced = ALL_SOUNDS.map((s) => s.letter);

beforeEach(() => {
  voice.log.length = 0;
  onAnswer.mockClear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (target: string, kind: 'spell' | 'sound' = 'spell', power = 0) =>
  act(() =>
    root.render(
      <TrainShell
        card={newCard(kind, target)}
        qKey={1}
        introduced={introduced}
        asked={0}
        total={10}
        power={power}
        entered
        onEntered={() => {}}
        onAnswer={onAnswer}
        reward={null}
        onHome={() => {}}
        onScene={() => {}}
      />,
    ),
  );

const crates = () => [...host.querySelectorAll<HTMLButtonElement>('button.crate')];
const crate = (letter: string) => crates().find((c) => c.textContent === letter && !c.classList.contains('faded'))!;
const tap = (b: HTMLButtonElement) => act(() => b.click());
const settle = async (ms: number) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

describe('loading the ship train', () => {
  it('couples s, h, i, p in order and the train leaves with a clean answer', async () => {
    render('ship');
    expect(host.querySelectorAll('.flatcar')).toHaveLength(4);
    for (const l of 'ship') tap(crate(l));
    expect([...host.querySelectorAll('.car-letter')].map((e) => e.textContent).join('')).toBe('ship');
    await settle(3200);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
    // Each car said its sound as it coupled: the s of sh stays silent until the h joins.
    expect(voice.log.filter((l) => l.startsWith('/'))).toContain('/sh/');
  });

  it('brings the word slowly and the next sound after a wrong car, then glows the right car after a second', async () => {
    render('ship');
    const wrong = crates().find((c) => !'ship'.includes(c.textContent!))!;
    tap(wrong);
    await settle(0);
    expect(wrong.classList.contains('faded')).toBe(true);
    expect(voice.log.at(-1)).toBe('ship. Next sound: /sh/');
    // Another wrong car at the same slot: the p cannot couple first.
    tap(crate('p'));
    await settle(0);
    expect(crate('s').classList.contains('glow')).toBe(true);
    expect(voice.log.at(-1)).toBe('This one! Tap it.');
    for (const l of 'ship') tap(crate(l));
    await settle(3200);
    expect(onAnswer).toHaveBeenCalledWith('shown', 2);
  });
});

// Source: a bug fix. The crate's own border and shadow came later in the stylesheet than the glow's,
// so after a second wrong car the right car only pulsed, with no sun border or ring.
describe('the glowing car', () => {
  it('draws the sun border and ring of the glow over the crate look', async () => {
    const sheet = document.createElement('style');
    sheet.textContent = css;
    document.head.append(sheet);
    try {
      render('ship');
      tap(crates().find((c) => !'ship'.includes(c.textContent!))!);
      tap(crate('p'));
      await settle(0);
      const look = getComputedStyle(crate('s'));
      expect(look.borderTopColor).toBe('#ffc94d');
      expect(look.boxShadow).toContain('0 0 0 10px rgba(255, 201, 77, 0.5)');
    } finally {
      sheet.remove();
    }
  });
});

describe('the shed', () => {
  it('keeps the k of cake out of the yard until it is the next car', () => {
    render('cake');
    const letters = () => crates().map((c) => c.textContent);
    expect(letters().filter((l) => l === 'k')).toHaveLength(0);
    tap(crate('c'));
    tap(crate('a'));
    expect(letters()).toContain('k');
  });
});

describe('a sound train', () => {
  it('is one car: the right letter couples and the train leaves', async () => {
    render('t', 'sound');
    expect(host.querySelectorAll('.flatcar')).toHaveLength(1);
    tap(crate('t'));
    await settle(2600);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });
});

// Source: the pick-a-present plan, approved for Sticker Station too: a tap on a box opens it, the
// sticker and stars show, then "You won a sticker!" and the stars line.
describe('the sticker station', () => {
  it('a tap on a present opens it, shows the sticker and stars, and says the prize lines', async () => {
    act(() =>
      root.render(
        <TrainShell card={null} qKey={2} introduced={introduced} asked={10} total={10} entered onEntered={() => {}} onAnswer={onAnswer}
          reward={{ stars: 7, sticker: 'none' }} onHome={() => {}} onScene={() => {}} />,
      ),
    );
    await settle(20);
    expect(voice.log).toEqual(['Next stop, Sticker Station!', 'Pick a present!']);
    expect(host.querySelector('.prize-sticker')).toBeNull();
    tap(host.querySelector<HTMLButtonElement>('button[aria-label="Present 1"]')!);
    for (let i = 0; i < 100 && !host.querySelector('.prize-sticker'); i++) await settle(50);
    await settle(20);
    expect(host.querySelector('.prize-sticker')?.textContent).toBe('🎁');
    expect(host.querySelector('.prize-stars')?.textContent).toBe('+7 ⭐');
    expect(voice.log.slice(2)).toEqual(['You won a sticker!', 'ROAR! Great job! You earned 7 stars!']);
  });
});

// Source: the pick-a-present plan: with no tap the boxes wiggle 5 s after Bip's line and he says it
// once more at 12 s; nothing opens by itself.
describe('the sticker station, with no tap', () => {
  it('wiggles at 5 s, asks again once at 12 s, and never opens a box', async () => {
    vi.useFakeTimers();
    try {
      act(() =>
        root.render(
          <TrainShell card={null} qKey={2} introduced={introduced} asked={10} total={10} entered onEntered={() => {}} onAnswer={onAnswer}
            reward={{ stars: 7, sticker: 'none' }} onHome={() => {}} onScene={() => {}} />,
        ),
      );
      await act(async () => vi.advanceTimersByTimeAsync(10));
      expect(voice.log).toEqual(['Next stop, Sticker Station!', 'Pick a present!']);
      expect(host.querySelector('.wiggle')).toBeNull();
      await act(async () => vi.advanceTimersByTimeAsync(5000));
      expect(host.querySelectorAll('.present-box.wiggle').length).toBe(3);
      await act(async () => vi.advanceTimersByTimeAsync(7100));
      expect(voice.log).toEqual(['Next stop, Sticker Station!', 'Pick a present!', 'Pick a present!']);
      await act(async () => vi.advanceTimersByTimeAsync(30000));
      expect(voice.log.length).toBe(3);
      expect(host.querySelector('.prize-sticker')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

// Source: the power meter plan: a train loaded with no wrong car fills a pip; the third pip turns the
// train gold, Bip says "Super train!", and a wrong car leaves the meter as it is.
describe('the power meter', () => {
  const meter = () => host.querySelector('.power')?.getAttribute('aria-label');

  it('fills a pip for a train loaded with no wrong car', async () => {
    render('t', 'sound', 1);
    expect(meter()).toBe('Power 1 of 3');
    tap(crate('t'));
    expect(meter()).toBe('Power 2 of 3');
    await settle(2600);
    expect(voice.log).not.toContain('Super train!');
  });

  it('makes the third a gold super train that says "Super train!"', async () => {
    render('t', 'sound', 2);
    tap(crate('t'));
    expect(host.querySelector('.train-play')?.classList.contains('gold')).toBe(true);
    await settle(2600);
    expect(voice.log).toContain('Super train!');
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('leaves the meter as it is after a wrong car', async () => {
    render('t', 'sound', 2);
    tap(crates().find((c) => c.textContent !== 't')!);
    tap(crate('t'));
    expect(meter()).toBe('Power 2 of 3');
    await settle(2600);
    expect(voice.log).not.toContain('Super train!');
  });
});
