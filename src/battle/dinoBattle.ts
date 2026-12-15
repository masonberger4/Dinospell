import type { Opponent } from './battle';

/** Dino Battle's opponents. Puff, Glimmer and the boss, Big Boss Boomer, come in the next update. */
export const OPPONENTS: Opponent[] = [
  { id: 'rusty', name: 'Rusty', kind: 'rex', hearts: 8, unlockAt: 0 },
  { id: 'clank', name: 'Clank', kind: 'triceratops', hearts: 8, unlockAt: 2 },
  { id: 'zippy', name: 'Zippy', kind: 'raptor', hearts: 8, unlockAt: 4 },
];
