// @vitest-environment happy-dom
// Source: piece 2 of the approved 3D makeover plan. The host mounts a scene in the frame and
// falls back to the flat game when 3D is missing; the tests keep finding the answers the way
// they do today. This test's browser has no WebGL, so the real host always ends up flat; the
// 3D path is checked with a stand-in for the host.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameAnswers, FrameScene, GameFrame } from './GameFrame';
import { useStage3D, type Mode3D } from './Stage3D';
import type { PlayScene } from '../three/playHost';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const host = vi.hoisted(() => ({ ok: false, mounted: [] as { el: HTMLElement; unmount: ReturnType<typeof vi.fn> }[] }));
vi.mock('../three/playHost', () => ({
  webglOk: () => host.ok,
  mountPlay: (el: HTMLElement) => {
    const play = { el, unmount: vi.fn() };
    host.mounted.push(play);
    return play;
  },
}));

const make = () => ({}) as PlayScene;
let seen: Mode3D[] = [];

function Game({ load, off, hold, onPick }: { load: () => Promise<typeof make>; off?: boolean; hold?: boolean; onPick: (l: string) => void }) {
  const s3 = useStage3D(load, { off, hold });
  seen.push(s3.mode);
  return (
    <GameFrame>
      {s3.stage}
      <FrameScene>{s3.mode !== 'on' && <div className="flat-picture" />}</FrameScene>
      <FrameAnswers>
        <div className="choices">
          {['s', 'sh', 'ing'].map((l) => (
            <button key={l} className="tile" onClick={() => onPick(l)}>
              {l}
            </button>
          ))}
        </div>
      </FrameAnswers>
    </GameFrame>
  );
}

let root: Root;
let box: HTMLDivElement;
const onPick = vi.fn();
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const tiles = () => [...box.querySelectorAll<HTMLButtonElement>('.gf-answers button.tile')];

beforeEach(() => {
  seen = [];
  host.ok = false;
  host.mounted.length = 0;
  onPick.mockClear();
  box = document.createElement('div');
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

describe('useStage3D', () => {
  it('plays flat where there is no 3D, with the same answer buttons as ever', async () => {
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} onPick={onPick} />));
    expect(seen[0]).toBe('wait');
    // The flat picture shows while the 3D code loads.
    expect(box.querySelector('.flat-picture')).toBeTruthy();
    await settle();
    expect(seen.at(-1)).toBe('off');
    expect(box.querySelector('.gf-stage3d')).toBeNull();
    expect(box.querySelector('.flat-picture')).toBeTruthy();
    expect(host.mounted).toHaveLength(0);
    expect(tiles().map((t) => t.textContent)).toEqual(['s', 'sh', 'ing']);
    act(() => tiles()[1].click());
    expect(onPick).toHaveBeenCalledWith('sh');
  });

  it('plays flat when the 3D code cannot be loaded', async () => {
    host.ok = true;
    await act(async () => root.render(<Game load={() => Promise.reject(new Error('offline'))} onPick={onPick} />));
    await settle();
    expect(seen.at(-1)).toBe('off');
    expect(box.querySelector('.flat-picture')).toBeTruthy();
    expect(host.mounted).toHaveLength(0);
  });

  it('plays flat when the game asks for flat, without loading anything', async () => {
    host.ok = true;
    const load = vi.fn(() => Promise.resolve(make));
    await act(async () => root.render(<Game load={load} off onPick={onPick} />));
    await settle();
    expect(seen).toEqual(expect.arrayContaining(['off']));
    expect(seen).not.toContain('on');
    expect(load).not.toHaveBeenCalled();
    expect(box.querySelector('.gf-stage3d')).toBeNull();
  });

  it('with 3D, puts the picture inside the frame, before the scene, and keeps the buttons', async () => {
    host.ok = true;
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} onPick={onPick} />));
    await settle();
    expect(seen.at(-1)).toBe('on');
    expect(host.mounted).toHaveLength(1);
    const stage = box.querySelector('.game-frame > .gf-stage3d')!;
    expect(host.mounted[0].el).toBe(stage);
    // The picture is not for a screen reader: the buttons are.
    expect(stage.getAttribute('aria-hidden')).toBe('true');
    expect(stage.nextElementSibling?.classList.contains('gf-scene')).toBe(true);
    expect(box.querySelector('.flat-picture')).toBeNull();
    // The same real buttons, found and tapped the same way.
    expect(tiles().map((t) => t.textContent)).toEqual(['s', 'sh', 'ing']);
    act(() => tiles()[2].click());
    expect(onPick).toHaveBeenCalledWith('ing');
  });

  it('waits to show a picture while the game holds it, and keeps one that is already showing', async () => {
    host.ok = true;
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} hold onPick={onPick} />));
    await settle();
    // Loaded, but the game is halfway through a question: still flat.
    expect(seen.at(-1)).toBe('wait');
    expect(host.mounted).toHaveLength(0);
    expect(box.querySelector('.flat-picture')).toBeTruthy();
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} onPick={onPick} />));
    expect(seen.at(-1)).toBe('on');
    expect(host.mounted).toHaveLength(1);
    // Holding again does not take a showing picture away.
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} hold onPick={onPick} />));
    expect(seen.at(-1)).toBe('on');
    expect(host.mounted[0].unmount).not.toHaveBeenCalled();
  });

  it('plays flat when the page address asks for it with ?flat', async () => {
    host.ok = true;
    history.replaceState(null, '', '?flat');
    try {
      const load = vi.fn(() => Promise.resolve(make));
      await act(async () => root.render(<Game load={load} onPick={onPick} />));
      await settle();
      expect(seen.at(-1)).toBe('off');
      expect(load).not.toHaveBeenCalled();
      expect(box.querySelector('.flat-picture')).toBeTruthy();
    } finally {
      history.replaceState(null, '', location.pathname);
    }
  });

  it('takes the picture away when the game closes', async () => {
    host.ok = true;
    await act(async () => root.render(<Game load={() => Promise.resolve(make)} onPick={onPick} />));
    await settle();
    const play = host.mounted[0];
    act(() => root.render(<div />));
    expect(play.unmount).toHaveBeenCalledTimes(1);
  });

  it('does not start a picture for a game that closed while the 3D code was loading', async () => {
    host.ok = true;
    let done!: (m: typeof make) => void;
    await act(async () => root.render(<Game load={() => new Promise((r) => (done = r))} onPick={onPick} />));
    act(() => root.render(<div />));
    done(make);
    await settle();
    expect(host.mounted).toHaveLength(0);
  });
});
