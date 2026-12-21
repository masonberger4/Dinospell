import { describe, expect, it } from 'vitest';
import { ATTACK_IDS, drawAttack, nextAttack, type AttackId } from './attacks';
import { EMPTY_HEARTS, bump, emptyRecord, hit, pickOpponent, recordWin, startBattle, type Opponent } from './battle';
import { OPPONENTS } from './dinoBattle';

const rusty = OPPONENTS[0];
const boss: Opponent = { id: 'brute', name: 'Brute', kind: 'rex', hearts: 10, unlockAt: 12, boss: true };

/** Play a normal battle of `n` questions; `misses[i]` wrong taps before question i. */
function play(n: number, misses: number[] = []) {
  let s = startBattle(rusty);
  const hearts: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let m = 0; m < (misses[i] ?? 0); m++) s = bump(s);
    s = hit(s, i + 1, n - i - 1);
    hearts.push(s.opp);
  }
  return { s, hearts };
}

describe('normal battle', () => {
  it('always ends in a win, on the last question and never before', () => {
    for (const n of [1, 3, 8, 10, 14]) {
      const { s, hearts } = play(n, Array(n).fill(2));
      expect(s.won).toBe(true);
      expect(hearts.at(-1)).toBe(0);
      expect(hearts.slice(0, -1).every((h) => h > 0)).toBe(true);
    }
  });

  it('every right answer takes hearts off, even in a long battle', () => {
    for (const n of [3, 10, 14]) {
      const { hearts } = play(n);
      for (let i = 0; i < hearts.length; i++) expect(hearts[i]).toBeLessThan(i ? hearts[i - 1] : 8);
    }
  });

  it('each hit takes at least a fifth of what is left', () => {
    const { hearts } = play(14);
    for (let i = 1; i < hearts.length - 1; i++) expect(hearts[i]).toBeLessThanOrEqual(hearts[i - 1] * 0.8 + 1e-9);
  });

  it('keeps hearts above zero when questions are added mid-battle', () => {
    let s = startBattle(rusty);
    s = hit(s, 1, 1); // looked like 2 questions
    const before = s.opp;
    s = hit(s, 2, 6); // a miss was requeued and a bonus sound arrived
    expect(s.opp).toBeGreaterThan(0);
    expect(s.opp).toBeLessThan(before);
    expect(s.won).toBe(false);
  });

  it('Bip cannot be knocked out: the shield comes up at 1 heart', () => {
    let s = startBattle(rusty);
    for (let i = 0; i < 6; i++) s = bump(s);
    expect(s.bip).toBe(1);
    expect(s.shield).toBe(true);
  });
});

// Asked for (Trophy room plan, part 2): Big Boss Boomer's hearts fall with the round like every opponent's,
// he falls on the round's last question, Bip's shield works, and the boss restart rule is gone.
describe('boss battle', () => {
  it('Boomer falls on the round’s last question, and never before it', () => {
    const boomer = OPPONENTS.find((o) => o.id === 'boomer')!;
    for (const n of [5, 10]) {
      let s = startBattle(boomer);
      for (let i = 0; i < n; i++) {
        s = hit(s, i + 1, n - i - 1);
        expect(s.won, `question ${i + 1} of ${n}`).toBe(i === n - 1);
      }
    }
  });

  it('Bip never drops below 1 heart against a boss and the fight never restarts', () => {
    const boomer = OPPONENTS.find((o) => o.id === 'boomer')!;
    let s = startBattle(boomer);
    for (let i = 0; i < 12; i++) s = bump(s);
    expect(s.bip).toBe(1);
    expect(s.shield).toBe(true);
    expect(s.opp).toBe(s.oppMax);
  });
});

describe('opponents', () => {
  it('Rusty comes first, then each new one as it unlocks', () => {
    let rec = emptyRecord();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const o = pickOpponent(OPPONENTS, rec, () => 0);
      seen.push(o.id);
      rec = recordWin(rec, o);
    }
    expect(seen[0]).toBe('rusty');
    expect(seen[2]).toBe('clank');
    expect(seen[4]).toBe('zippy');
    expect(rec.wins).toBe(6);
  });

  it('does not repeat last battle’s opponent once all are met', () => {
    let rec = emptyRecord();
    // Boomer is a boss and never picked, so last must be someone who could be.
    for (const o of OPPONENTS.filter((x) => !x.boss)) rec = recordWin(rec, o);
    expect(rec.last).toBe('glimmer');
    for (let i = 0; i < 40; i++) expect(pickOpponent(OPPONENTS, rec, Math.random, 10).id).not.toBe(rec.last);
  });

  it('never picks a boss as a normal opponent', () => {
    const rec = { ...emptyRecord(), wins: 50, beaten: { rusty: 1, clank: 1, zippy: 1 } };
    for (let i = 0; i < 20; i++) expect(pickOpponent([...OPPONENTS, boss], rec).boss).toBeFalsy();
  });
});

describe('attacks', () => {
  it('has 20 attacks with different ids', () => {
    expect(new Set(ATTACK_IDS).size).toBe(20);
  });

  it('plays every attack once before any repeats', () => {
    let left: AttackId[] = [];
    let last: AttackId | null = null;
    const seen = new Set<AttackId>();
    for (let i = 0; i < ATTACK_IDS.length; i++) {
      const d = drawAttack(left, last);
      seen.add(d.id);
      left = d.bag;
      last = d.id;
    }
    expect(seen.size).toBe(20);
  });

  // Asked for: a battle asks at most 10 questions. Bip's 20 attacks then
  // need two battles to all show, so the bag carries on into the next battle.
  it('nextAttack keeps its bag between battles: 20 draws, as two 10-question battles make them, are all different', () => {
    let s = 99;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const battle = () => Array.from({ length: 10 }, () => nextAttack(rand));
    expect(new Set([...battle(), ...battle()]).size).toBe(20);
  });

  it('never plays the same attack twice in a row', () => {
    let s = 12345;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let left: AttackId[] = [];
    let last: AttackId | null = null;
    for (let i = 0; i < 2000; i++) {
      const d = drawAttack(left, last, rand);
      expect(d.id).not.toBe(last);
      left = d.bag;
      last = d.id;
    }
  });
});

describe('saved progress', () => {
  it('moves version 1 progress to version 2 with an empty battle record, keeping the rest', async () => {
    const { migrate } = await import('../engine/session');
    const v1 = { version: 1, sessions: 4, lastAccuracy: 0.8, cards: {}, stars: 12, history: [], tray: ['egg'] };
    const p = migrate(v1);
    expect(p.version).toBe(2);
    expect(p.battles).toEqual(emptyRecord());
    expect(p.stars).toBe(12);
    expect(p.tray).toEqual(['egg']);
  });
});

describe('opponent falls when its hearts are gone', () => {
  // Captain's report: dinosaurs never died after all their hearts were gone.
  it('a normal opponent falls once hearts look empty, with questions still waiting', () => {
    let s = startBattle(rusty);
    let done = 0;
    while (!s.won && done < 100) s = hit(s, ++done, 4);
    expect(s.won).toBe(true);
    expect(s.opp).toBe(0);
    expect(done).toBeLessThanOrEqual(17);
  });

  it('never shows empty-looking hearts on a standing opponent', () => {
    let s = startBattle(rusty);
    for (let done = 1; done <= 40; done++) {
      s = hit(s, done, 4);
      if (!s.won) expect(s.opp).toBeGreaterThanOrEqual(EMPTY_HEARTS);
    }
  });
});
