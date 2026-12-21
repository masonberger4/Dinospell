// @vitest-environment happy-dom
// Intent (the captain's ask, "the game recognizes button presses at any time"):
// every button works while Bip is still talking, and a press cuts his talk short
// instead of being dropped or talked over. Each "while Bip talks" test presses a
// button during a say() that has not ended; the "control" tests press after it
// ends, so the harness itself is not what drops a press.
//
// Bip's voice is replaced by a stand-in whose say() keeps "talking" until the
// test ends it. Like the real say(), a newer say() ends the one before it
// (audio.ts: stopSpeaking pauses the clip, so the older say resolves).
import { act, StrictMode, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Line, Speech } from './lines';
import { L, PRAISE, REACTIONS, startRoundLines } from './lines';
import { blendClip, showLetter } from './content';
import { NINJA_BOSSES } from './battle/ninjaBosses';
import type { Card } from './engine/scheduler';

const voice = vi.hoisted(() => {
  const label = (speech: unknown): string => {
    const lines = (Array.isArray(speech) ? speech : [speech]) as { text: string; pure?: boolean; clip?: string }[];
    return lines.map((l) => (l.pure ? `/${l.clip}/` : l.text)).join(' ');
  };
  const talking: { text: string; end: () => void }[] = [];
  const log: string[] = [];
  return { label, talking, log };
});

vi.mock('./audio', () => {
  const say = vi.fn(
    (speech: unknown) =>
      new Promise<void>((resolve) => {
        // A newer line stops the one playing, as stopSpeaking() does.
        for (const old of voice.talking.splice(0)) {
          voice.log.push(`cut short: ${old.text}`);
          old.end();
        }
        const text = voice.label(speech);
        voice.log.push(`say: ${text}`);
        voice.talking.push({ text, end: resolve });
      }),
  );
  const names = ['zap', 'whoosh', 'roar', 'hit', 'boing', 'shield', 'stomp', 'sparkle', 'chomp', 'pew', 'rocket', 'charge', 'freeze', 'boom', 'pop', 'click', 'spring', 'thunder', 'pip'];
  return {
    say,
    stopSpeaking: vi.fn(),
    beep: { tap: vi.fn(), yes: vi.fn(), oops: vi.fn(), win: vi.fn() },
    sfx: Object.fromEntries(names.map((n) => [n, vi.fn()])),
  };
});
// No WebGL here: the battles take their flat-drawing path, as on a device without it,
// unless a test turns on the stand-in Ninja Bip arena, which counts the arenas built
// and finishes each of its moves at once.
const arena = vi.hoisted(() => ({ webgl: false, built: 0 }));
vi.mock('./components/Bip', () => ({
  Bip: () => null,
  load3d: () => (arena.webgl ? Promise.resolve({ webglOk: () => true }) : Promise.reject(new Error('no webgl in test'))),
}));
vi.mock('./three/ninja', () => ({
  showNinja: () => {
    arena.built++;
    const move = () => Promise.resolve();
    return { setShield() {}, setMood() {}, unmount() {}, botIn: move, bossIn: move, bossAway: move, bossCheer: move, cheer: move, bump: move, throwStar: move };
  },
}));

const { beep } = await import('./audio');
const { MeetSound, SoundHunt, BlendIt } = await import('./components/Activities');
const { BattleShell } = await import('./battle/BattleShell');
const { NinjaShell } = await import('./battle/NinjaShell');
const { VolcanoShell } = await import('./battle/VolcanoShell');
const { startVolcano } = await import('./battle/volcano');
const { OPPONENTS } = await import('./battle/dinoBattle');
const { startBattle } = await import('./battle/battle');
const { startNinja } = await import('./battle/ninja');

const card = (kind: 'sound' | 'read', target: string) =>
  ({ id: `${kind}:${target}`, kind, target, box: 0, dueSession: 0, seen: true }) as unknown as Card;
