// @vitest-environment happy-dom
// Source: the captain's ask for Fossil dig (DINO-55's approved plan): Bip asks his usual
// question, "A tap answers only once all three are uncovered; then Bip repeats the sound or
// word and the 8-second clock starts." A buried question takes no answer, and its clock counts
// from the moment the sand is cleared, not from when the question appeared.
//
// Bip's voice and the tones are replaced by stand-ins that record what was called. While
// `spoken.hold` is set a line never ends, as when Bip is still talking.
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showLetter } from '../content';
import type { Card } from '../engine/scheduler';
import { L, type Speech } from '../lines';

const spoken = vi.hoisted(() => ({ log: [] as string[], hold: false }));
vi.mock('../audio', () => ({
  say: vi.fn((speech: unknown) => {
    const lines = (Array.isArray(speech) ? speech : [speech]) as { text: string }[];
    spoken.log.push(lines.map((l) => l.text).join(' '));
    return spoken.hold ? new Promise<void>(() => {}) : Promise.resolve();
  }),
  stopSpeaking: vi.fn(),
  beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
  sfx: {},
}));

const { beep } = await import('../audio');
const { SoundHunt } = await import('../components/Activities');

const card = { id: 'sound:s', kind: 'sound', target: 's', box: 0, dueSession: 0, seen: true } as unknown as Card;
const introduced = ['s', 'a', 't', 'p'];

let host: HTMLDivElement;
let root: Root;
let now = 0;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  spoken.log.length = 0;
  spoken.hold = false;
  now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
const show = async (el: ReactElement) => {
  await act(async () => root.render(el));
  await settle();
};
const tile = (text: string) => [...host.querySelectorAll('button.tile')].find((b) => b.textContent === text) as HTMLElement;
const press = async (b: HTMLElement) => {
  await act(async () => b.click());
  await settle();
};
const dig = (buried: boolean, onDone = vi.fn()) => (
  <SoundHunt card={card} introduced={introduced} onDone={onDone} muted={false} buried={buried} battle={{ onMood: vi.fn(), onMiss: vi.fn(), onRight: vi.fn() }} />
);

const text = (l: Speech) => [l].flat().map((x) => x.text).join(' ');
const wrongTile = () => [...host.querySelectorAll('button.tile')].find((b) => b.textContent !== showLetter('s')) as HTMLElement;

describe('a buried question', () => {
  it('Bip asks as usual while the sand is on, and a tap answers nothing', async () => {
    const onDone = vi.fn();
    await show(dig(true, onDone));
    expect(spoken.log).toEqual([text(L.huntPrompt('s'))]);
    await press(tile(showLetter('s')));
    await press(wrongTile());
    expect(beep.yes).not.toHaveBeenCalled();
    expect(beep.oops).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('once the sand is clear Bip says the sound again and a right tap answers', async () => {
    const onDone = vi.fn();
    await show(dig(true, onDone));
    await show(dig(false, onDone));
    expect(spoken.log).toEqual([text(L.huntPrompt('s')), text(L.sound('s'))]);
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith('clean', 0);
  });

  it('the 8-second mark counts from when the sand cleared: a long brushing is not slow', async () => {
    const onDone = vi.fn();
    spoken.hold = true; // Bip is still talking when the child taps
    await show(dig(true, onDone));
    now += 40_000; // brushing took 40 seconds
    await show(dig(false, onDone));
    now += 2_000;
    spoken.hold = false;
    await press(tile(showLetter('s')));
    expect(onDone).toHaveBeenCalledWith('clean', 0);
  });

  it('control: a right tap more than 8 seconds after the sand cleared is slow, so a hint', async () => {
    const onDone = vi.fn();
    spoken.hold = true;
    await show(dig(true, onDone));
    await show(dig(false, onDone));
    now += 9_000;
    spoken.hold = false;
    await press(tile(showLetter('s')));
    expect(onDone).toHaveBeenCalledWith('hint', 0);
  });
});
