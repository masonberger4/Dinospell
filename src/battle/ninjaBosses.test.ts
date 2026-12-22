import { describe, expect, it } from 'vitest';
import { BOSS_STICKERS, STICKERS, stickerById } from '../components/Stickers';
import { emptyProgress, migrate } from '../engine/session';
import { allLines, L } from '../lines';
import { bossArena, loadNinja, NINJA_ARENAS, NINJA_BOSSES, NINJA_PLACES, pickNinjaBoss, recordNinjaWin } from './ninjaBosses';
import type { NinjaRecord } from './ninja';

const boss = (id: string) => NINJA_BOSSES.find((b) => b.id === id)!;
const rec = (wins: number, beaten: Record<string, number>, last?: string): NinjaRecord => ({ wins, beaten, last });

// Asked for: new ninja dinosaur bosses, picked like Dino Battle's opponents: an
// unlocked boss never beaten first, otherwise anyone but last time's.
describe('picking the Ninja Bip boss', () => {
  it('unlocks Captain Grumble at 0 wins, then one boss more every 2 wins in list order', () => {
    expect(NINJA_BOSSES.map((b) => [b.id, b.unlockAt])).toEqual([
      ['grumble', 0],
      ['stego', 2],
      ['swoop', 4],
      ['chomp', 6],
      ['bonk', 8],
    ]);
  });

  it('a child with no wins meets Captain Grumble, however the dice fall', () => {
    for (const r of [0, 0.5, 0.99]) expect(pickNinjaBoss(rec(0, {}), () => r).id).toBe('grumble');
  });

  it('a newly unlocked boss comes first, in list order', () => {
    expect(pickNinjaBoss(rec(2, { grumble: 2 }, 'grumble'), () => 0).id).toBe('stego');
    // Ninja wins already earned count: 6 wins, only Grumble beaten, so Stego, then Swoop, then Chomp.
    let r = rec(6, { grumble: 6 }, 'grumble');
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      const b = pickNinjaBoss(r, () => 0);
      order.push(b.id);
      r = recordNinjaWin(r, b);
    }
    expect(order).toEqual(['stego', 'swoop', 'chomp']);
  });

  it('once all unlocked are beaten it is never last time’s boss, and never a locked one', () => {
    const beaten = { grumble: 3, stego: 1, swoop: 1, chomp: 1 };
    for (const last of ['grumble', 'stego', 'swoop', 'chomp']) {
      for (let k = 0; k < 20; k++) {
        const b = pickNinjaBoss(rec(7, beaten, last), () => k / 20);
        expect(b.id).not.toBe(last);
        expect(b.id).not.toBe('bonk');
      }
    }
  });

  it('with only Captain Grumble unlocked he comes again', () => {
    expect(pickNinjaBoss(rec(1, { grumble: 1 }, 'grumble'), () => 0.7).id).toBe('grumble');
  });

  it('a win records the boss beaten and last', () => {
    const r = recordNinjaWin(rec(3, { grumble: 3 }, 'grumble'), boss('stego'));
    expect(r).toEqual({ wins: 4, beaten: { grumble: 3, stego: 1 }, last: 'stego' });
    expect(recordNinjaWin(r, boss('stego')).beaten).toEqual({ grumble: 3, stego: 2 });
  });

  it('Captain Grumble’s missions take turns in the arenas by win; each new boss has one home arena', () => {
    const seen = { placesSeen: ['garden'] };
    expect(bossArena(boss('grumble'), rec(0, {}))).toBe('roof');
    expect(bossArena(boss('grumble'), { ...rec(1, {}), ...seen })).toBe('bamboo');
    expect(bossArena(boss('grumble'), { ...rec(2, {}), ...seen })).toBe('garden');
    expect(NINJA_BOSSES.slice(1).map((b) => bossArena(b, { ...rec(5, {}), ...seen }))).toEqual(['bamboo', 'garden', 'roof', 'roof']);
  });

  // Source: piece 9 of the approved 3D makeover plan, "one more place". The blossom garden is
  // always open. The builder chose that a child who has already won missions meets it on the
  // next one, once, and that it has no Trophy room tile, since Bip has no line for its name.
  it('the garden, added later: a child with wins meets it on the next mission, once', () => {
    expect(bossArena(boss('grumble'), rec(0, {}))).toBe('roof');
    expect(bossArena(boss('stego'), rec(3, { grumble: 3 }))).toBe('garden');
    const after = recordNinjaWin(rec(3, { grumble: 3 }), boss('stego'), 'garden');
    expect(after.placesSeen).toEqual(['garden']);
    expect(bossArena(boss('stego'), after)).toBe('bamboo');
  });

  it('the garden has no tile in the Trophy room, and no arena is listed twice', () => {
    expect(NINJA_PLACES.map((p) => p.id)).toEqual(['roof', 'bamboo', 'castle']);
    expect(NINJA_ARENAS.map((p) => p.id)).toEqual(['roof', 'bamboo', 'garden', 'castle']);
    expect(NINJA_ARENAS.find((p) => p.id === 'garden')?.trophy).toBe(0);
  });
});

