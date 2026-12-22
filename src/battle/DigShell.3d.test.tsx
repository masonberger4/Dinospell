// @vitest-environment happy-dom
// Source: piece 7 of the approved 3D makeover plan (Fossil dig in 3D). The answer letters are on
// 3D sand blocks; bones lock into the skeleton with dust as the show; brushing sand with a
// finger stays as it is; the rules, the buttons and Bip's words do not change.
// This test's browser has no WebGL, so the 3D host is a stand-in that records what the game
// asks the scene to do. Bip's voice is a stand-in that records each line and ends at once.
// Its tiles have no size, so one touch anywhere on the sand brushes all three clear.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCard } from '../engine/scheduler';
import { showLetter } from '../content';
import { L, startRoundLines } from '../lines';
import { BONES, FOSSILS, type DigState } from './dig';
import { DigShell } from './DigShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));
vi.mock('../audio', () => ({
  say: vi.fn((speech: unknown) => {
    voice.log.push(((Array.isArray(speech) ? speech : [speech]) as { text: string }[]).map((l) => l.text).join(' '));
    return Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: { tink: vi.fn(), brush: vi.fn(), whoosh: vi.fn(), crumble: vi.fn(), roar: vi.fn(), sparkle: vi.fn(), pip: vi.fn() },
}));

const three = vi.hoisted(() => {
  const aim = { userData: { size: 0.8 } };
  const scene = {
    setFossil: vi.fn(),
    target: vi.fn(() => aim),
    thump: vi.fn(),
    setBones: vi.fn(() => Promise.resolve('played')),
    setMood: vi.fn(),
    setShine: vi.fn(),
    celebrate: vi.fn(() => Promise.resolve('played')),
    finished: vi.fn(),
  };
  return { on: true, holds: [] as boolean[], aim, play: { scene, fly: vi.fn(() => Promise.resolve()), release: vi.fn() } };
});
vi.mock('../frame/Stage3D', () => ({
  useStage3D: (_load: unknown, opts: { hold?: boolean }) => {
    three.holds.push(!!opts.hold);
    return three.on ? { mode: 'on', play: three.play, stage: <div className="gf-stage3d" /> } : { mode: 'wait', play: null, stage: <div className="gf-stage3d" /> };
  },
}));

/** A stand-in for the sand's 2D canvas: every call does nothing. */
const pen: unknown = new Proxy(() => pen, { get: () => pen, set: () => true, apply: () => pen });

let root: Root;
let host: HTMLDivElement;
const onAnswer = vi.fn();
const introduced = ['s', 'a', 't', 'p', 'i', 'n'];
const trex = FOSSILS[0];
const { scene } = three.play;

beforeEach(() => {
  startRoundLines();
  voice.log.length = 0;
  three.on = true;
  three.holds.length = 0;
  vi.clearAllMocks();
  // Only the sand gets a canvas to draw on; the frame's own text ruler goes without, as in every other test.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return (this.classList.contains('sand') ? pen : null) as never;
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const render = (state: DigState, o: { qKey?: number; reward?: { stars: number; sticker: string } | null; gold?: boolean; power?: number } = {}) =>
  act(() =>
    root.render(
      <DigShell fossil={trex} gold={!!o.gold} state={state} entered onEntered={() => {}} card={newCard('sound', 's')} qKey={o.qKey ?? 1} introduced={introduced} onAnswer={onAnswer} power={o.power ?? 0} reward={o.reward ?? null} onHome={() => {}} onMuseum={() => {}} />,
    ),
  );
const tiles = () => [...host.querySelectorAll<HTMLButtonElement>('.battle-panel button.tile')];
const tile = (letter: string) => tiles().find((b) => b.textContent === showLetter(letter))!;
const settle = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
/** One touch on the sand, and long enough after it that the next tap is an answer. */
const brush = async () => {
  await act(async () => void host.querySelector('.sandbox')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 })));
  await act(async () => void window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true })));
  await settle(380);
};
const tap = async (b: HTMLElement) => {
  await act(async () => b.click());
  await settle(20);
};

