// @vitest-environment happy-dom
// Source: the captain's approved Egg hatch plan: Bip says a word, the child taps or drags one egg per
// letter into a cracked egg in order, a wrong egg wobbles back under Letter train's help ladder, only
// a full word hatches a baby, and the round ends with a golden egg cracked by 3 taps.
// Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';
import { PRAISE, startRoundLines } from '../lines';
import { EggShell, type EggReward } from './EggShell';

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
    sfx: { clank: vi.fn(), crack: vi.fn(), cheep: vi.fn(), sparkle: vi.fn(), pip: vi.fn(), charge: vi.fn() },
  };
});

let root: Root;
let host: HTMLDivElement;
const onAnswer = vi.fn();
const onHatch = vi.fn();
const introduced = ALL_SOUNDS.map((s) => s.letter);

beforeEach(() => {
  startRoundLines();
  voice.log.length = 0;
  onAnswer.mockClear();
  onHatch.mockReset().mockReturnValue({ id: 'trex-teal', isNew: true });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (target: string, kind: 'spell' | 'sound' = 'spell', reward: EggReward | null = null, power = 0) =>
  act(() =>
    root.render(
      <EggShell
        card={newCard(kind, target)}
        qKey={1}
        introduced={introduced}
        asked={0}
        total={10}
        babies={[]}
        entered
        onEntered={() => {}}
        onHatch={onHatch}
        onAnswer={onAnswer}
        power={power}
        reward={reward}
        onHome={() => {}}
        onNursery={() => {}}
      />,
    ),
  );

const eggs = () => [...host.querySelectorAll<HTMLButtonElement>('button.egg-tile')];
const egg = (letter: string) => eggs().find((c) => c.textContent === letter && !c.classList.contains('faded'))!;
const tap = (b: HTMLElement) => act(() => b.click());
const settle = async (ms: number) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

describe('spelling ship into the egg', () => {
  it('fills s, h, i, p in order, then hatches one baby and waits for the next-egg arrow', async () => {
    render('ship');
    expect(host.querySelectorAll('.egg-space')).toHaveLength(4);
    expect(eggs()).toHaveLength(5);
    for (const l of 'ship') tap(egg(l));
    expect([...host.querySelectorAll('.space-letter')].map((e) => e.textContent).join('')).toBe('ship');
    expect(onHatch).not.toHaveBeenCalled();
    await settle(1600);
    expect(onHatch).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.egg-baby')?.textContent).toContain('New!');
    expect(voice.log.filter((l) => l.startsWith('/'))).toContain('/sh/');
    // The praise rotates (nextPraise in lines.ts); only the baby line after it is Egg hatch's own.
    expect(PRAISE.clean.map((l) => `${l} New baby! A baby T. rex!`)).toContain(voice.log.at(-1));
    expect(onAnswer).not.toHaveBeenCalled();
    tap(host.querySelector<HTMLButtonElement>('button[aria-label="Next egg"]')!);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('says the word slowly and the next sound after a wrong egg, then glows the right egg after a second', async () => {
    render('ship');
    const wrong = eggs().find((c) => !'ship'.includes(c.textContent!))!;
    tap(wrong);
    await settle(0);
    expect(wrong.classList.contains('faded')).toBe(true);
    expect(voice.log.at(-1)).toBe('ship. Next sound: /sh/');
    tap(egg('p'));
    await settle(0);
    expect(egg('s').classList.contains('glow')).toBe(true);
    expect(voice.log.at(-1)).toBe('This one! Tap it.');
    expect(host.querySelectorAll('.space-letter')).toHaveLength(0);
    for (const l of 'ship') tap(egg(l));
    await settle(1600);
    tap(host.querySelector<HTMLButtonElement>('button[aria-label="Next egg"]')!);
    expect(onAnswer).toHaveBeenCalledWith('shown', 2);
  });

  it('never hatches a half-spelled word', async () => {
    render('ship');
    tap(egg('s'));
    tap(egg('h'));
    await settle(1600);
    expect(onHatch).not.toHaveBeenCalled();
    expect(host.querySelector('button[aria-label="Next egg"]')).toBeNull();
  });
});

describe('the shed', () => {
  it('keeps the k of cake out of the tray until it is the next space', () => {
    render('cake');
    const letters = () => eggs().map((c) => c.textContent);
    expect(letters().filter((l) => l === 'k')).toHaveLength(0);
    tap(egg('c'));
    tap(egg('a'));
    expect(letters()).toContain('k');
  });
});

describe('dragging an egg', () => {
  const pointer = (el: Element, type: string, x: number, y: number) =>
    act(() => {
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
    });

  it('drops the egg into the cracked egg and does not tap it a second time', () => {
    render('sat');
    const nest = host.querySelector<HTMLElement>('.egg-nest')!;
    nest.getBoundingClientRect = () => ({ left: 100, right: 400, top: 100, bottom: 370, width: 300, height: 270, x: 100, y: 100, toJSON: () => ({}) });
    const s = egg('s');
    pointer(s, 'pointerdown', 500, 500);
    pointer(s, 'pointermove', 250, 250);
    pointer(s, 'pointerup', 250, 250);
    tap(s);
    expect([...host.querySelectorAll('.space-letter')].map((e) => e.textContent)).toEqual(['s']);
  });

  it('sends an egg dropped outside the cracked egg back to the tray', () => {
    render('sat');
    const nest = host.querySelector<HTMLElement>('.egg-nest')!;
    nest.getBoundingClientRect = () => ({ left: 100, right: 400, top: 100, bottom: 370, width: 300, height: 270, x: 100, y: 100, toJSON: () => ({}) });
    const s = egg('s');
    pointer(s, 'pointerdown', 500, 500);
    pointer(s, 'pointermove', 600, 520);
    pointer(s, 'pointerup', 600, 520);
    expect(host.querySelectorAll('.space-letter')).toHaveLength(0);
    expect(eggs().map((c) => c.textContent)).toContain('s');
  });
});

describe('a sound egg', () => {
  it('has one space: the right egg hatches a baby', async () => {
    render('t', 'sound');
    expect(host.querySelectorAll('.egg-space')).toHaveLength(1);
    expect(eggs()).toHaveLength(3);
    tap(egg('t'));
    await settle(1600);
    tap(host.querySelector<HTMLButtonElement>('button[aria-label="Next egg"]')!);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });
});

describe('the golden egg', () => {
  const reward: EggReward = { stars: 7, hatched: 8, golden: { id: 'pterodactyl-purple', isNew: true } };
  const golden = () => host.querySelector<HTMLButtonElement>('button.golden-egg')!;

  it('cracks on the third tap, then shows the baby, the stars and You hatched 8 babies', async () => {
    render('sat', 'spell', reward);
    expect(host.querySelector('.egg-play')).toBeNull();
    tap(golden());
    tap(golden());
    expect(host.querySelector('button[aria-label="Done"]')).toBeNull();
    expect(golden()).not.toBeNull();
    tap(golden());
    await settle(0);
    expect(host.querySelector('button.golden-egg')).toBeNull();
    expect(host.textContent).toContain('You hatched 8 babies!');
    expect(host.textContent).toContain('+7');
    expect(host.querySelector('button[aria-label="Done"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="My babies"]')).not.toBeNull();
    expect(voice.log).toContain('New baby! A baby pterodactyl!');
  });
});

// Source: the power meter plan (meter-egg-hatch): a word or sound hatched with no wrong egg fills a pip,
// an answer after a wrong egg leaves the meter, and the third pip is a rainbow super hatch (not gold,
// which the golden egg owns) where Bip says "Super hatch!".
describe('the power meter', () => {
  const meter = () => host.querySelector('.power')?.getAttribute('aria-label');
  const next = () => host.querySelector<HTMLButtonElement>('button[aria-label="Next egg"]')!;

  it('fills a pip for an egg hatched with no wrong egg, in Bip\'s corner', async () => {
    render('t', 'sound', null, 1);
    expect(host.querySelector('.egg-bip .power')).not.toBeNull();
    expect(meter()).toBe('Power 1 of 3');
    tap(egg('t'));
    expect(meter()).toBe('Power 2 of 3');
    await settle(1600);
    expect(voice.log.join('|')).not.toContain('Super hatch!');
    expect(host.querySelector('.egg-play')?.classList.contains('super')).toBe(false);
  });

  it('makes the third a rainbow super hatch and says "Super hatch!" in place of the praise', async () => {
    render('t', 'sound', null, 2);
    tap(egg('t'));
    expect(host.querySelector('.egg-play')?.classList.contains('super')).toBe(true);
    await settle(1600);
    expect(voice.log.at(-1)).toBe('Super hatch! New baby! A baby T. rex!');
    tap(next());
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('leaves the meter as it is after a wrong egg', async () => {
    render('t', 'sound', null, 2);
    tap(eggs().find((c) => c.textContent !== 't')!);
    tap(egg('t'));
    expect(meter()).toBe('Power 2 of 3');
    expect(host.querySelector('.egg-play')?.classList.contains('super')).toBe(false);
    await settle(1600);
    expect(voice.log.join('|')).not.toContain('Super hatch!');
  });
});
