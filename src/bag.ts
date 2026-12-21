/**
 * A bag of lines kept while the game is open, drawn like nextAttack in
 * battle/attacks.ts: every item once, in a random order, before any repeats,
 * and a refilled bag never starts with the item just drawn.
 */
export function drawBag<T>(bag: readonly T[], all: readonly T[], last: T | null, rand = Math.random): { item: T; bag: T[] } {
  const refilled = !bag.length;
  const pool = refilled ? [...all] : [...bag];
  // The refilled bag holds every item, but its first draw skips the one just said.
  const choices = refilled && pool.length > 1 ? pool.filter((x) => x !== last) : pool;
  const item = choices[Math.floor(rand() * choices.length)];
  pool.splice(pool.indexOf(item), 1);
  return { item, bag: pool };
}

/** A bag over `all` that remembers what is left between draws. */
export function keptBag<T>(all: readonly T[]): (rand?: () => number) => T {
  let bag: T[] = [];
  let last: T | null = null;
  return (rand = Math.random) => {
    const d = drawBag(bag, all, last, rand);
    bag = d.bag;
    last = d.item;
    return d.item;
  };
}
