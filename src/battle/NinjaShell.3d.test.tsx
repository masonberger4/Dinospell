// @vitest-environment happy-dom
// Source: piece 9 of the approved 3D makeover plan (the fresh pass on Ninja Bip): the answer
// letters are 3D objects in the scene, and the rules, the buttons and Bip's words do not change.
// From PR 97's notes for pieces 6 to 9: a question started flat stays flat (`hold`).
// This test's browser has no WebGL, so the 3D host is a stand-in that records what the game
// asks the scene to do. Bip's voice is a stand-in that records each line and ends at once.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showLetter } from '../content';
import type { Card } from '../engine/scheduler';
import { L, startRoundLines } from '../lines';
import { startNinja } from './ninja';
import { NINJA_BOSSES } from './ninjaBosses';
import { NinjaShell } from './NinjaShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));
const sounds = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock('../audio', () => {
  const names = ['whoosh', 'hit', 'boing', 'shield', 'stomp', 'sparkle', 'charge', 'boom', 'pip'];
  return {
    say: vi.fn((speech: unknown) => {
      voice.log.push(((Array.isArray(speech) ? speech : [speech]) as { text: string }[]).map((l) => l.text).join(' '));
      return Promise.resolve();
    }),
    stopSpeaking: vi.fn(),
    beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
    sfx: Object.fromEntries(names.map((n) => [n, vi.fn(() => void sounds.log.push(n))])),
  };
});

const three = vi.hoisted(() => {
  const move = () => Promise.resolve();
  const scene = {
    hand: { name: "Bip's hand" },
    setMood: vi.fn(),
    setShield: vi.fn(),
    botIn: vi.fn(move),
    throwStar: vi.fn((_team: boolean, _big?: boolean, _caught?: Promise<void>) => Promise.resolve()),
    bump: vi.fn(move),
    bossIn: vi.fn(move),
    bossCheer: vi.fn(move),
    bossAway: vi.fn(move),
    cheer: vi.fn(move),
  };
  const landed = { go: () => {} };
  const fly = vi.fn((_tile: Element, _to: { object: unknown; dur: number }) => new Promise<void>((r) => (landed.go = r)));
  return { mode: 'on' as 'on' | 'wait' | 'off', holds: [] as boolean[], made: [] as unknown[], scene, landed, play: { scene, fly, release: vi.fn() } };
});
vi.mock('../frame/Stage3D', () => ({
  useStage3D: (_load: unknown, opts: { hold?: boolean }) => {
    three.holds.push(!!opts.hold);
    return { mode: three.mode, play: three.mode === 'on' ? three.play : null, stage: three.mode === 'off' ? null : <div className="gf-stage3d" /> };
  },
}));

let root: Root;
let host: HTMLDivElement;
const onAnswer = vi.fn();
const card = (kind: 'sound' | 'read', target: string) => ({ id: `${kind}:${target}`, kind, target, box: 0, dueSession: 0, seen: true }) as unknown as Card;
const props = { boss: NINJA_BOSSES[0], place: 'roof' as const, left: 5, onEntered: vi.fn(), introduced: ['s', 'a', 't', 'p'], onAnswer, onMiss: vi.fn(), onHome: vi.fn(), onScene: vi.fn(), reward: null };