const introduced = ['s', 'a', 't', 'p'];

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  startRoundLines();
  arena.webgl = false;
  arena.built = 0;
  voice.talking.length = 0;
  voice.log.length = 0;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const settle = () => act(async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
});
const show = async (el: ReactElement) => {
  await act(async () => root.render(el));
  await settle();
};
/** What Bip is saying now. */
const saying = () => voice.talking.map((t) => t.text).join(' | ');
/** Bip finishes the line he is saying. */
const finishLine = async () => {
  await act(async () => voice.talking.shift()?.end());
  await settle();
};
const press = async (b: Element | null | undefined) => {
  expect(b, 'the button is on screen').toBeTruthy();
  await act(async () => (b as HTMLElement).click());
  await settle();
};
const tiles = () => [...host.querySelectorAll('button.tile')];
const tile = (text: string) => tiles().find((b) => b.textContent === text);
const otherTile = (text: string) => tiles().find((b) => b.textContent !== text);
const wrongTiles = (text: string) => tiles().filter((b) => b.textContent !== text);
const label = (s: Speech | Line) => voice.label(s);
/** The boxes of the pick-a-present win screen, by their button names. */
const boxes = () => [...host.querySelectorAll<HTMLButtonElement>('button.present-box')];
/** Tap a box and wait out its slide, shake and lid (about 1.7 s) until the sticker has popped out. */
const openBox = async (n: number) => {
  await press(host.querySelector(`button[aria-label="Present ${n}"]`));
  for (let i = 0; i < 100 && !host.querySelector('.prize-sticker'); i++) await act(async () => new Promise((r) => setTimeout(r, 50)));
  await settle();
};

