// @vitest-environment happy-dom
// Source: the lava river plan the owner approved: Bip says a word and each letter is one rock he stands
// on; a wrong rock sinks, he plops in, loses one of 3 hearts and pops back where he stood; with none left
// the river starts over; three rivers, then the volcano and the treasure.
// Bip's voice is a stand-in that records each line and ends at once. Time is stepped by hand.
import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startLava, type LavaState } from '../battle/lava';
import { lavaTurn } from '../battle/turns';
import { ALL_SOUNDS } from '../content';
import { newCard } from '../engine/scheduler';
import { startRound, type Round } from '../engine/session';
import { LavaShell } from './LavaShell';
import { ACT_MS } from './river';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const voice = vi.hoisted(() => ({ log: [] as string[] }));

vi.mock('../audio', () => {
  const quiet = () => new Proxy({} as Record<string, () => void>, { get: () => () => {} });
  return {
    say: (speech: unknown) => {
      voice.log.push(
        ((Array.isArray(speech) ? speech : [speech]) as { text: string; pure?: boolean; clip?: string }[])
          .map((l) => (l.pure ? `/${l.clip}/` : l.text))
          .join(' '),
      );
      return Promise.resolve();
    },
    stopSpeaking: () => {},
    beep: quiet(),
    sfx: quiet(),
  };
});

let root: Root;
let host: HTMLDivElement;
/** What the app would hold: the last state and round. */
let app: { state: LavaState; round: Round };
const introduced = ALL_SOUNDS.map((s) => s.letter);

function Game({ words, from, entered }: { words: string[]; from: LavaState; entered: boolean }) {
  const [round, setRound] = useState(() => {
    const cards = words.map((w) => newCard(w.length === 1 ? 'sound' : 'spell', w));
    return startRound({
      session: 1,
      meet: [],
      queue: cards.map((c) => ({ cardId: c.id, step: 0 })),
      cards: Object.fromEntries(cards.map((c) => [c.id, c])),
    });
  });
  const [state, setState] = useState(from);
  const [qKey, setQKey] = useState(0);
  const latest = useRef(state);
  const update = (s: LavaState) => {
    latest.current = s;
    setState(s);
  };
  app = { state, round };
  return (
    <LavaShell
      state={state}
      onState={update}
      onCross={() => {
        const t = lavaTurn(round, latest.current);
        setRound(t.round);
        update(t.state);
        setQKey((k) => k + 1);
      }}
      card={round.current ? round.plan.cards[round.current.cardId] : null}
      qKey={qKey}
      introduced={introduced}
      entered={entered}
      onEntered={() => {}}
      found={['fire gem']}
      reward={state.won ? { stars: state.stars, sticker: 'fire gem' } : null}
      onHome={() => {}}
      onScene={() => {}}
    />
  );
}

const step = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const start = async (words: string[], from = startLava(), entered = true) => {
  await act(async () => root.render(<Game words={words} from={from} entered={entered} />));
  if (!from.rock) await step(ACT_MS.run + 50);
};

