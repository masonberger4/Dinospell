import { describe, expect, it } from 'vitest';
import { BIP_HEARTS } from './battle';
import { ninjaBump, ninjaHit, startNinja } from './ninja';

// Asked for: the ninja minigame is 5 robots and then 5 questions for the boss.
describe('Ninja Bip', () => {
  it('in a 10-question round, 5 stars pop 5 Gloom Bots, then Captain Grumble comes with 5 hearts', () => {
    let s = startNinja();
    for (let left = 9; left > 5; left--) {
      s = ninjaHit(s, left);
      expect(s.phase).toBe('bots');
    }
    s = ninjaHit(s, 5);
    expect(s.popped).toBe(5);
    expect(s.phase).toBe('boss');
    expect(s.boss).toBe(5);
  });

  it('Captain Grumble takes five stars, the last on the round’s last question', () => {
    let s = startNinja();
    for (let left = 9; left >= 5; left--) s = ninjaHit(s, left);
    for (let left = 4; left > 0; left--) {
      s = ninjaHit(s, left);
      expect(s.won).toBe(false);
    }
    s = ninjaHit(s, 0);
    expect(s.boss).toBe(0);
    expect(s.won).toBe(true);
    expect(ninjaHit(s, 0)).toBe(s);
  });

  it('in a shorter round, Captain Grumble comes once the questions left are no more than the bots popped, one heart each', () => {
    let s = ninjaHit(startNinja(), 2);
    expect(s.phase).toBe('bots');
    s = ninjaHit(s, 1);
    expect(s.phase).toBe('boss');
    expect(s.boss).toBe(1);
    expect(s.bossMax).toBe(1);
    expect(ninjaHit(s, 0).won).toBe(true);
  });

  it('a round too short for Captain Grumble still ends in a win', () => {
    expect(ninjaHit(startNinja(), 0).won).toBe(true);
  });

  it('Gloom Bots can never knock Bip out: the shield comes up at 1 heart', () => {
    let s = startNinja();
    for (let i = 0; i < 6; i++) s = ninjaBump(s).state;
    expect(s.bip).toBe(1);
    expect(s.shield).toBe(true);
  });

  it('Bip gets full hearts for the boss round', () => {
    let s = ninjaBump(ninjaBump(startNinja()).state).state;
    s = ninjaHit(s, 1);
    expect(s.phase).toBe('boss');
    expect(s.bip).toBe(BIP_HEARTS);
    expect(s.shield).toBe(false);
  });

  it('when Bip runs out of hearts, only Bip’s hearts fill up again', () => {
    let s = startNinja();
    for (let left = 9; left >= 5; left--) s = ninjaHit(s, left);
    s = ninjaHit(s, 4);
    expect(s.boss).toBe(4);
    s = ninjaBump(s).state;
    s = ninjaBump(s).state;
    const r = ninjaBump(s);
    expect(r.retry).toBe(true);
    expect(r.state.bip).toBe(BIP_HEARTS);
    expect(r.state.boss).toBe(4);
    expect(r.state.retries).toBe(1);
    expect(r.state.won).toBe(false);
  });
});
