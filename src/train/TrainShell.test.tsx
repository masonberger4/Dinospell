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
    sfx: { clank: vi.fn(), chug: vi.fn(), whistle: vi.fn(), sparkle: vi.fn() },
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

const render = (target: string, kind: 'spell' | 'sound' = 'spell') =>
  act(() =>
    root.render(
      <TrainShell
        card={newCard(kind, target)}
        qKey={1}
        introduced={introduced}
        asked={0}
        limit={10}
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
