// Bip's 20 attacks. Names and groups live here, outside the lazy 3D chunk, so
// the battle rules and the preview page can list them; src/three/moves.ts
// animates each one.

export const ATTACKS = [
  { id: 'zap', name: 'Zap Beam', group: 'laser', blurb: 'A bright blue laser from Bip\'s mouth.' },
  { id: 'eyes', name: 'Twin Eye Lasers', group: 'laser', blurb: 'Two thin red lasers shoot out of Bip\'s eyes and meet on the target.' },
  { id: 'rainbow', name: 'Rainbow Beam', group: 'laser', blurb: 'A wide laser that ripples through every color.' },
  { id: 'bounce', name: 'Bounce Laser', group: 'laser', blurb: 'A green laser bounces off the ground, then up into the target.' },
  { id: 'pew', name: 'Pew-Pew Blaster', group: 'laser', blurb: 'Six quick laser bolts, pew pew pew!' },
  { id: 'mega', name: 'Mega Charge Beam', group: 'laser', blurb: 'Bip charges a glowing ball, leans back, and fires a giant beam.' },
  { id: 'freeze', name: 'Freeze Ray', group: 'laser', blurb: 'An icy ray traps the target in an ice cube that shatters into snowflakes.' },
  { id: 'chomp', name: 'Chomp', group: 'bite', blurb: 'Bip dashes over, opens wide and goes CHOMP.' },
  { id: 'triple', name: 'Triple Chomp', group: 'bite', blurb: 'Chomp, chomp, CHOMP: three quick bites in a row.' },
  { id: 'spring', name: 'Spring Jaw', group: 'bite', blurb: 'Bip\'s jaw shoots out on a spring, bites, and boings back.' },
  { id: 'rockethead', name: 'Rocket Head', group: 'rocket', blurb: 'Bip\'s head pops off, blasts over like a rocket, boops the target and flies back on.' },
  { id: 'fist', name: 'Rocket Fist', group: 'rocket', blurb: 'Bip\'s little arm grows big and flies off like a rocket punch.' },
  { id: 'plates', name: 'Plate Rockets', group: 'rocket', blurb: 'Bip\'s three back plates launch like fireworks and pop on the target.' },
  { id: 'spin', name: 'Tail Spin', group: 'body', blurb: 'Bip twirls and throws a spinning ring of wind.' },
  { id: 'whip', name: 'Tail Whip', group: 'body', blurb: 'Bip turns around and his tail stretches out for a big whack.' },
  { id: 'roll', name: 'Rolling Thunder', group: 'body', blurb: 'Bip curls up and rolls into the target like a bowling ball.' },
  { id: 'stomp', name: 'Stomp Quake', group: 'body', blurb: 'Bip jumps and lands with a BOOM; shock rings race across the ground.' },
  { id: 'roar', name: 'Roar Rings', group: 'power', blurb: 'A mighty roar sends three orange rings flying.' },
  { id: 'lightning', name: 'Antenna Lightning', group: 'power', blurb: 'Bip\'s antenna glows and zigzag lightning jumps to the target.' },
  { id: 'stars', name: 'Star Storm', group: 'power', blurb: 'Bip raises his arms and a shower of stars falls on the target.' },
] as const;

export type AttackId = (typeof ATTACKS)[number]['id'];
export const ATTACK_IDS: AttackId[] = ATTACKS.map((a) => a.id);

/**
 * Pick the next attack from a bag: every attack plays once, in a random order,
 * before any repeats. Returns the attack and the bag that is left.
 */
export function drawAttack(bag: readonly AttackId[], last: AttackId | null, rand = Math.random): { id: AttackId; bag: AttackId[] } {
  let pool = bag.length ? [...bag] : ATTACK_IDS.filter((id) => id !== last);
  if (!bag.length && !pool.length) pool = [...ATTACK_IDS];
  const i = Math.floor(rand() * pool.length);
  const id = pool[i];
  pool.splice(i, 1);
  return { id, bag: pool };
}

// The bag lives as long as the game stays open, not one battle: a battle asks
// at most 10 questions, so the next battle plays the attacks not seen yet.
let kept: { bag: AttackId[]; last: AttackId | null } = { bag: [], last: null };

/** Bip's next attack, carrying on from the last battle's bag. */
export function nextAttack(rand = Math.random): AttackId {
  const d = drawAttack(kept.bag, kept.last, rand);
  kept = { bag: d.bag, last: d.id };
  return d.id;
}
