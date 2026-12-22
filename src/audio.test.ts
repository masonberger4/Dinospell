// @vitest-environment happy-dom
// Intent (a bug fixed here): pressing Next on Meet the sound while Bip is
// talking stops that introduction for good, so none of its later lines plays
// over the battle's opening. In a real build, Next pressed during "Here is a
// new sound! This letter says:" let the letter sound t play twice over
// "Gloom Bots are rolling in!" in Ninja Bip, and once while Rusty stomped in
// in Dino Battle.
//
// The browser's audio element is replaced by a stand-in that records each clip
// audio.ts starts and plays it until it is paused or the test ends it. The
// voice clip list is the game's own public/voice/manifest.json.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../public/voice/manifest.json';
import { L, lineKey, type Line } from './lines';
import { OPPONENTS } from './battle/dinoBattle';
import { NINJA_BOSSES } from './battle/ninjaBosses';

class StandInAudio {
  static started: StandInAudio[] = [];
  src: string;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  constructor(src: string) {
    this.src = src;
  }
  play() {
    StandInAudio.started.push(this);
    return Promise.resolve();
  }
  pause() {
    this.onpause?.();
  }
}

vi.useFakeTimers();
vi.stubGlobal('Audio', StandInAudio);
vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => manifest }));
const { say, stopSpeaking, gapBetween } = await import('./audio');
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const lineOf: Record<string, string> = Object.fromEntries(Object.entries(manifest as Record<string, string>).map(([k, f]) => [f, k]));
/** What a started clip says: a voice line's text, or "[sound t]" for a letter sound. */
const label = (a: StandInAudio) => {
  const file = a.src.split('/').pop()!.split('?')[0];
  return a.src.includes('/sounds/') ? `[sound ${file.replace('.mp3', '')}]` : lineOf[file];
};
const playing = () => label(StandInAudio.started[StandInAudio.started.length - 1]);
/** The clip playing reaches its end. */
const finishClip = async () => {
  StandInAudio.started[StandInAudio.started.length - 1].onended?.();
  await vi.advanceTimersByTimeAsync(0);
};

const rusty = OPPONENTS.find((o) => o.id === 'rusty')!;
const grumble = NINJA_BOSSES.find((b) => b.id === 'grumble')!;
const intro = L.meetIntro('t') as Line[];

beforeEach(async () => {
  stopSpeaking();
  await vi.runAllTimersAsync();
  StandInAudio.started.length = 0;
});

describe('Next on Meet the sound stops the introduction for good', () => {
  // How long after Next each battle's opening line started in the real build
  // (headless Chromium): Ninja Bip's after 80 ms, Dino Battle's after 2.38 s,
  // while Rusty stomps in.
  const cases = [
    { game: 'Ninja Bip', pressedDuring: 'first line', openingAfterMs: 80, opening: L.ninjaIntro(grumble) },
    { game: 'Dino Battle', pressedDuring: 'first line', openingAfterMs: 2380, opening: L.oppIntro(rusty.name) },
    { game: 'Dino Battle', pressedDuring: 'letter sound', openingAfterMs: 2380, opening: L.oppIntro(rusty.name) },
  ];

  it.each(cases)('$game: Next during the $pressedDuring, opening $openingAfterMs ms later', async ({ pressedDuring, openingAfterMs, opening }) => {
    say(L.meetIntro('t'));
    await vi.advanceTimersByTimeAsync(0);
    expect(playing()).toBe(lineKey(intro[0]));
    if (pressedDuring === 'letter sound') {
      await finishClip();
      await vi.advanceTimersByTimeAsync(450);
      expect(playing()).toBe('[sound t]');
    }
    const before = StandInAudio.started.length;

    stopSpeaking(); // what the Next button does
    await vi.advanceTimersByTimeAsync(openingAfterMs);
    say(opening);
    await vi.advanceTimersByTimeAsync(5000);

    expect(StandInAudio.started.slice(before).map(label)).toEqual([lineKey(opening)]);
  });
});

describe('the wait between two lines', () => {
  // Intent (a bug fixed here): silence inside the clips added to these waits, so "Which word says:" and its
  // word were 0.85 s apart. The clips are now trimmed, and a line that leads into a sound or word runs into it.
  it('is shorter before the sound or word a line leads into than between two sentences', () => {
    const [leadIn, sound] = L.huntPrompt('t') as Line[];
    const [which, word] = L.blendPrompt('pin') as Line[];
    const sentences = gapBetween(L.prize(), L.finish(5));
    expect(gapBetween(leadIn, sound)).toBeLessThan(sentences);
    expect(gapBetween(which, word)).toBeLessThan(sentences);
  });
});
