// @vitest-environment happy-dom
// Source: piece 8 of the approved 3D makeover plan (Dino Battle fresh pass). The answer letters
// are 3D objects in the arena; a right one flies into the scene before Bip attacks; the attacks,
// the battle rules, the buttons and Bip's words do not change. And the lesson from Egg hatch:
// a turn started in the flat picture stays flat.
// This test's browser has no WebGL, so the 3D host is a stand-in that records what the game
// asks the arena to do. Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../engine/scheduler';
import { L, startRoundLines } from '../lines';
import { startBattle, type BattleState } from './battle';
import { OPPONENTS, TRAINING_BOT } from './dinoBattle';
import { BattleShell, type Reward } from './BattleShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock('../audio', () => ({
  say: vi.fn((speech: unknown) => {
    voice.log.push(((Array.isArray(speech) ? speech : [speech]) as { text: string }[]).map((l) => l.text).join(' '));
    return Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: new Proxy({}, { get: () => () => {} }),
}));

const three = vi.hoisted(() => {
  /** What the arena was asked to do, in order. */
  const calls: string[] = [];
  let landAttack: (() => void) | null = null;
  const did = (name: string) => (...args: unknown[]) => {
    calls.push(args.length && typeof args[0] !== 'object' ? `${name} ${String(args[0])}` : name);
    return Promise.resolve();
  };
  const power = { userData: { size: 0.5 } };
  const scene = {
    power,
    setMood: () => {},
    setShield: did('setShield'),
    intro: did('intro'),
    charge: did('charge'),
    attack: (move: string) => {
      calls.push(`attack ${move}`);
      return new Promise<void>((done) => (landAttack = done));
    },
    bump: did('bump'),
    defeat: did('defeat'),
    cheer: did('cheer'),
  };
  const fly = vi.fn((tile: Element, to: { object: unknown }) => {
    calls.push(`fly ${tile.textContent}${to.object === power ? ' to Bip' : ''}`);
    return Promise.resolve();
  });
  return { on: true, holds: [] as boolean[], calls, play: { scene, fly, release: vi.fn() }, land: () => landAttack?.() };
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
const onMiss = vi.fn();
const onEntered = vi.fn();
const rusty = OPPONENTS[0];
const card = (kind: 'sound' | 'read', target: string) => ({ id: `${kind}:${target}`, kind, target, box: 0, dueSession: 0, seen: true }) as unknown as Card;
const introduced = ['s', 'a', 't', 'p'];

beforeEach(() => {
  startRoundLines();
  voice.log.length = 0;
  three.on = true;
  three.holds.length = 0;
  three.calls.length = 0;
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

interface Opts {
  entered?: boolean;
  qKey?: number;
  state?: BattleState;
  reward?: Reward | null;
  check?: boolean;
  target?: string;
}
const render = ({ entered = true, qKey = 1, state = startBattle(rusty), reward = null, check = false, target = 's' }: Opts = {}) =>
  act(async () =>
    root.render(
      <BattleShell opponent={check ? TRAINING_BOT : rusty} state={state} entered={entered} onEntered={onEntered} card={card('sound', target)} qKey={qKey} introduced={introduced} onAnswer={onAnswer} onMiss={onMiss} check={check} reward={reward} onHome={() => {}} onScene={() => {}} />,
    ),
  );
const tiles = () => [...host.querySelectorAll<HTMLButtonElement>('.battle-panel button.tile')];
const tile = (letter: string) => tiles().find((b) => b.textContent === letter)!;
const tap = (b: HTMLElement) => act(async () => b.click());
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

describe('Dino Battle with its arena in 3D', () => {
  it('keeps the same answer buttons, in the frame where the 3D letters are seated', async () => {
    await render();
    expect(tiles().length).toBeGreaterThanOrEqual(2);
    expect(tile('s')).toBeDefined();
    expect(host.querySelector('.game-frame.dino .gf-answers button.tile')).not.toBeNull();
    // The flat drawing is the backup only.
    expect(host.querySelector('.arena-flat')).toBeNull();
    expect(host.querySelector('.hud-opp')!.textContent).toContain('Rusty');
  });

  it('brings the opponent in with its opening lines on a fresh battle, and not on the way back into one', async () => {
    await render({ entered: false });
    await settle();
    expect(three.calls).toContain('intro');
    expect(voice.log.join(' | ')).toContain(L.oppIntro('Rusty').text);
    expect(voice.log.join(' | ')).toContain(L.battleGo().text);
    expect(onEntered).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    root = createRoot(host);
    three.calls.length = 0;
    voice.log.length = 0;
    await render({ entered: true });
    await settle();
    expect(three.calls).not.toContain('intro');
    expect(voice.log.join(' | ')).not.toContain(L.oppIntro('Rusty').text);
  });

  it('flies the right answer into Bip, then he takes its power and attacks, and only then is the answer reported', async () => {
    await render();
    await tap(tile('s'));
    await settle();
    const [fly, charge, attack] = [three.calls.indexOf('fly s to Bip'), three.calls.indexOf('charge'), three.calls.findIndex((c) => c.startsWith('attack '))];
    expect(fly).toBeGreaterThanOrEqual(0);
    expect(charge).toBeGreaterThan(fly);
    expect(attack).toBeGreaterThan(charge);
    expect(three.play.fly.mock.calls[0][1]).toMatchObject({ size: 0.5 });
    expect(onAnswer).not.toHaveBeenCalled();
    await act(async () => three.land());
    await settle();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer.mock.calls[0][1]).toBe(0);
  });

  it('lets the opponent bump Bip on a wrong tap, and leaves the wrong answer where it is', async () => {
    await render();
    const wrong = tiles().find((b) => b.textContent !== 's')!;
    await tap(wrong);
    expect(three.calls).toContain('bump false');
    expect(three.play.fly).not.toHaveBeenCalled();
    expect(onMiss).toHaveBeenCalledTimes(1);
    expect(wrong.classList.contains('faded')).toBe(true);
  });

  it('does not bump in the level check', async () => {
    await render({ check: true });
    await tap(tiles().find((b) => b.textContent !== 's')!);
    expect(three.calls.some((c) => c.startsWith('bump'))).toBe(false);
    expect(onMiss).not.toHaveBeenCalled();
  });

  it('holds the picture as it is once a turn has a tap in it, until the next question', async () => {
    three.on = false;
    await render();
    expect(three.holds.at(-1)).toBe(false);
    await tap(tiles().find((b) => b.textContent !== 's')!);
    expect(three.holds.at(-1)).toBe(true);
    await render({ qKey: 2, target: 'a' });
    expect(three.holds.at(-1)).toBe(false);
  });

  it('plays a turn without 3D while the 3D code is still on its way', async () => {
    vi.useFakeTimers();
    try {
      three.on = false;
      await render();
      await tap(tile('s'));
      expect(three.play.fly).not.toHaveBeenCalled();
      await act(async () => void (await vi.advanceTimersByTimeAsync(700)));
      expect(onAnswer).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends the beaten opponent away, then Bip cheers and the prize comes', async () => {
    await render();
    await render({ state: { ...startBattle(rusty), opp: 0, won: true }, reward: { stars: 10, sticker: 'star' } });
    await settle();
    expect(three.calls.indexOf('defeat')).toBeGreaterThanOrEqual(0);
    expect(three.calls.indexOf('cheer')).toBeGreaterThan(three.calls.indexOf('defeat'));
    expect(voice.log.join(' | ')).toContain(L.victory('Rusty').text);
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(tiles()).toHaveLength(0);
  });
});
