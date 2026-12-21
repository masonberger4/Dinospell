// The power meter: three pips beside Bip's hearts. A right answer on the first
// tap fills one; an answer after any wrong tap leaves the meter as it is, so it
// never empties. The third pip makes that answer a super move and starts the
// meter again. The learning engine and the hit rules do not know about it.

export const POWER_PIPS = 3;

/** Pips filled now, and super moves made so far this round. */
export interface Meter {
  power: number;
  supers: number;
}

export const emptyMeter = (): Meter => ({ power: 0, supers: 0 });

/** What a right answer does to the meter. `power` is the pips after it; a super empties them. */
export function charge(power: number, wrongTaps: number): { power: number; super: boolean } {
  if (wrongTaps > 0) return { power, super: false };
  if (power + 1 >= POWER_PIPS) return { power: 0, super: true };
  return { power: power + 1, super: false };
}

/** The meter after a right answer. */
export function chargeMeter(m: Meter, wrongTaps: number): { meter: Meter; super: boolean } {
  const c = charge(m.power, wrongTaps);
  return { meter: { power: c.power, supers: m.supers + (c.super ? 1 : 0) }, super: c.super };
}