beforeEach(() => {
  vi.useFakeTimers();
  voice.log.length = 0;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const tiles = () => [...host.querySelectorAll<HTMLButtonElement>('button.river-tile')];
const tile = (letter: string) => tiles().find((t) => t.textContent === letter && t.classList.contains('ready'))!;
const tap = (letter: string) => act(async () => tile(letter).click());
const bip = () => host.querySelector<HTMLElement>('.river-bip')!.dataset;
const crossed = () => [...host.querySelectorAll('.river-rock.up')].map((r) => r.textContent).join('');
const hearts = () => host.querySelector('.lava-hud [role=img]')!.getAttribute('aria-label');
const FALL = ACT_MS.hop + ACT_MS.sink + ACT_MS.under + ACT_MS.back + 20;
const HOP = ACT_MS.super + 20;
const hop = async (letter: string) => {
  await tap(letter);
  await step(HOP);
};
const fall = async (letter: string) => {
  await tap(letter);
  await step(FALL);
};
/** The word is read out and Bip is over: long enough for any word here. */
const over = async () => {
  await step(3000);
  await step(1500);
};

describe('crossing one river', () => {
  it('Bip says the word, and each right letter is a rock he stands on before the next one rises', async () => {
    await start(['pig', 'sat', 'ship']);
    expect(voice.log).toEqual([expect.stringMatching(/^Let's spell\.\.\. pig/)]);
    expect(bip()).toMatchObject({ at: '0', act: 'stand' });
    expect(host.querySelectorAll('.river-rock')).toHaveLength(3);
    expect(host.querySelectorAll('.river-rock.next')).toHaveLength(1);
    await tap('p');
    expect(bip()).toMatchObject({ at: '1', act: 'hop' });
    expect(host.querySelectorAll('.river-rock.next')).toHaveLength(0);
    await step(HOP);
    expect(bip()).toMatchObject({ at: '1', act: 'stand' });
    expect(crossed()).toBe('p');
    expect(host.querySelectorAll('.river-rock.next')).toHaveLength(1);
    expect(app.state).toMatchObject({ rock: 1, stars: 1 });
  });

  it('a tap while Bip is in the air does nothing', async () => {
    await start(['pig']);
    await tap('p');
    await tap('i');
    await step(HOP);
    expect(crossed()).toBe('p');
    expect(app.state).toMatchObject({ rock: 1, falls: [] });
  });

  it('the last letter reads the word out, takes Bip to the far bank and brings the next river', async () => {
    await start(['pig', 'sat', 'ship']);
    for (const l of 'pig') await hop(l);
    await over();
    // The third rock with no fall is a super jump, said after the letter's own sound.
    expect(voice.log).toContain('/g/ Super jump!');
    expect(voice.log).toContain('We made it across!');
    expect(app.state).toMatchObject({ rivers: 1, rock: 0, stars: 3 });
    expect(crossed()).toBe('');
    expect(bip()).toMatchObject({ at: '0', act: 'stand' });
    expect(tiles().map((t) => t.textContent)).toEqual(expect.arrayContaining(['s', 'a', 't']));
  });
});

describe('a wrong rock', () => {
  it('sinks under Bip, takes a heart and puts him back where he stood, about 2 seconds later', async () => {
    await start(['pig']);
    await hop('p');
    await tap('g');
    expect(host.querySelector('.river-rock.next')?.textContent).toBe('g');
    await step(ACT_MS.hop + 10);
    expect(bip()).toMatchObject({ at: '2', act: 'sink' });
    expect(hearts()).toBe('Bip has 3 of 3 hearts');
    await step(ACT_MS.sink);
    expect(bip().act).toBe('under');
    expect(hearts()).toBe('Bip has 2 of 3 hearts');
    await step(ACT_MS.under + ACT_MS.back);
    expect(bip()).toMatchObject({ at: '1', act: 'stand' });
    expect(FALL).toBeGreaterThan(1700);
    expect(FALL).toBeLessThan(2300);
    expect(crossed()).toBe('p');
    // The letter belongs to a later rock, so it comes back; then the usual help.
    expect(tile('g')).toBeDefined();
    expect(voice.log.at(-2)).toBe('Splash! That tickles! Hee hee!');
    expect(voice.log.at(-1)).toMatch(/^pig.* Next sound: \/.+\/$/);
  });

  it('a letter that is not in the word stays gone', async () => {
    await start(['pig']);
    const spare = tiles().find((t) => !'pig'.includes(t.textContent!))!.textContent!;
    await fall(spare);
    expect(tile(spare)).toBeUndefined();
  });

  it('the right rock glows after two falls at one rock', async () => {
    await start(['pig']);
    await fall('g');
    expect(host.querySelector('.river-tile.glow')).toBeNull();
    await fall('i');
    expect(host.querySelector('.river-tile.glow')?.textContent).toBe('p');
    expect(voice.log.at(-1)).toBe('This one! Tap it.');
  });

  it('the third fall starts the river over with full hearts, every letter back and each right rock glowing', async () => {
    await start(['pig', 'sat']);
    const spare = tiles().find((t) => !'pig'.includes(t.textContent!))!.textContent!;
    await hop('p');
    await fall(spare);
    await fall('g');
    await tap('g');
    await step(ACT_MS.hop + ACT_MS.sink + 10);
    expect(hearts()).toBe('Bip has 0 of 3 hearts');
    await step(ACT_MS.under + ACT_MS.back);
    expect(hearts()).toBe('Bip has 3 of 3 hearts');
    expect(bip()).toMatchObject({ at: '0', act: 'stand' });
    expect(crossed()).toBe('');
    expect(tile(spare)).toBeDefined();
    expect(voice.log.some((l) => l.includes('Back to the start! We can do it!'))).toBe(true);
    for (const l of 'pig') {
      expect(host.querySelector('.river-tile.glow')?.textContent).toBe(l);
      await hop(l);
    }
    await over();
    expect(app.state).toMatchObject({ rivers: 1, stars: 3 });
    expect(app.round.plan.cards['spell:pig']).toMatchObject({ helped: 1 });
  });
});

describe('the round', () => {
  it('ends at the volcano after the last river, with the treasure', async () => {
    await start(['at', 'pig', 'ship']);
    for (const w of ['at', 'pig', 'ship']) {
      for (const l of w) await hop(l);
      await over();
    }
    expect(app.state).toMatchObject({ rivers: 3, won: true, stars: 9 });
    expect(bip().at).toBe(String('ship'.length + 2));
    expect(crossed()).toBe('ship');
    expect(host.querySelector('.vol-confetti')).not.toBeNull();
    expect(voice.log).toContain('We made it to the volcano!');
    expect(host.querySelector('.prize')?.classList.contains('prize-wait')).toBe(false);
    expect(host.querySelectorAll('.treasure-slots .got')).toHaveLength(1);
  });

  it('coming back in the middle of a river keeps the rock, the letters and the hearts', async () => {
    const saved = { ...startLava(), rock: 2, reached: 2, stars: 2, hearts: 2, falls: [0, 0, 1], meter: { power: 2, supers: 0 } };
    await start(['pig', 'sat'], saved);
    expect(bip()).toMatchObject({ at: '2', act: 'stand' });
    expect(crossed()).toBe('pi');
    expect(hearts()).toBe('Bip has 2 of 3 hearts');
    expect(voice.log).not.toContain("Let's cross the lava! Tap the letters to spell each word, and I'll jump!");
    // One more fall at this rock is its second: it glows.
    await fall(tiles().find((t) => t.textContent !== 'g')!.textContent!);
    expect(host.querySelector('.river-tile.glow')?.textContent).toBe('g');
    await hop('g');
    await over();
    expect(app.state.rivers).toBe(1);
  });

  it('a sound card is a river of one rock', async () => {
    await start(['t']);
    expect(host.querySelectorAll('.river-rock')).toHaveLength(1);
    await hop('t');
    await over();
    expect(app.state).toMatchObject({ rivers: 1, won: true });
  });
});

describe("Bip's opening", () => {
  it('is said once, before the first word', async () => {
    await start(['pig'], startLava(), false);
    expect(voice.log[0]).toBe("Let's cross the lava! Tap the letters to spell each word, and I'll jump!");
    expect(voice.log[1]).toContain("Let's spell...");
    expect(voice.log).toHaveLength(2);
  });
});
