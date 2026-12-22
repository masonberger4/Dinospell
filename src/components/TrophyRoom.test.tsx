// @vitest-environment happy-dom
// Intent (a bug fixed here): everything Bip says in the Trophy room plays in his recorded voice, as on every
// other screen, never in the browser's speech voice. Every tile is tapped in a new save (tiles locked or
// waiting) and in a save with everything found, through the game's real say() and its own
// public/voice/manifest.json. The browser's audio element and speech, the beeps and the 3D Bip are stand-ins.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../public/voice/manifest.json';
import { emptyProgress, type Progress } from '../engine/session';
import { OPPONENTS, DINO_PLACES } from '../battle/dinoBattle';
import { NINJA_BOSSES, NINJA_PLACES } from '../battle/ninjaBosses';
import { TREASURES } from '../battle/volcano';
import { TROPHY_COUNT } from '../engine/road';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What Bip was heard saying, in order: each clip started, and each line handed to the browser's speech. */
const heard = vi.hoisted(() => [] as string[]);

class StandInAudio {
  src: string;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  constructor(src: string) {
    this.src = src;
  }
  play() {
    heard.push(clipLine(this.src));
    return Promise.resolve();
  }
  pause() {
    this.onpause?.();
  }
}

vi.stubGlobal('Audio', StandInAudio);
vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => manifest }));
vi.stubGlobal('SpeechSynthesisUtterance', class {
  text: string;
  constructor(text: string) {
    this.text = text;
  }
});
vi.stubGlobal('speechSynthesis', {
  getVoices: () => [],
  speak: (u: { text: string }) => heard.push(`browser voice: ${u.text}`),
  cancel: () => {},
});
vi.mock('./Bip', () => ({ Bip: () => null, load3d: () => Promise.reject(new Error('no 3D here')) }));
// Tap beeps need Web Audio, which happy-dom has not got; Bip's voice is the real one.
vi.mock('../audio', async (real) => {
  const silent = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => {}) });
  return { ...(await real<typeof import('../audio')>()), beep: silent, sfx: silent };
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const { TrophyRoom } = await import('./TrophyRoom');

const lineOf: Record<string, string> = Object.fromEntries(Object.entries(manifest as Record<string, string>).map(([k, f]) => [f, k]));
/** A started clip as the line it says. */
const clipLine = (src: string) => lineOf[src.split('/').pop()!.split('?')[0]] ?? `unknown clip ${src}`;

/** A save that has found everything: every trophy, every character beaten, every treasure. */
function everythingFound(): Progress {
  return {
    ...emptyProgress(),
    sessions: 60,
    trophies: TROPHY_COUNT,
    revealed: 10,
    battles: { wins: 14, beaten: { rusty: 4, clank: 3, zippy: 2, puff: 2, glimmer: 2, boomer: 1 }, bosses: ['boomer'] },
    ninja: { wins: 10, beaten: { grumble: 3, stego: 2, swoop: 2, chomp: 2, bonk: 1 } },
    volcano: { runs: 6, found: ['smiley volcano', 'fire gem', 'lava rock buddy', 'flame boots', 'golden footprint'] },
  };
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  heard.length = 0;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

/** Open the room, tap every tile that speaks, and give what the bubble showed and what was heard, in order. */
async function tapEveryTile(save: Progress) {
  await act(async () => root.render(<TrophyRoom progress={save} onNursery={() => {}} onMuseum={() => {}} />));
  await settle();
  const shown = [host.querySelector('.room-bubble')!.textContent];
  const tiles = [...host.querySelectorAll<HTMLButtonElement>('.room-cup, .room-tile')].filter(
    (b) => !['My babies', 'Museum'].includes(b.getAttribute('aria-label')!),
  );
  for (const tile of tiles) {
    act(() => tile.click());
    await settle();
    shown.push(host.querySelector('.room-bubble')!.textContent);
  }
  return { shown, tiles: tiles.length };
}

const roomTiles = TROPHY_COUNT + OPPONENTS.length + NINJA_BOSSES.length + DINO_PLACES.length + NINJA_PLACES.length + TREASURES.length;

describe('the trophy room speaks in Bip’s recorded voice', () => {
  it('in a new save, where tiles are locked or waiting', async () => {
    const r = await tapEveryTile(emptyProgress());
    expect(r.tiles).toBe(roomTiles);
    expect(heard).toEqual(r.shown);
  });

  it('in a save that has found everything', async () => {
    const r = await tapEveryTile(everythingFound());
    expect(r.tiles).toBe(roomTiles);
    expect(r.shown).toContain('Big Boss Boomer! You beat Big Boss Boomer!');
    expect(heard).toEqual(r.shown);
  });
});