beforeEach(() => {
  startRoundLines();
  voice.log.length = 0;
  sounds.log.length = 0;
  three.mode = 'on';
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

const render = (over: Partial<Parameters<typeof NinjaShell>[0]> = {}) =>
  act(async () => root.render(<NinjaShell {...props} state={startNinja()} entered card={card('sound', 's')} qKey={1} {...over} />));
const tiles = () => [...host.querySelectorAll<HTMLButtonElement>('.gf-answers button.tile')];
const tile = (text: string) => tiles().find((b) => b.textContent === text)!;
const tap = (b: HTMLElement) => act(async () => b.click());
const settle = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const { scene, play } = three;

describe('Ninja Bip with its picture in 3D', () => {
  it('keeps the same answer buttons, in the frame’s answers, for the 3D letters to stand on', async () => {
    await render();
    expect(tiles().length).toBe(3);
    expect(tiles().map((b) => b.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON']);
    expect(tile(showLetter('s'))).toBeDefined();
    // The picture is behind the frame, and the flat drawing is not there.
    expect(host.querySelector('.gf-stage3d')).not.toBeNull();
    expect(host.querySelector('.arena-flat')).toBeNull();
    expect(host.querySelector('.arena')?.classList.contains('arena-3d')).toBe(true);
  });

  it('a new mission opens as before: the opening line, a minion rolls in, then "throw a star"', async () => {
    await render({ entered: false });
    await settle();
    expect(voice.log.slice(0, 2)).toEqual([L.ninjaIntro(NINJA_BOSSES[0]).text, L.ninjaGo().text]);
    expect(scene.botIn).toHaveBeenCalledTimes(1);
    expect(props.onEntered).toHaveBeenCalledTimes(1);
  });

  it('a right answer: its scroll flies from its button to Bip’s hand, and he throws when it lands', async () => {
    await render();
    await settle();
    const right = tile(showLetter('s'));
    await tap(right);
    expect(play.fly).toHaveBeenCalledTimes(1);
    const [flown, to] = play.fly.mock.calls[0];
    expect(flown).toBe(right);
    expect(to.object).toBe(scene.hand);
    expect(to.dur).toBeLessThanOrEqual(0.4);
    // The scene is handed the flight, so the throw waits for the scroll.
    expect(scene.throwStar).toHaveBeenCalledTimes(1);
    expect(scene.throwStar.mock.calls[0][0]).toBe(false);
    expect(scene.throwStar.mock.calls[0][2]).toBeInstanceOf(Promise);
    // The throw's sound comes with the throw, not with the tap.
    expect(sounds.log).not.toContain('whoosh');
    await settle(350);
    expect(sounds.log).toContain('whoosh');
    three.landed.go();
    await settle(700);
    expect(sounds.log).toContain('hit');
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer.mock.calls[0][1]).toBe(0);
  });

  it('a wrong answer flies nowhere: the bump, the faded button and the help are as before', async () => {
    await render();
    await settle();
    const wrong = tiles().find((b) => b.textContent !== showLetter('s'))!;
    await tap(wrong);
    expect(play.fly).not.toHaveBeenCalled();
    expect(scene.bump).toHaveBeenCalledTimes(1);
    expect(props.onMiss).toHaveBeenCalledTimes(1);
    expect(wrong.classList.contains('faded')).toBe(true);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('holds its picture once a question has been tapped, and lets go for the next question', async () => {
    await render();
    await settle();
    expect(three.holds.at(-1)).toBe(false);
    await tap(tiles().find((b) => b.textContent !== showLetter('s'))!);
    expect(three.holds.at(-1)).toBe(true);
    await render({ card: card('sound', 't'), qKey: 2 });
    await settle();
    expect(three.holds.at(-1)).toBe(false);
  });

  it('while the 3D code loads: no flat drawing flashes up, and the buttons are there', async () => {
    three.mode = 'wait';
    await render();
    expect(host.querySelector('.arena-flat')).toBeNull();
    expect(tiles().length).toBe(3);
    expect(scene.botIn).not.toHaveBeenCalled();
  });

  it('a 3D picture that arrives in the middle of a mission puts the minion back on stage', async () => {
    three.mode = 'wait';
    await render();
    three.mode = 'on';
    await render();
    await settle();
    expect(scene.botIn).toHaveBeenCalledTimes(1);
    // The opening is not said again.
    expect(voice.log).not.toContain(L.ninjaIntro(NINJA_BOSSES[0]).text);
  });
});

describe('Ninja Bip without 3D', () => {
  it('shows the flat drawing, and a right answer is as before: no scroll, the throw’s sound at once', async () => {
    three.mode = 'off';
    await render();
    await settle();
    expect(host.querySelector('.arena-flat')).not.toBeNull();
    expect(host.querySelector('.gf-stage3d')).toBeNull();
    expect(host.querySelector('.arena')?.classList.contains('arena-3d')).toBe(false);
    await tap(tile(showLetter('s')));
    expect(play.fly).not.toHaveBeenCalled();
    expect(scene.throwStar).not.toHaveBeenCalled();
    expect(sounds.log).toContain('whoosh');
    await settle(700);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });
});