describe('Sound hunt and Blend it (both battles)', () => {
  it('while Bip talks: a right tap during "Find the letter that says..." counts', async () => {
    await show(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={vi.fn()} />);
    expect(saying()).toBe(label(L.huntPrompt('s')));
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
  });

  it('while Bip talks: a wrong tap during "Find the letter that says..." counts', async () => {
    await show(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={vi.fn()} />);
    expect(saying()).toBe(label(L.huntPrompt('s')));
    await press(otherTile(showLetter('s')));
    expect(beep.oops).toHaveBeenCalled();
  });

  it('while Bip talks: a right tap during "Which word says... sat?" counts', async () => {
    await show(<BlendIt card={card('read', 'sat')} introduced={introduced} onDone={vi.fn()} />);
    expect(saying()).toBe(label(L.blendPrompt('sat')));
    await press(tile('sat'));
    expect(beep.yes).toHaveBeenCalled();
  });

  it('while Bip talks: a right tap during the hint after a wrong tap counts', async () => {
    await show(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={vi.fn()} />);
    await finishLine(); // the prompt ends: the tiles work
    await press(otherTile(showLetter('s')));
    expect(beep.oops).toHaveBeenCalledTimes(1);
    expect(saying()).toBe(label(L.huntHint('s')));
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
  });

  it('while Bip talks: a right tap while Blend it sounds the word out counts', async () => {
    await show(<BlendIt card={card('read', 'sat')} introduced={introduced} onDone={vi.fn()} />);
    await finishLine();
    await press(otherTile('sat'));
    expect(beep.oops).toHaveBeenCalledTimes(1);
    expect(saying()).toBe(label(L.pure('s', blendClip('sat', 's')))); // sounding out, sound by sound
    await press(tile('sat'));
    expect(beep.yes).toHaveBeenCalled();
  });

  it('while Bip talks: tapping the right answer twice answers once', async () => {
    const onDone = vi.fn();
    await show(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={onDone} />);
    await press(tile(showLetter('s')));
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalledTimes(1);
    expect(PRAISE.clean).toContain(saying());
    await finishLine();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('while Bip talks: a second wrong tap replaces the first hint instead of being cut by it', async () => {
    await show(<BlendIt card={card('read', 'sat')} introduced={introduced} onDone={vi.fn()} />);
    const [first, second] = wrongTiles('sat');
    await press(first);
    await press(second);
    expect(beep.oops).toHaveBeenCalledTimes(2);
    // Still on the first sound of the new sound-out: the cut hint did not go on to its next sound.
    expect(saying()).toBe(label(L.pure('s', blendClip('sat', 's'))));
  });

  it('control: a right tap after Bip finishes the prompt counts', async () => {
    await show(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={vi.fn()} />);
    await finishLine();
    expect(saying()).toBe('');
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
  });

  it('control: a wrong tap after Bip finishes the prompt counts', async () => {
    await show(<BlendIt card={card('read', 'sat')} introduced={introduced} onDone={vi.fn()} />);
    await finishLine();
    await press(otherTile('sat'));
    expect(beep.oops).toHaveBeenCalled();
  });
});

describe('Meet the sound', () => {
  it('while Bip talks: the Next arrow is there during the introduction', async () => {
    await show(<MeetSound letter="s" training onNext={vi.fn()} />);
    expect(saying()).toBe(label(L.training()));
    expect(host.querySelector('button.go')).not.toBeNull();
  });

  it('while Bip talks: pressing the letter during the introduction plays its sound to the end', async () => {
    await show(<MeetSound letter="s" onNext={vi.fn()} />);
    expect(saying()).toBe(label(L.meetIntro('s')));
    await press(host.querySelector('button.tile-big'));
    expect(beep.tap).toHaveBeenCalled();
    expect(saying()).toBe(label(L.sound('s')));
  });
});

describe('Dino Battle', () => {
  it('while Bip talks: an answer can be pressed while the opponent says hello', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered={false} onEntered={vi.fn()} card={card('sound', 's')} qKey={0}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    expect(saying()).toBe(label(L.oppIntro(o.name)));
    expect(tiles().length).toBeGreaterThan(0);
  });

  it('while Bip talks: pressing an answer ends the hello, and Bip praises instead', async () => {
    const o = OPPONENTS[0];
    const onEntered = vi.fn();
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered={false} onEntered={onEntered} card={card('sound', 's')} qKey={0}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
    expect(PRAISE.clean).toContain(saying());
    expect(onEntered).toHaveBeenCalledTimes(1);
  });

  // Source: the power meter plan: the third pip's answer is a super move, and Bip says "Super move!" in place of the praise.
  it('the third pip: a right first tap says "Super move!" instead of the praise, and the pips fill from the first', async () => {
    const o = OPPONENTS[0];
    const full = (power: number) =>
      host.querySelector('.power')?.getAttribute('aria-label') === `Power ${power} of 3`;
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered onEntered={vi.fn()} card={card('sound', 's')} qKey={0} power={1}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    expect(full(1)).toBe(true);
    await press(tile(showLetter('s')));
    expect(PRAISE.clean).toContain(saying());
    expect(full(2)).toBe(true);
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered onEntered={vi.fn()} card={card('sound', 't')} qKey={1} power={2}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    voice.log.length = 0;
    await press(tile(showLetter('t')));
    expect(saying()).toContain(label(L.superMove()));
    expect(full(3)).toBe(true);
  });

  it('a wrong tap before the right one leaves the pips and the praise as they are', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered onEntered={vi.fn()} card={card('sound', 's')} qKey={0} power={2}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    await press(otherTile(showLetter('s')));
    await press(tile(showLetter('s')));
    expect(host.querySelector('.power')?.getAttribute('aria-label')).toBe('Power 2 of 3');
    expect(PRAISE.tried).toContain(saying());
  });

  it('control: the question is asked once the hello ends', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} state={startBattle(o)} entered={false} onEntered={vi.fn()} card={card('sound', 's')} qKey={0}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    await finishLine();
    expect(saying()).toBe(label(L.huntPrompt('s')));
  });

  // Intent (the approved Bip lines plan): from the 4th battle against an opponent, one return line
  // takes the place of its introduction and "Battle time!".
  it('from the 4th battle: one return line, then the question', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} beaten={3} state={startBattle(o)} entered={false} onEntered={vi.fn()} card={card('sound', 's')} qKey={0}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    expect(saying()).toBe(label(L.oppBack(o.id, 3)));
    await finishLine();
    expect(saying()).toBe(label(L.huntPrompt('s')));
  });

  it('the 3rd battle still has the full opening', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} beaten={2} state={startBattle(o)} entered={false} onEntered={vi.fn()} card={card('sound', 's')} qKey={0}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    expect(saying()).toBe(label(L.oppIntro(o.name)));
  });

  // Intent (the approved Bip lines plan): a hit that does not win sometimes gets a reaction,
  // said first in the next question's prompt, so a tap cuts it.
  it('a reaction comes first in the next question, in one line with it', async () => {
    const o = OPPONENTS[0];
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const shell = (key: number, target: string) => (
      <BattleShell opponent={o} state={startBattle(o)} entered onEntered={vi.fn()} card={card('sound', target)} qKey={key}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={null} onHome={vi.fn()} onScene={vi.fn()} />
    );
    await show(shell(0, 's'));
    await press(tile(showLetter('s')));
    await finishLine();
    await act(async () => new Promise((r) => setTimeout(r, 700)));
    voice.log.length = 0;
    await show(shell(1, 't'));
    random.mockRestore();
    const said = voice.log[0];
    expect(REACTIONS.rusty.some((r) => said === `say: ${label([{ text: r }, ...[L.huntPrompt('t')].flat()])}`), said).toBe(true);
  });

  it('while Bip talks: Done and My picture are there while Bip says "You beat ..."', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} state={{ ...startBattle(o), opp: 0, won: true }} entered onEntered={vi.fn()} card={null} qKey={9}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={{ stars: 10, sticker: 'none' }} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    expect(saying()).toBe(label(L.victory(o.name)));
    expect(host.querySelector('button[aria-label="Done"]')).not.toBeNull();
  });

  it('while Bip talks: pressing Done during "You beat ..." goes home, and the prize talk does not follow', async () => {
    const o = OPPONENTS[0];
    // As in App, Done swaps the battle for the home screen.
    const home = () => root.render(<div />);
    await show(
      <BattleShell opponent={o} state={{ ...startBattle(o), opp: 0, won: true }} entered onEntered={vi.fn()} card={null} qKey={9}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={{ stars: 10, sticker: 'none' }} onHome={home} onScene={vi.fn()} />,
    );
    await press(host.querySelector('button[aria-label="Done"]'));
    await finishLine();
    expect(saying()).toBe('');
  });

  // Intent (a defect: in `npm run dev` the prize never showed its sticker and stars, while
  // the production build did; now the sticker waits in a box). The dev server runs the app in
  // React's StrictMode (main.tsx), which mounts, unmounts and mounts again on the first render.
  it('in StrictMode, as npm run dev runs it: three boxes show once Bip says "You beat ...", and Bip asks for one', async () => {
    const o = OPPONENTS[0];
    await show(
      <StrictMode>
        <BattleShell opponent={o} state={{ ...startBattle(o), opp: 0, won: true }} entered onEntered={vi.fn()} card={null} qKey={9}
          introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={{ stars: 10, sticker: 'none' }} onHome={vi.fn()} onScene={vi.fn()} />
      </StrictMode>,
    );
    const prize = () => host.querySelector('.prize');
    expect(saying()).toBe(label(L.victory(o.name)));
    expect(prize()?.classList.contains('prize-wait'), 'hidden while the opponent leaves').toBe(true);
    await finishLine();
    expect(prize()?.classList.contains('prize-wait'), 'shown once the opponent has gone').toBe(false);
    expect(saying()).toBe(label(L.pickGift('present')));
    expect(boxes().map((b) => b.getAttribute('aria-label'))).toEqual(['Present 1', 'Present 2', 'Present 3']);
    expect(host.querySelector('.prize-sticker'), 'the sticker waits in its box').toBeNull();
    expect(host.querySelector('.prize-stars')).toBeNull();
  });

  // Intent (the pick-a-present plan: a tap opens a box, the sticker and the stars show, then the
  // lines that followed the sticker before: "You won a sticker!" and the stars line).
  it('a tap on a present cuts Bip short, opens it, shows the sticker and stars, and says the prize lines', async () => {
    const o = OPPONENTS[0];
    await show(
      <BattleShell opponent={o} state={{ ...startBattle(o), opp: 0, won: true }} entered onEntered={vi.fn()} card={null} qKey={9}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={{ stars: 10, sticker: 'none' }} onHome={vi.fn()} onScene={vi.fn()} />,
    );
    await finishLine();
    await openBox(2);
    const { stopSpeaking } = await import('./audio');
    expect(stopSpeaking).toHaveBeenCalled();
    expect(host.querySelector('.prize-sticker')?.textContent).toBe('🎁');
    expect(host.querySelector('.prize-stars')?.textContent).toBe('+10 ⭐');
    expect(saying()).toBe(label(L.prize()));
    await finishLine();
    expect(saying()).toBe(label(L.finish(10)));
  });

  // Intent (the plan: nothing opens by itself; Done keeps the sticker saved at the win).
  it('without a tap the boxes stay shut, and Done still goes home', async () => {
    const o = OPPONENTS[0];
    const onHome = vi.fn();
    await show(
      <BattleShell opponent={o} state={{ ...startBattle(o), opp: 0, won: true }} entered onEntered={vi.fn()} card={null} qKey={9}
        introduced={introduced} onAnswer={vi.fn()} onMiss={vi.fn()} reward={{ stars: 10, sticker: 'none' }} onHome={onHome} onScene={vi.fn()} />,
    );
    await finishLine();
    await finishLine();
    expect(boxes().length).toBe(3);
    expect(host.querySelector('.prize-sticker')).toBeNull();
    await press(host.querySelector('button[aria-label="Done"]'));
    expect(onHome).toHaveBeenCalled();
  });
});

