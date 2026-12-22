// @vitest-environment happy-dom
// Source: piece 4 of the approved lava river plan: the 3D view takes the flat view's props, its
// answers stay real buttons, and a device without 3D gets the flat view. The 3D host is a stand-in.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { River3D } from './River3D';
import type { RiverViewProps } from './river';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const host = vi.hoisted(() => ({ ok: true, fly: vi.fn(), set: vi.fn(), wait: vi.fn() }));
vi.mock('../three/riverScene', () => ({ riverScene: () => () => ({}) }));
vi.mock('../three/playHost', () => ({
  webglOk: () => host.ok,
  mountPlay: () => ({
    fly: host.fly,
    scene: { set: host.set, await: host.wait, redraw: () => {}, face: (i: number) => ({ rock: i, userData: { size: 1 } }) },
    unmount: () => {},
  }),
}));

let root: Root;
let box: HTMLDivElement;
const onPick = vi.fn();
const base: RiverViewProps = {
  river: 0,
  rocks: [
    { letter: 'p', state: 'up', lit: false },
    { letter: null, state: 'next', lit: false },
  ],
  at: 1,
  act: 'stand',
  mood: 'happy',
  choices: [
    { id: 'a', letter: 'i', state: 'ready', glow: false },
    { id: 'b', letter: 'ing', state: 'ready', glow: true },
  ],
  onPick,
  speaker: <button className="replay">hear</button>,
  volcano: 0,
  won: false,
};
const show = (p: Partial<RiverViewProps> = {}) => act(async () => root.render(<River3D {...base} {...p} />));
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const button = (label: string) => [...box.querySelectorAll<HTMLButtonElement>('button.tile')].find((b) => b.textContent === label);

beforeEach(() => {
  host.ok = true;
  host.fly.mockReset().mockResolvedValue(undefined);
  host.set.mockReset();
  host.wait.mockReset();
  onPick.mockReset();
  box = document.createElement('div');
  document.body.append(box);
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

describe('River3D', () => {
  it('hands the scene its props and keeps the answers as real buttons', async () => {
    await show();
    await settle();
    expect(host.set).toHaveBeenLastCalledWith(expect.objectContaining({ river: 0, at: 1 }));
    expect(box.querySelector('.river-scene')).toBeNull();
    expect(button('ing')?.className).toContain('glow');
    await act(async () => button('i')!.click());
    expect(onPick).toHaveBeenCalledWith('a');
  });

  it('flies the tapped letter to the rock that took it, once', async () => {
    await show();
    await settle();
    const el = button('i')!;
    await act(async () => el.click());
    const rocks: RiverViewProps['rocks'] = [base.rocks[0], { letter: 'i', state: 'up', lit: false }];
    await show({ act: 'hop', at: 2, rocks, choices: [base.choices[1]] });
    await show({ act: 'stand', at: 2, rocks, choices: [base.choices[1]] });
    expect(host.fly).toHaveBeenCalledTimes(1);
    expect(host.fly).toHaveBeenCalledWith(el, expect.objectContaining({ object: expect.objectContaining({ rock: 1 }) }));
    expect(host.wait).toHaveBeenCalledWith(1, expect.any(Promise));
  });

  it('a wrong letter keeps its place while Bip falls and comes back as a new button', async () => {
    await show();
    await settle();
    const el = button('i')!;
    await show({ choices: [{ ...base.choices[0], state: 'out' }, base.choices[1]] });
    expect(button('i')).toBeUndefined();
    expect(box.querySelectorAll('.gf-answers .tile')).toHaveLength(2);
    await show({ choices: [{ ...base.choices[0], state: 'faded' }, base.choices[1]] });
    expect(button('i')?.className).toContain('faded');
    expect(button('i')).not.toBe(el);
  });

  it('plays flat without 3D', async () => {
    host.ok = false;
    await show();
    await settle();
    expect(box.querySelector('.game-frame')).toBeNull();
    expect(box.querySelector('.river-scene')).not.toBeNull();
    await act(async () => button('i')!.click());
    expect(onPick).toHaveBeenCalledWith('a');
  });
});
