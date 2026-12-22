import { describe, expect, it } from 'vitest';
import { emptyProgress, migrate } from '../engine/session';
import { emptyVolcano, loadVolcano, nextTreasure, recordVolcano, TREASURES } from './volcano';

// Source: this plan, rules 12 and 14 (treasures in order, then any; an older save loads unchanged).
describe('treasures', () => {
  it('each finished run gives the next treasure not found yet, then one of the five', () => {
    let rec = emptyVolcano();
    const given: string[] = [];
    for (let i = 0; i < 5; i++) {
      const t = nextTreasure(rec.found);
      given.push(t.id);
      rec = recordVolcano(rec, t);
    }
    expect(given).toEqual(['smiley volcano', 'fire gem', 'lava rock buddy', 'flame boots', 'golden footprint']);
    expect(rec).toEqual({ runs: 5, found: given });
    const after = nextTreasure(rec.found, () => 0.5);
    expect(TREASURES.map((t) => t.id)).toContain(after.id);
    expect(recordVolcano(rec, after)).toEqual({ runs: 6, found: given });
  });

  it('a save from before volcano run loads unchanged, with no volcano record', () => {
    const old = { ...emptyProgress(), stars: 12, sessions: 3 };
    expect(migrate(old)).toEqual(old);
    expect('volcano' in migrate(old)).toBe(false);
  });

  it('a saved volcano record survives a reload, and a damaged one is cleaned', () => {
    const saved = { ...emptyProgress(), volcano: { runs: 2, found: ['smiley volcano', 'fire gem'] } };
    expect(migrate(saved).volcano).toEqual(saved.volcano);
    expect(loadVolcano({ runs: -3, found: ['fire gem', 'fire gem', 'nope'] })).toEqual({ runs: 0, found: ['fire gem'] });
  });
});