describe('Volcano run', () => {
  const volcanoProps = {
    state: startVolcano(), left: 5, found: [], onEntered: vi.fn(), introduced, onAnswer: vi.fn(), onHome: vi.fn(), onScene: vi.fn(),
  };
  // Bip runs in to the edge (about 0.7 s) before he asks: wait for that, as long as a slow machine takes.
  const arrive = async (until: () => boolean) => {
    for (let i = 0; i < 200 && !until(); i++) await act(async () => new Promise((r) => setTimeout(r, 25)));
  };

  it('while Bip talks: a stone can be tapped during "Let\'s run to the volcano!"', async () => {
    await show(<VolcanoShell {...volcanoProps} entered={false} card={card('sound', 's')} qKey={0} reward={null} />);
    expect(saying()).toBe(label(L.volcanoGo()));
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
    expect(PRAISE.clean).toContain(saying());
  });

  it('while Bip talks: a stone tapped while he asks counts and cuts his question short', async () => {
    await show(<VolcanoShell {...volcanoProps} entered card={card('sound', 's')} qKey={0} reward={null} />);
    await arrive(() => saying() === label(L.huntPrompt('s')));
    expect(saying()).toBe(label(L.huntPrompt('s')));
    await press(tile(showLetter('s')));
    expect(beep.yes).toHaveBeenCalled();
    expect(voice.log).toContain(`cut short: ${label(L.huntPrompt('s'))}`);
    expect(PRAISE.clean).toContain(saying());
  });

  // Source: the power meter plan: Volcano run's third pip is the super jump, and Bip says "Super jump!".
  it('the third pip: a right first tap says "Super jump!" instead of the praise and fills all three pips', async () => {
    await show(<VolcanoShell {...volcanoProps} entered card={card('sound', 's')} qKey={0} power={2} reward={null} />);
    await arrive(() => saying() === label(L.huntPrompt('s')));
    await press(tile(showLetter('s')));
    expect(saying()).toContain(label(L.superJump()));
    expect(host.querySelector('.power')?.getAttribute('aria-label')).toBe('Power 3 of 3');
  });

  // Source: the power meter plan: a first tap after a wrong tap leaves the meter as it is, with the plain praise.
  it('an answer after a wrong tap says the plain praise and leaves the pips', async () => {
    await show(<VolcanoShell {...volcanoProps} entered card={card('sound', 's')} qKey={0} power={2} reward={null} />);
    await arrive(() => saying() === label(L.huntPrompt('s')));
    const wrong = tiles().find((t) => t.textContent !== showLetter('s'));
    if (wrong) await press(wrong);
    await press(tile(showLetter('s')));
    expect(saying()).not.toContain(label(L.superJump()));
    expect(host.querySelector('.power')?.getAttribute('aria-label')).toBe('Power 2 of 3');
  });

  // Intent (the plan's finish: "We made it to the volcano!", then the prize and its treasure line).
  it('the last stream: Bip says "We made it to the volcano!", then the prize shows and names the treasure', async () => {
    const won = { crossed: 10, won: true };
    await show(
      <StrictMode>
        <VolcanoShell {...volcanoProps} state={won} left={0} entered card={null} qKey={9} reward={{ stars: 10, sticker: 'fire gem' }} />
      </StrictMode>,
    );
    await arrive(() => saying() === label(L.volcanoWin()));
    const prize = () => host.querySelector('.prize');
    expect(saying()).toBe(label(L.volcanoWin()));
    expect(prize()?.classList.contains('prize-wait'), 'hidden while Bip reaches the volcano').toBe(true);
    await finishLine();
    expect(prize()?.classList.contains('prize-wait'), 'shown after "We made it"').toBe(false);
    expect(saying()).toBe(label(L.treasure('fire gem')));
  });
});