describe('Fossil dig with its picture in 3D', () => {
  it('shows the dig as it stands when the picture arrives, with the count and the meter on the page', async () => {
    await render({ bones: 4, won: false });
    expect(scene.setFossil).toHaveBeenCalledWith('trex', 4);
    expect(scene.setBones).not.toHaveBeenCalled();
    // The flat wall and the flat Bip are not drawn as well.
    expect(host.querySelector('.dig-wall')).toBeNull();
    expect(host.querySelector('.dig-bip')).toBeNull();
    expect(host.querySelector('.dig-count')?.textContent).toContain(`4/${BONES}`);
    expect(host.querySelector('.dig-meter3d .power')).not.toBeNull();
    expect(host.querySelector('[role=img]')?.getAttribute('aria-label')).toBe(`T. rex skeleton: 4 of ${BONES} bones`);
  });

  it('keeps the sand: a buried tile answers nothing, and brushing uncovers the same three buttons', async () => {
    await render({ bones: 0, won: false });
    expect(tiles()).toHaveLength(3);
    expect(host.querySelector('.sandbox.buried canvas.sand')).not.toBeNull();
    await tap(tile('s'));
    expect(three.play.fly).not.toHaveBeenCalled();
    await brush();
    expect(host.querySelector('.sandbox.buried')).toBeNull();
    expect(tiles()).toHaveLength(3);
  });

  it('sends a right block from its button to the wall, where it thumps, and reports the answer as ever', async () => {
    await render({ bones: 0, won: false });
    await brush();
    const right = tile('s');
    await tap(right);
    expect(three.play.fly).toHaveBeenCalledTimes(1);
    const [el, to] = three.play.fly.mock.calls[0] as unknown as [Element, { object: unknown; size: number; keep?: boolean }];
    expect(el).toBe(right);
    expect(to.object).toBe(three.aim);
    expect(to.size).toBe(0.8);
    // It breaks on the wall: it does not stay there.
    expect(to.keep).toBeFalsy();
    expect(scene.thump).toHaveBeenCalledWith({ super: false });
    expect(onAnswer).toHaveBeenCalledWith('clean', 0);
  });

  it('a wrong tap sends nothing to the wall', async () => {
    await render({ bones: 0, won: false });
    await brush();
    await tap(tiles().find((b) => b.textContent !== showLetter('s'))!);
    expect(three.play.fly).not.toHaveBeenCalled();
    expect(scene.thump).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('locks the new bones into the wall when the game has counted them', async () => {
    await render({ bones: 2, won: false });
    await render({ bones: 5, won: false }, { qKey: 2 });
    expect(scene.setBones).toHaveBeenCalledTimes(1);
    expect(scene.setBones).toHaveBeenCalledWith(5);
    // The same count again is no new show.
    await render({ bones: 5, won: false }, { qKey: 3 });
    expect(scene.setBones).toHaveBeenCalledTimes(1);
  });

  it('makes the third first-try answer in a row a super dig: the wall shines and the thump is a super one', async () => {
    await render({ bones: 0, won: false }, { power: 2 });
    await brush();
    await tap(tile('s'));
    expect(scene.thump).toHaveBeenCalledWith({ super: true });
    expect(scene.setShine).toHaveBeenLastCalledWith(true);
    expect(voice.log).toContain(L.superDig().text);
  });

  it('does not change the picture under a finger: a question that is touched holds 3D back until the next one', async () => {
    three.on = false;
    await render({ bones: 0, won: false });
    expect(three.holds.at(-1)).toBe(false);
    // Without the picture the flat wall and Bip are drawn.
    expect(host.querySelector('.dig-wall')).not.toBeNull();
    await brush();
    expect(three.holds.at(-1)).toBe(true);
    await render({ bones: 1, won: false }, { qKey: 2 });
    expect(three.holds.at(-1)).toBe(false);
  });

  it('ends with the skeleton\'s show in the picture and the prize where the answers were', async () => {
    await render({ bones: BONES, won: true }, { reward: { stars: 12, sticker: 'trex' }, gold: true });
    await settle(30);
    expect(scene.celebrate).toHaveBeenCalledWith(true);
    expect(voice.log).toContain(L.digReveal().text);
    expect(voice.log).toContain(L.digGold(trex).text);
    const prize = host.querySelector('.gf-answers[role=dialog]')!;
    expect(prize.getAttribute('aria-label')).toBe('You found a skeleton');
    expect(prize.querySelector('.prize-name')?.textContent).toBe('Golden T. rex');
    expect(prize.querySelector('.prize-stars')?.textContent).toBe('+12 ⭐');
    expect(prize.querySelector('[aria-label=Done]')).not.toBeNull();
    expect(prize.querySelector('[aria-label=Museum]')).not.toBeNull();
    // The flat prize, which would cover the picture, is not shown as well.
    expect(host.querySelector('.prize')).toBeNull();
  });

  it('an ending that began flat stays flat, with the flat prize', async () => {
    three.on = false;
    await render({ bones: BONES, won: true }, { reward: { stars: 10, sticker: 'trex' } });
    await settle(30);
    expect(three.holds.at(-1)).toBe(true);
    expect(scene.celebrate).not.toHaveBeenCalled();
    expect(host.querySelector('.prize[role=dialog] .prize-name')?.textContent).toBe('T. rex');
    expect(voice.log).toContain(L.digFound(trex).text);
  });
});
