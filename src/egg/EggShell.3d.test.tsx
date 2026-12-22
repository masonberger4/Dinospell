// @vitest-environment happy-dom
// Source: piece 5 of the approved 3D makeover plan (Egg hatch in 3D). The answer letters are on
// 3D eggs; a right letter flies to the egg, which rocks and cracks; the show between words pops
// the shell and brings the baby out; the rules, the buttons and Bip's words do not change.
// This test's browser has no WebGL, so the 3D host is a stand-in that records what the game
// asks the scene to do. Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';
import { startRoundLines } from '../lines';
import { EggShell, type EggReward } from './EggShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock('../audio', () => ({
  say: vi.fn((speech: unknown) => {
    voice.log.push(((Array.isArray(speech) ? speech : [speech]) as { text: string }[]).map((l) => l.text).join(' '));
    return Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: { clank: vi.fn(), crack: vi.fn(), cheep: vi.fn(), sparkle: vi.fn(), pip: vi.fn(), charge: vi.fn() },
}));

const three = vi.hoisted(() => {
  const spaces = Array.from({ length: 8 }, (_, i) => ({ userData: { size: 1.2 }, i }));
  const scene = {
    newEgg: vi.fn(),
    space: vi.fn((i: number) => spaces[i]),
    setFilled: vi.fn(),
    landed: vi.fn(),
    setLit: vi.fn(),
    setMood: vi.fn(),
    rock: vi.fn(),
    hatch: vi.fn(() => Promise.resolve('played')),
    hatched: vi.fn(),
  };
  return { on: true, holds: [] as boolean[], spaces, play: { scene, fly: vi.fn(() => Promise.resolve()), release: vi.fn() } };
});
vi.mock('../frame/Stage3D', () => ({
  useStage3D: (_load: unknown, opts: { hold?: boolean }) => {
    three.holds.push(!!opts.hold);
    return three.on ? { mode: 'on', play: three.play, stage: <div className="gf-stage3d" /> } : { mode: 'wait', play: null, stage: <div className="gf-stage3d" /> };
  },
}));

let root: Root;
let host: HTMLDivElement;
const onAnswer = vi.fn();
const onHatch = vi.fn();
const introduced = ALL_SOUNDS.map((s) => s.letter);

beforeEach(() => {
  startRoundLines();
  voice.log.length = 0;
  three.on = true;
  three.holds.length = 0;
  vi.clearAllMocks();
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
      <EggShell card={newCard(kind, target)} qKey={1} introduced={introduced} asked={0} total={10} babies={[]} entered onEntered={() => {}} onHatch={onHatch} onAnswer={onAnswer} power={power} reward={reward} onHome={() => {}} onNursery={() => {}} />,
    ),
  );
const eggs = () => [...host.querySelectorAll<HTMLButtonElement>('button.egg-tile')];
const egg = (letter: string) => eggs().find((c) => c.textContent === letter && !c.classList.contains('faded'))!;
const tap = (b: HTMLElement) => act(() => b.click());
const settle = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const { scene } = three.play;