// Asked for: an old {wins} record loads as Captain Grumble beaten that many times.
describe('the saved Ninja Bip record', () => {
  it('an old record with only wins loads as Captain Grumble beaten that many times', () => {
    expect(loadNinja({ wins: 5 })).toEqual({ wins: 5, beaten: { grumble: 5 } });
  });

  it('a new record keeps its beaten counts and last boss', () => {
    const saved = { wins: 4, beaten: { grumble: 3, stego: 1 }, last: 'stego' };
    expect(loadNinja(saved)).toEqual(saved);
  });

  it('a missing or damaged record loads as a fresh one', () => {
    expect(loadNinja(undefined)).toEqual({ wins: 0, beaten: {} });
    expect(loadNinja({ wins: -2 })).toEqual({ wins: 0, beaten: {} });
    expect(loadNinja({ wins: 'x', beaten: { grumble: 'many', stego: 2 } })).toEqual({ wins: 0, beaten: { stego: 2 } });
  });

  it('saved progress and backup files migrate their ninja record', () => {
    const old = { ...emptyProgress(), ninja: { wins: 3 } };
    expect(migrate(old).ninja).toEqual({ wins: 3, beaten: { grumble: 3 } });
    expect(migrate(emptyProgress()).ninja).toBeUndefined();
  });

  it('a child loaded from an old record meets the next boss by the same rule: 3 wins, all Grumble, so Stego', () => {
    expect(pickNinjaBoss(loadNinja({ wins: 3 }), () => 0).id).toBe('stego');
  });
});

// Asked for: each boss gives a drawn sticker of itself on a win, never sold in the shop.
describe('boss stickers', () => {
  it('every boss has its own sticker in BOSS_STICKERS, not in the shop', () => {
    expect(new Set(NINJA_BOSSES.map((b) => b.sticker)).size).toBe(NINJA_BOSSES.length);
    for (const b of NINJA_BOSSES) {
      expect(BOSS_STICKERS.map((s) => s.id)).toContain(b.sticker);
      expect(STICKERS.map((s) => s.id)).not.toContain(b.sticker);
      expect(stickerById(b.sticker)?.name).toContain(b.id === 'grumble' ? 'Grumble' : b.name);
    }
  });

  it('each new boss’s sticker is a drawing; Captain Grumble’s stays his medal', () => {
    expect(stickerById('Captain Grumble medal')?.art).toBe('🎖️');
    for (const b of NINJA_BOSSES.slice(1)) expect(typeof stickerById(b.sticker)?.art).toBe('object');
  });
});

// Asked for: Bip says every new boss line, and they are all listed so the voice clips get made.
describe('boss lines', () => {
  const texts = new Set(allLines().map((l) => l.text));

  it('every boss’s lines are in allLines()', () => {
    for (const b of NINJA_BOSSES) {
      for (const line of [L.ninjaIntro(b), L.bossIn(b), L.bossGo(b, 5), L.bossGo(b, 1), L.bossBye(b), L.ninjaWin(b)]) {
        expect(texts.has(line.text), line.text).toBe(true);
      }
    }
  });

  it('a new boss says the planned words with its own names', () => {
    const s = boss('stego');
    expect(L.ninjaIntro(s).text).toBe("Spinner Bots are coming! Ninja Bip, let's stop them!");
    expect(L.bossIn(s).text).toBe("Hi-yah! Who popped my Spinner Bots? I'm Sneaky Stego!");
    expect(L.bossGo(s, 5).text).toBe('Five stars will beat Sneaky Stego!');
    expect(L.bossGo(s, 3).text).toBe('Throw your stars to beat Sneaky Stego!');
    expect(L.bossBye(s).text).toBe("Hi-yah! I'll be back!");
    expect(L.ninjaWin(s).text).toBe('You beat Sneaky Stego! You won the Sneaky Stego sticker!');
  });

  it('Captain Grumble keeps his lines word for word', () => {
    const g = boss('grumble');
    const said = [L.ninjaIntro(g), L.bossIn(g), L.bossGo(g, 5), L.bossGo(g, 1), L.bossBye(g), L.ninjaWin(g)].map((l) => l.text);
    expect(said).toEqual([
      "Gloom Bots are rolling in! Ninja Bip, let's stop them!",
      "Grr! Who popped my Gloom Bots? I'm Captain Grumble!",
      'Five stars will beat Captain Grumble!',
      'Throw your stars to beat Captain Grumble!',
      "Grr! I'll be back!",
      'You beat Captain Grumble! You won his special sticker!',
    ]);
  });
});
