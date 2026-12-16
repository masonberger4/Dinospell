import { describe, expect, it } from 'vitest';
import { BIP_HEARTS } from './battle';
import { BOSS_HEARTS, extraCard, ninjaBump, ninjaHit, startNinja } from './ninja';

describe('Ninja Bip', () => {
  it('pops a Gloom Bot each star until the last questions, then Captain Grumble comes', () => {
    let s = startNinja();
    for (let left = 9; left > 3; left--) {
      s = ninjaHit(s, left);
      expect(s.phase).toBe('bots');
    }
    expect(s.popped).toBe(6);
    s = ninjaHit(s, 3);
    expect(s.popped).toBe(7);
    expect(s.phase).toBe('boss');
    expect(s.boss).toBe(BOSS_HEARTS);
  });

  it('Captain Grumble takes three stars', () => {
    let s = ninjaHit(startNinja(), 3);
    s = ninjaHit(s, 2);
    s = ninjaHit(s, 1);
    expect(s.won).toBe(false);
    s = ninjaHit(s, 0);
    expect(s.won).toBe(true);
    expect(ninjaHit(s, 0)).toBe(s);
  });

  it('Gloom Bots can never knock Bip out: the shield comes up at 1 heart', () => {
    let s = startNinja();
    for (let i = 0; i < 6; i++) s = ninjaBump(s).state;
    expect(s.bip).toBe(1);
    expect(s.shield).toBe(true);
  });

  it('Bip gets full hearts for the boss round', () => {
    let s = ninjaBump(ninjaBump(startNinja()).state).state;
    s = ninjaHit(s, 2);
    expect(s.bip).toBe(BIP_HEARTS);
    expect(s.shield).toBe(false);
  });

  it('Captain Grumble can win, and the boss round starts again right away', () => {
    let s = ninjaHit(ninjaHit(startNinja(), 3), 2);
    expect(s.boss).toBe(BOSS_HEARTS - 1);
    s = ninjaBump(s).state;
    s = ninjaBump(s).state;
    const r = ninjaBump(s);
    expect(r.retry).toBe(true);
    expect(r.state.bip).toBe(BIP_HEARTS);
    expect(r.state.boss).toBe(BOSS_HEARTS);
    expect(r.state.retries).toBe(1);
    expect(r.state.won).toBe(false);
  });

  it('extra questions practise missed cards first, never the one just asked', () => {
    expect(extraCard(['a', 'b', 'c'], ['b'], 'a', () => 0)).toBe('b');
    expect(extraCard(['a', 'b'], ['a'], 'a', () => 0)).toBe('b');
    expect(extraCard(['a'], [], 'a')).toBe('a');
    expect(extraCard([], [], null)).toBe(null);
  });
});