describe('Ninja Bip', () => {
  const ninjaProps = {
    boss: NINJA_BOSSES[0], place: 'roof' as const, left: 5, onEntered: vi.fn(), introduced, onAnswer: vi.fn(), onMiss: vi.fn(), onHome: vi.fn(), onScene: vi.fn(),
  };

  it('while Bip talks: an answer can be pressed during "Gloom Bots are rolling in!"', async () => {
    await show(<NinjaShell {...ninjaProps} state={startNinja()} entered={false} card={card('sound', 's')} qKey={0} reward={null} />);
    expect(saying()).toBe(label(L.ninjaIntro(NINJA_BOSSES[0])));
    expect(tiles().length).toBeGreaterThan(0);
  });

  // Source: the power meter plan: Ninja Bip's third pip throws a super star, and Bip says "Super star!".
  it('the third pip: a right first tap says "Super star!" instead of the praise', async () => {
    await show(<NinjaShell {...ninjaProps} state={startNinja()} entered card={card('sound', 's')} qKey={0} power={2} reward={null} />);
    await press(tile(showLetter('s')));
    expect(saying()).toContain(label(L.superStar()));
    expect(host.querySelector('.power')?.getAttribute('aria-label')).toBe('Power 3 of 3');
  });

  it('while Bip talks: an answer can be pressed while Captain Grumble flies in', async () => {
    const bots = startNinja();
    await show(<NinjaShell {...ninjaProps} state={bots} entered card={card('sound', 's')} qKey={0} reward={null} />);
    const boss = { ...bots, phase: 'boss' as const, popped: 5, boss: 5, bossMax: 5 };
    await show(<NinjaShell {...ninjaProps} state={boss} entered card={card('sound', 't')} qKey={1} reward={null} />);
    expect(saying()).toBe(label(L.bossIn(NINJA_BOSSES[0])));
    expect(tiles().length).toBeGreaterThan(0);
  });

  // Intent (a bug fix: the question that came with Captain Grumble started under his
  // arrival, was cut by his first line and was asked again after his lines): it is
  // asked once, after his lines.
  it('Captain Grumble arrives: the next question is asked once, after his lines', async () => {
    const grumble = NINJA_BOSSES[0];
    const bots = startNinja();
    await show(<NinjaShell {...ninjaProps} state={bots} entered card={card('sound', 's')} qKey={0} reward={null} />);
    await finishLine();
    voice.log.length = 0;
    const boss = { ...bots, phase: 'boss' as const, popped: 5, boss: 5, bossMax: 5 };
    await show(<NinjaShell {...ninjaProps} state={boss} entered card={card('read', 'sat')} qKey={1} reward={null} />);
    await finishLine();
    await finishLine();
    await finishLine();
    expect(voice.log).toEqual([
      `say: ${label(L.bossIn(grumble))}`,
      `say: ${label(L.bossGo(grumble, 5))}`,
      `say: ${label(L.blendPrompt('sat'))}`,
    ]);
  });

  // Intent (the approved Bip lines plan): from the 4th mission, no "Tap the right answer" and
  // no "Throw your stars"; the four newer bosses say they are back, Captain Grumble's words stay.
  it('from the 4th mission: the newer boss says he is back, and the question follows at once', async () => {
    const stego = NINJA_BOSSES[1];
    const bots = startNinja();
    const props = { ...ninjaProps, boss: stego, beaten: 3 };
    await show(<NinjaShell {...props} state={bots} entered card={card('sound', 's')} qKey={0} reward={null} />);
    await finishLine();
    voice.log.length = 0;
    const boss = { ...bots, phase: 'boss' as const, popped: 5, boss: 5, bossMax: 5 };
    await show(<NinjaShell {...props} state={boss} entered card={card('read', 'sat')} qKey={1} reward={null} />);
    await finishLine();
    await finishLine();
    expect(voice.log).toEqual([`say: ${label(L.bossBack(stego))}`, `say: ${label(L.blendPrompt('sat'))}`]);
  });

  it('from the 4th mission: Captain Grumble still says his own words', async () => {
    const grumble = NINJA_BOSSES[0];
    const bots = startNinja();
    const props = { ...ninjaProps, beaten: 5 };
    await show(<NinjaShell {...props} state={bots} entered card={card('sound', 's')} qKey={0} reward={null} />);
    await finishLine();
    voice.log.length = 0;
    const boss = { ...bots, phase: 'boss' as const, popped: 5, boss: 5, bossMax: 5 };
    await show(<NinjaShell {...props} state={boss} entered card={card('read', 'sat')} qKey={1} reward={null} />);
    await finishLine();
    await finishLine();
    expect(voice.log).toEqual([`say: ${label(L.bossIn(grumble))}`, `say: ${label(L.blendPrompt('sat'))}`]);
  });

  it('while Bip talks: Done and My picture are there while Captain Grumble says "I\'ll be back!"', async () => {
    const won = { ...startNinja(), phase: 'boss' as const, popped: 5, boss: 0, won: true };
    await show(<NinjaShell {...ninjaProps} state={won} entered card={null} qKey={9} reward={{ stars: 10, sticker: 'none' }} />);
    expect(saying()).toBe(label(L.bossBye(NINJA_BOSSES[0])));
    expect(host.querySelector('button[aria-label="Done"]')).not.toBeNull();
  });

  it('while Bip talks: pressing Done during "I\'ll be back!" goes home, and the win talk does not follow', async () => {
    const won = { ...startNinja(), phase: 'boss' as const, popped: 5, boss: 0, won: true };
    // As in App, Done swaps the mission for the home screen.
    const home = () => root.render(<div />);
    await show(<NinjaShell {...ninjaProps} onHome={home} state={won} entered card={null} qKey={9} reward={{ stars: 10, sticker: 'none' }} />);
    await press(host.querySelector('button[aria-label="Done"]'));
    await finishLine();
    expect(beep.win).not.toHaveBeenCalled();
    expect(saying()).toBe('');
  });

  // Intent (a defect: in `npm run dev` the prize never showed its sticker and stars, while
  // the production build did). The dev server runs the app in React's StrictMode
  // (main.tsx), which mounts, unmounts and mounts again on the first render.
  it('in StrictMode, as npm run dev runs it: the sticker and stars show once Captain Grumble has flown off', async () => {
    const won = { ...startNinja(), phase: 'boss' as const, popped: 5, boss: 0, won: true };
    await show(
      <StrictMode>
        <NinjaShell {...ninjaProps} state={won} entered card={null} qKey={9} reward={{ stars: 10, sticker: 'none' }} />
      </StrictMode>,
    );
    const prize = () => host.querySelector('.prize');
    expect(prize()?.classList.contains('prize-wait'), 'hidden while the boss says goodbye').toBe(true);
    await finishLine();
    expect(prize()?.classList.contains('prize-wait'), 'shown once the boss has gone').toBe(false);
    expect(beep.win).toHaveBeenCalledTimes(1);
    expect(saying()).toBe(label(L.pickGift('present')));
    expect(boxes().length).toBe(3);
  });

  // Intent (the pick-a-present plan: after the tap, the boss's win line and the stars line).
  it('a tap on a present opens it, shows the sticker and stars, and says the boss win line then the stars line', async () => {
    const won = { ...startNinja(), phase: 'boss' as const, popped: 5, boss: 0, won: true };
    await show(<NinjaShell {...ninjaProps} state={won} entered card={null} qKey={9} reward={{ stars: 10, sticker: 'none' }} />);
    await finishLine();
    await openBox(3);
    expect(host.querySelector('.prize-sticker')?.textContent).toBe('🎁');
    expect(host.querySelector('.prize-stars')?.textContent).toBe('+10 ⭐');
    expect(saying()).toBe(label(L.ninjaWin(NINJA_BOSSES[0])));
    await finishLine();
    expect(saying()).toBe(label(L.finish(10)));
  });

  // Intent (a defect: in `npm run dev` a mission built its 3D arena twice, and Bip began
  // "Gloom Bots are rolling in!", was cut short and began it again). StrictMode as above.
  const newMission = (
    <StrictMode>
      <NinjaShell {...ninjaProps} state={startNinja()} entered={false} card={card('sound', 's')} qKey={0} reward={null} />
    </StrictMode>
  );

  it('in StrictMode, as npm run dev runs it: the arena is built once and the opening is said once', async () => {
    arena.webgl = true;
    await show(newMission);
    expect(arena.built).toBe(1);
    await finishLine();
    await finishLine();
    expect(voice.log).toEqual([
      `say: ${label(L.ninjaIntro(NINJA_BOSSES[0]))}`,
      `say: ${label(L.ninjaGo())}`,
      `say: ${label(L.huntPrompt('s'))}`,
    ]);
  });

  it('in StrictMode without WebGL: the opening is said once', async () => {
    await show(newMission);
    await finishLine();
    expect(voice.log).toEqual([`say: ${label(L.ninjaIntro(NINJA_BOSSES[0]))}`, `say: ${label(L.huntPrompt('s'))}`]);
  });
});

// Intent (the captain's ask, "it doesn't seem like there is any progression to harder words or it is
// just taking too long"): a right first tap in Blend it counts as clean however slow, while a slow
// right tap in Sound hunt stays a hint.
describe('a right first tap 12 seconds after the prompt', () => {
  const answerAfter12s = async (el: ReactElement, rightText: string) => {
    let t = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => t);
    try {
      await show(el);
      await finishLine();
      t = 12000;
      await press(tile(rightText));
      await finishLine();
    } finally {
      clock.mockRestore();
    }
  };

  it('counts as clean in Blend it', async () => {
    const onDone = vi.fn();
    await answerAfter12s(<BlendIt card={card('read', 'sat')} introduced={introduced} onDone={onDone} />, 'sat');
    expect(onDone).toHaveBeenCalledWith('clean', 0);
  });

  it('still counts as a hint in Sound hunt', async () => {
    const onDone = vi.fn();
    await answerAfter12s(<SoundHunt card={card('sound', 's')} introduced={introduced} onDone={onDone} />, showLetter('s'));
    expect(onDone).toHaveBeenCalledWith('hint', 0);
  });
});