describe('Egg hatch with its picture in 3D', () => {
  it('asks the scene for a new egg with a space for each piece, and letters that go together marked', () => {
    render('ship');
    expect(scene.newEgg).toHaveBeenCalledTimes(1);
    const spaces = scene.newEgg.mock.calls[0][0] as { wide: number; group?: number }[];
    expect(spaces).toHaveLength(4);
    // s and h are one sound: they share a band, and i and p have none.
    expect(spaces[0].group).toBeDefined();
    expect(spaces[1].group).toBe(spaces[0].group);
    expect(spaces[2].group).toBeUndefined();
    expect(spaces[3].group).toBeUndefined();
    expect(scene.setFilled).toHaveBeenLastCalledWith(0);
  });

  it('gives a letter team one wide space', () => {
    render('sing');
    const spaces = scene.newEgg.mock.calls[0][0] as { wide: number }[];
    // s, then ing as one piece.
    expect(spaces).toHaveLength(2);
    expect(spaces[1].wide).toBeGreaterThan(spaces[0].wide);
  });

  it('keeps the same answer buttons, and draws no flat egg over the 3D one', () => {
    render('ship');
    expect(eggs()).toHaveLength(5);
    expect(host.querySelector('.egg-nest')).toBeNull();
    expect(host.querySelector('.egg-space')).toBeNull();
    expect(host.querySelector('.egg-bip')).toBeNull();
    // The power meter is still on the page.
    expect(host.querySelector('.egg-meter3d .power')?.getAttribute('aria-label')).toBe('Power 0 of 3');
    expect(host.querySelector('button[aria-label="Hear the word again"]')).not.toBeNull();
  });

  it('sends a right egg flying to its space in the same tap, and it stays there', async () => {
    render('ship');
    const s = egg('s');
    tap(s);
    expect(three.play.fly).toHaveBeenCalledTimes(1);
    expect(three.play.fly).toHaveBeenCalledWith(s, { object: three.spaces[0], size: 1.2, keep: true });
    expect(scene.setFilled).toHaveBeenLastCalledWith(1);
    await settle(0);
    // It has landed: the egg rocks and cracks a quarter of the way.
    expect(scene.landed).toHaveBeenLastCalledWith(1, 4);
    tap(egg('h'));
    expect(three.play.fly).toHaveBeenLastCalledWith(expect.anything(), { object: three.spaces[1], size: 1.2, keep: true });
  });

  it('sends a wrong egg nowhere: it fades or bounces as in the flat game', async () => {
    render('ship');
    const wrong = eggs().find((c) => !'ship'.includes(c.textContent!))!;
    tap(wrong);
    tap(egg('p'));
    await settle(0);
    expect(three.play.fly).not.toHaveBeenCalled();
    expect(scene.landed).not.toHaveBeenCalled();
    expect(wrong.classList.contains('faded')).toBe(true);
    expect(egg('s').classList.contains('glow')).toBe(true);
  });

  it('lights the spaces as the word is read out, rocks the egg, then plays the show with the baby', async () => {
    render('ship');
    for (const l of 'ship') tap(egg(l));
    expect(scene.hatch).not.toHaveBeenCalled();
    await settle(1600);
    // Bip's stand-in voice takes no time, so only the first space is seen lit before the word is said.
    expect(scene.setLit).toHaveBeenCalledWith(0);
    expect(scene.setLit).toHaveBeenLastCalledWith(-1);
    expect(scene.rock).toHaveBeenCalledWith(0.7);
    expect(scene.hatch).toHaveBeenCalledTimes(1);
    expect(scene.hatch).toHaveBeenCalledWith('trex-teal', { superHatch: false });
    expect(scene.rock.mock.invocationCallOrder[0]).toBeLessThan(scene.hatch.mock.invocationCallOrder[0]);
    // The landed letters go as the shell pops, and the New! badge is on the page.
    expect(three.play.release).toHaveBeenCalled();
    expect(host.querySelector('.egg-new3d')?.textContent).toBe('New!');
    expect(voice.log.at(-1)).toContain('New baby! A baby T. rex!');
  });

  it('never makes the next egg wait for the show', async () => {
    scene.hatch.mockReturnValueOnce(new Promise<string>(() => {}));
    render('t', 'sound');
    tap(egg('t'));
    await settle(1600);
    const next = host.querySelector<HTMLButtonElement>('button[aria-label="Next egg"]')!;
    expect(next).not.toBeNull();
    tap(next);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('tells the scene when a hatch is a super hatch', async () => {
    render('t', 'sound', null, 2);
    tap(egg('t'));
    await settle(1600);
    expect(scene.hatch).toHaveBeenCalledWith('trex-teal', { superHatch: true });
    expect(voice.log.at(-1)).toContain('Super hatch!');
  });

  it('holds a 3D picture that arrives halfway through a word until the next egg', () => {
    three.on = false;
    render('ship');
    expect(three.holds.at(-1)).toBe(false);
    // Flat for now, with the flat spaces.
    expect(host.querySelectorAll('.egg-space')).toHaveLength(4);
    tap(egg('s'));
    expect(three.holds.at(-1)).toBe(true);
    expect(three.play.fly).not.toHaveBeenCalled();
  });
});

describe('the golden egg in 3D', () => {
  const reward: EggReward = { stars: 7, hatched: 8, golden: { id: 'pterodactyl-purple', isNew: true } };
  const golden = () => host.querySelector<HTMLButtonElement>('button.golden-egg')!;

  it('turns the egg in the nest gold, cracks it on each tap and hatches it on the third', async () => {
    render('sat', 'spell', reward);
    expect(scene.newEgg).toHaveBeenLastCalledWith([], true);
    expect(golden().getAttribute('aria-label')).toBe('Golden egg: tap it 3 more times');
    tap(golden());
    expect(scene.landed).toHaveBeenLastCalledWith(1, 3);
    tap(golden());
    expect(golden().getAttribute('aria-label')).toBe('Golden egg: tap it 1 more time');
    expect(scene.hatch).not.toHaveBeenCalled();
    expect(host.querySelector('button[aria-label="Done"]')).toBeNull();
    tap(golden());
    await settle(0);
    expect(scene.landed).toHaveBeenLastCalledWith(3, 3);
    expect(scene.hatch).toHaveBeenCalledTimes(1);
    expect(scene.hatch).toHaveBeenCalledWith('pterodactyl-purple');
    expect(host.querySelector('button.golden-egg')).toBeNull();
    expect(host.textContent).toContain('You hatched 8 babies!');
    expect(host.textContent).toContain('+7');
    expect(host.querySelector('button[aria-label="Done"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="My babies"]')).not.toBeNull();
    expect(voice.log).toContain('New baby! A baby pterodactyl!');
  });
});
