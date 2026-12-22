// One answer in each game: the round moves on and the answer lands. The app
// runs these, and the tests play whole rounds through them.

import type { Outcome } from '../engine/scheduler';
import { answerRound, closeRound, questionsLeft, type Round } from '../engine/session';
import { hit, type BattleState } from './battle';
import { digHit, type DigState } from './dig';
import { lavaCross, riverOutcome, riverRocks, type LavaState } from './lava';
import { ninjaHit, type NinjaState } from './ninja';
import { volcanoCross, type VolcanoState } from './volcano';

export interface Turn<S> {
  round: Round;
  state: S;
  /** A bonus sound to meet before the next question. */
  bonus: string | null;
}

/** Dino Battle: Bip's attack lands, and the opponent falls on the round's last question. */
export function dinoTurn(r: Round, s: BattleState, outcome: Outcome, wrongTaps: number): Turn<BattleState> {
  const { round, bonus } = answerRound(r, outcome, wrongTaps);
  return { round, state: hit(s, round.asked, questionsLeft(round)), bonus };
}

/**
 * Ninja Bip: the star lands. Once Captain Grumble is here his hearts match the
 * questions left, so from then on no question joins the round: a missed card
 * comes back only in place of a planned one, or else next round.
 */
export function ninjaTurn(r: Round, s: NinjaState, outcome: Outcome, wrongTaps: number): Turn<NinjaState> {
  const { round, bonus } = answerRound(r, outcome, wrongTaps);
  const state = ninjaHit(s, questionsLeft(round));
  return { round: state.phase === 'boss' ? closeRound(round) : round, state, bonus };
}

/** Volcano run: Bip crosses the stream, and reaches the volcano on the round's last question. A wrong tap never takes a stream back. */
export function volcanoTurn(r: Round, s: VolcanoState, outcome: Outcome, wrongTaps: number): Turn<VolcanoState> {
  const { round, bonus } = answerRound(r, outcome, wrongTaps);
  return { round, state: volcanoCross(s, questionsLeft(round)), bonus };
}

/**
 * Lava river: Bip steps from the last rock to the far bank, and the word is reported
 * once, however often he fell. The number of rivers is fixed, so a missed word comes
 * back only in place of a planned one, or else next round. Before the last rock nothing happens.
 */
export function lavaTurn(r: Round, s: LavaState): Turn<LavaState> {
  if (!r.current || s.rock < riverRocks(r.plan.cards[r.current.cardId])) return { round: r, state: s, bonus: null };
  const { outcome, wrongTaps } = riverOutcome(s);
  const { round, bonus } = answerRound(closeRound(r), outcome, wrongTaps);
  return { round, state: lavaCross(s, questionsLeft(round)), bonus };
}

/** Fossil dig: the right answer sends bones to the wall; the skeleton is finished on the round's last question. */
export function digTurn(r: Round, s: DigState, outcome: Outcome, wrongTaps: number): Turn<DigState> {
  const { round, bonus } = answerRound(r, outcome, wrongTaps);
  return { round, state: digHit(s, round.asked, questionsLeft(round)), bonus };
}
