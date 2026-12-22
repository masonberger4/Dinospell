// @vitest-environment happy-dom
// Source: piece 6 of the approved 3D makeover plan (Letter train in 3D). The answer letters are
// on 3D crates; a right crate lands on its car; when the word is done the train steams away as
// the show; the rules, the buttons and Bip's words do not change.
// This test's browser has no WebGL, so the 3D host is a stand-in that records what the game
// asks the scene to do. Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from '../engine/scheduler';
import { ALL_SOUNDS } from '../content';
import { TrainShell, type TrainReward } from './TrainShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock('../audio', () => ({
  say: vi.fn((speech: unknown) => {
    voice.log.push(((Array.isArray(speech) ? speech : [speech]) as { text: string }[]).map((l) => l.text).join(' '));
    return Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: { clank: vi.fn(), chug: vi.fn(), whistle: vi.fn(), sparkle: vi.fn(), spring: vi.fn(), pop: vi.fn(), pip: vi.fn(), charge: vi.fn() },
}));

const three = vi.hoisted(() => {
  const slots = Array.from({ length: 8 }, (_, i) => ({ userData: { size: 1.2, room: 1.2 }, i }));
  const scene = {
    newTrain: vi.fn(),
    slot: vi.fn((i: number) => slots[i]),
    setFilled: vi.fn(),
    landed: vi.fn(),
    setLit: vi.fn(),
    setMood: vi.fn(),
    setGold: vi.fn(),
    leave: vi.fn((): Promise<string> => Promise.resolve('played')),
    station: vi.fn(),
  };
  return { on: true, holds: [] as boolean[], slots, play: { scene, fly: vi.fn(() => Promise.resolve()), release: vi.fn() } };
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
const introduced = ALL_SOUNDS.map((s) => s.letter);

beforeEach(() => {
  voice.log.length = 0;
  three.on = true;
  three.holds.length = 0;
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (target: string, kind: 'spell' | 'sound' = 'spell', reward: TrainReward | null = null, power = 0) =>
  act(() =>
    root.render(
      <TrainShell card={newCard(kind, target)} qKey={1} introduced={introduced} asked={0} total={10} power={power} entered onEntered={() => {}} onAnswer={onAnswer} reward={reward} onHome={() => {}} onScene={() => {}} />,
    ),
  );
const crates = () => [...host.querySelectorAll<HTMLButtonElement>('button.crate')];
const crate = (letter: string) => crates().find((c) => c.textContent === letter && !c.classList.contains('faded'))!;
const tap = (b: HTMLElement) => act(() => b.click());
const settle = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const { scene } = three.play;

describe('Letter train with its picture in 3D', () => {
  it('asks the scene for a new train with a car for each letter, and letters that go together marked', () => {
    render('ship');
    expect(scene.newTrain).toHaveBeenCalledTimes(1);
    const cars = scene.newTrain.mock.calls[0][0] as { wide: number; group?: number }[];
    expect(cars).toHaveLength(4);
    // s and h are one sound: their cars share a color, and i and p have none.
    expect(cars[0].group).toBeDefined();
    expect(cars[1].group).toBe(cars[0].group);
    expect(cars[2].group).toBeUndefined();
    expect(cars[3].group).toBeUndefined();
    expect(scene.setFilled).toHaveBeenLastCalledWith(0);
  });

  it('gives a letter team one long car', () => {
    render('sing');
    const cars = scene.newTrain.mock.calls[0][0] as { wide: number }[];
    // s, then ing as one piece.
    expect(cars).toHaveLength(2);
    expect(cars[1].wide).toBeGreaterThan(cars[0].wide);
  });

  it('gives a sound card a one-car train', () => {
    render('igh', 'sound');
    const cars = scene.newTrain.mock.calls[0][0] as { wide: number }[];
    expect(cars).toHaveLength(1);
    expect(cars[0].wide).toBeGreaterThan(1);
  });

  it('keeps the same answer buttons, and draws no flat train over the 3D one', () => {
    render('ship');
    expect(crates()).toHaveLength(5);
    expect(host.querySelector('.track')).toBeNull();
    expect(host.querySelector('.flatcar')).toBeNull();
    expect(host.querySelector('.engine')).toBeNull();
    expect(host.querySelector('.rails')).toBeNull();
    expect(host.querySelector('.train-scene.train-3d')).not.toBeNull();
    // The power meter and the stop map are still on the page.
    expect(host.querySelector('.train-power .power')?.getAttribute('aria-label')).toBe('Power 0 of 3');
    expect(host.querySelector('.train-map')?.getAttribute('aria-label')).toBe('Stop 1 of 10');
    expect(host.querySelector('button[aria-label="Hear the word again"]')).not.toBeNull();
  });

  it('sends a right crate flying to its car in the same tap, and it stays there', async () => {
    render('ship');
    const s = crate('s');
    tap(s);
    expect(three.play.fly).toHaveBeenCalledTimes(1);
    expect(three.play.fly).toHaveBeenCalledWith(s, { object: three.slots[0], size: 1.2, keep: true });
    expect(scene.setFilled).toHaveBeenLastCalledWith(1);
    await settle(0);
    // It has landed: its car dips.
    expect(scene.landed).toHaveBeenLastCalledWith(0);
    tap(crate('h'));
    expect(three.play.fly).toHaveBeenLastCalledWith(expect.anything(), { object: three.slots[1], size: 1.2, keep: true });
  });

  it('lands a wide crate no wider than its car', () => {
    render('sing');
    tap(crate('s'));
    const ing = crate('ing');
    // A button twice as wide as it is tall, on a car with room for 1.2.
    ing.getBoundingClientRect = () => ({ width: 120, height: 60 }) as DOMRect;
    tap(ing);
    expect(three.play.fly).toHaveBeenLastCalledWith(ing, { object: three.slots[1], size: 0.6, keep: true });
  });

  it('sends a wrong crate nowhere: it fades or bounces as in the flat game', async () => {
    render('ship');
    const wrong = crates().find((c) => !'ship'.includes(c.textContent!))!;
    tap(wrong);
    tap(crate('p'));
    await settle(0);
    expect(three.play.fly).not.toHaveBeenCalled();
    expect(scene.landed).not.toHaveBeenCalled();
    expect(wrong.classList.contains('faded')).toBe(true);
    expect(crate('s').classList.contains('glow')).toBe(true);
  });

  it('lights the cars as the word is read out, then the train pulls away and the answer is given', async () => {
    render('ship');
    for (const l of 'ship') tap(crate(l));
    expect(scene.leave).not.toHaveBeenCalled();
    await settle(600);
    // Bip's stand-in voice takes no time, so only the s of sh, which waits for its h, is seen lit.
    expect(scene.setLit).toHaveBeenCalledWith(0);
    expect(scene.setLit).toHaveBeenLastCalledWith(-1);
    expect(scene.leave).toHaveBeenCalledTimes(1);
    expect(scene.setGold).not.toHaveBeenCalledWith(true);
    // The crates ride away on the cars: they are not taken off before the train goes.
    expect(three.play.release).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
    await settle(1600);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
    expect(voice.log.at(-1)).toContain('ship');
  });

  it('waits for the show to end before the next train, however long the flat game would wait', async () => {
    let end = (_how: string) => {};
    scene.leave.mockReturnValueOnce(new Promise<string>((r) => (end = r)));
    render('t', 'sound');
    tap(crate('t'));
    await settle(2400);
    expect(scene.leave).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
    end('skipped');
    await settle(0);
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('turns the train gold for a super train', async () => {
    render('t', 'sound', null, 2);
    tap(crate('t'));
    await settle(700);
    expect(scene.setGold).toHaveBeenLastCalledWith(true);
    expect(voice.log).toContain('Super train!');
    expect(scene.setGold.mock.invocationCallOrder.at(-1)).toBeLessThan(scene.leave.mock.invocationCallOrder[0]);
  });

  it('holds a 3D picture that arrives halfway through a word until the next train', () => {
    three.on = false;
    render('ship');
    expect(three.holds.at(-1)).toBe(false);
    // Flat for now, with the flat cars.
    expect(host.querySelectorAll('.flatcar')).toHaveLength(4);
    tap(crate('s'));
    expect(three.holds.at(-1)).toBe(true);
    expect(three.play.fly).not.toHaveBeenCalled();
  });

  it('brings the engine alone to the last stop when the round is over', async () => {
    render('sat', 'spell', { stars: 10, sticker: 'star' });
    await settle(0);
    expect(scene.station).toHaveBeenCalled();
    expect(scene.newTrain).not.toHaveBeenCalled();
    expect(host.querySelector('.prize')).not.toBeNull();
  });
});
