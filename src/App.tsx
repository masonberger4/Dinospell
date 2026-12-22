import { useEffect, useRef, useState } from 'react';
import { CupIcon, DigIcon, DinoIcon, EggIcon, FullscreenIcon, HomeIcon, NinjaIcon, PictureIcon, ShopIcon, TrainIcon, VolcanoIcon } from './components/Icons';
import { Bip } from './components/Bip';
import { GoalChip } from './components/BipShop';
import { outfitById } from './outfits';
import { WornContext } from './wornContext';
import { MeetSound, TryFirst } from './components/Activities';
import { Parent } from './components/Parent';
import { fossilStickerId, Scene, Shop, STICKERS } from './components/Stickers';
import { BattleShell, type Reward } from './battle/BattleShell';
import { NinjaShell } from './battle/NinjaShell';
import { DigShell } from './battle/DigShell';
import { Museum } from './components/Museum';
import { TrophyMoment } from './components/TrophyMoment';
import { TrophyRoom } from './components/TrophyRoom';
import { pendingTrophy, type TrophyMoment as Moment } from './engine/road';
import { emptyDig, isGold, pickFossil, recordDig, startDig, type DigState, type Fossil } from './battle/dig';
import { TrainShell } from './train/TrainShell';
import { LavaShell } from './lava/LavaShell';
import { River3D } from './lava/River3D';
import { riverOutcome, startLava, type LavaState } from './battle/lava';
import { emptyVolcano, nextTreasure, recordVolcano } from './battle/volcano';
import { EggShell, type EggReward } from './egg/EggShell';
import { Nursery } from './egg/Nursery';
import { hatchBaby, type Babies } from './egg/babies';
import { emptyNinja, ninjaBump, startNinja, type NinjaState } from './battle/ninja';
import { bossArena, NINJA_BOSSES, pickNinjaBoss, recordNinjaWin, type NinjaBoss } from './battle/ninjaBosses';
import { bump, recordWin, startBattle, type BattleState, type Opponent } from './battle/battle';
import { BOOMER_STICKER } from './components/Stickers';
import { OPPONENTS, pickBattle, TRAINING_BOT, type DinoPlace } from './battle/dinoBattle';
import type { NinjaPlace } from './three/ninja';
import { digTurn, dinoTurn, lavaTurn, ninjaTurn } from './battle/turns';
import { chargeMeter, emptyMeter, type Meter } from './battle/power';
import type { Outcome } from './engine/scheduler';
import { answerCheck, applyCheck, lettersThrough, startCheck, undoCheck, type Check } from './engine/check';
import { answerRound, introducedLetters, knewSound, lessonOwed, planRivers, planSession, roundLength, startRound, type Progress, type Round } from './engine/session';
import { loadProgress, saveProgress } from './storage';
import { beep, say, stopSpeaking } from './audio';
import { L, startRoundLines } from './lines';
import { enterFullscreen, fullscreenSupported, isFullscreen, onFullscreenChange } from './fullscreen';
import './index.css';

/** What Bip wears when nothing has been bought. */
const NOT_WEARING = {};

type Screen = 'loading' | 'home' | 'check' | 'meet' | 'play' | 'parent' | 'shop' | 'scene' | 'museum' | 'nursery' | 'trophy' | 'trophies';
/** The battle game a session is played as. `volcano` is Volcano run, played as the Lava river. */
type Game = 'dino' | 'ninja' | 'train' | 'volcano' | 'dig' | 'egg';

export default function App() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [screen, setScreen] = useState<Screen>('loading');
  // The round being played. The ref is the latest state, as for Ninja Bip below.
  const [round, setRoundState] = useState<Round | null>(null);
  const roundRef = useRef(round);
  const setRound = (r: Round) => {
    roundRef.current = r;
    setRoundState(r);
  };
  const plan = round?.plan ?? null;
  const [meetIdx, setMeetIdx] = useState(0);
  const [qKey, setQKey] = useState(0);
  // On the Meet the sound screen: whether the sound's lesson is showing, or still "Do you know this one?".
  const [teaching, setTeaching] = useState(false);
  // A sound whose lesson was skipped and whose question was then missed: its lesson, then back to the game.
  const [lesson, setLesson] = useState<string | null>(null);
  // The level check being played, and its battle.
  const [check, setCheck] = useState<Check | null>(null);
  // Every session is one Dino Battle.
  const [opponent, setOpponent] = useState<Opponent>(OPPONENTS[0]);
  const [battle, setBattle] = useState<BattleState>(() => startBattle(OPPONENTS[0]));
  // Or one Ninja Bip mission. The ref is the latest state: answers and bumps
  // can come from a question rendered before the last change.
  const [game, setGame] = useState<Game>('dino');
  const [ninjaBoss, setNinjaBoss] = useState<NinjaBoss>(NINJA_BOSSES[0]);
  // Fixed when a round starts: the record changes when it is won, and the arena must stay put under the win screen.
  const [dinoPlace, setDinoPlace] = useState<DinoPlace>('grass');
  const [ninjaPlace, setNinjaPlace] = useState<NinjaPlace>('roof');
  const [ninja, setNinjaState] = useState<NinjaState>(startNinja);
  const ninjaRef = useRef(ninja);
  const setNinja = (n: NinjaState) => {
    ninjaRef.current = n;
    setNinjaState(n);
  };
  // Or one Volcano run: the rivers, the rock Bip stands on, his hearts, and a power meter of its own.
  const [lava, setLavaState] = useState<LavaState>(startLava);
  const lavaRef = useRef(lava);
  const setLava = (s: LavaState) => {
    lavaRef.current = s;
    setLavaState(s);
  };
  // The power meter of the battle, mission or train being played. It lives here, beside each
  // game's state, so it lasts through a bonus sound's Meet the sound screen; each round starts empty.
  const [meter, setMeterState] = useState<Meter>(emptyMeter);
  const meterRef = useRef(meter);
  const setMeter = (m: Meter) => {
    meterRef.current = m;
    setMeterState(m);
  };
  // Or one Fossil dig: the skeleton in the wall, whether it ends gold, and the bones on it.
  const [fossil, setFossil] = useState<Fossil>(() => pickFossil(emptyDig()));
  const [goldDig, setGoldDig] = useState(false);
  const [dig, setDigState] = useState<DigState>(startDig);
  const digRef = useRef(dig);
  const setDig = (d: DigState) => {
    digRef.current = d;
    setDigState(d);
  };
  // The reading trophy moment Done opens before home, when a game's round brought trophies not yet celebrated.
  const [trophyMoment, setTrophyMoment] = useState<Moment | null>(null);
  const [entered, setEntered] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const startedAt = useRef(0);
  // Egg hatch: the babies this round brought, and the book as it stands. The ref is the latest book:
  // an egg can hatch from a question rendered before the last change.
  const [eggReward, setEggReward] = useState<EggReward | null>(null);
  const [roundBabies, setRoundBabies] = useState<string[]>([]);
  const bookRef = useRef<Babies>({});

  useEffect(() => {
    loadProgress().then((p) => {
      setProgress(p);
      setScreen('home');
    });
  }, []);

  const startSession = async (g: Game) => {
    if (!progress) return;
    setGame(g);
    setNinja(startNinja());
    setLava(startLava());
    setMeter(emptyMeter());
    const digs = progress.digs ?? emptyDig();
    const f = pickFossil(digs);
    setDig(startDig());
    setFossil(f);
    setGoldDig(isGold(recordDig(digs, f.id), f.id));
    const nj = progress.ninja ?? emptyNinja();
    const nb = pickNinjaBoss(nj);
    setNinjaBoss(nb);
    // The road's unlocks count once revealed in a trophy moment, so a child sees each one before meeting it.
    const trophies = progress.revealed ?? 0;
    setNinjaPlace(bossArena(nb, nj, trophies));
    enterFullscreen();
    beep.tap();
    // Letter train and Egg hatch ask spelling cards, never reading cards. Volcano run spells one word a river.
    const p = g === 'volcano' ? planRivers(progress) : planSession(progress, Math.random, g === 'train' || g === 'egg' ? 'train' : 'mixed');
    startRoundLines();
    bookRef.current = progress.babies ?? {};
    setRoundBabies([]);
    setEggReward(null);
    setRound(startRound(p));
    startedAt.current = Date.now();
    setMeetIdx(0);
    setTeaching(false);
    setLesson(null);
    const { opponent: o, place } = pickBattle(progress.battles, trophies);
    setOpponent(o);
    setDinoPlace(place);
    setBattle(startBattle(o));
    setEntered(false);
    setReward(null);
    setScreen(p.meet.length ? 'meet' : 'play');
  };

  const answer = async (outcome: Outcome, wrongTaps: number) => {
    const before = roundRef.current;
    if (!before?.current || !progress) return;
    let r: Round;
    let bonus: string | null;
    let won: boolean;
    // A right answer on the first tap fills a pip; the third is a super move that saves one bonus star at once.
    const metered = game === 'dino' || game === 'ninja' || game === 'train' || game === 'dig' || game === 'egg';
    const charged = metered ? chargeMeter(meterRef.current, wrongTaps) : null;
    let base = progress;
    if (charged) {
      setMeter(charged.meter);
      if (charged.super) {
        base = { ...progress, stars: progress.stars + 1 };
        setProgress(base);
      }
    }
    if (game === 'train' || game === 'egg') {
      // A train that leaves, or an egg that hatches, is the round's next question: it has no hearts to lose.
      ({ round: r, bonus } = answerRound(before, outcome, wrongTaps));
      won = !r.current;
    } else if (game === 'dig') {
      const t = digTurn(before, digRef.current, outcome, wrongTaps);
      setDig(t.state);
      ({ round: r, bonus } = t);
      won = t.state.won;
    } else if (game === 'ninja') {
      const t = ninjaTurn(before, ninjaRef.current, outcome, wrongTaps);
      setNinja(t.state);
      ({ round: r, bonus } = t);
      won = t.state.won;
    } else {
      const t = dinoTurn(before, battle, outcome, wrongTaps);
      setBattle(t.state);
      ({ round: r, bonus } = t);
      won = t.state.won;
    }
    return moveOn(before, r, { bonus, won, wrongTaps, base, supers: charged?.meter.supers ?? 0 });
  };

  /** Each hop and fall in Volcano run, as it starts. A super jump saves its bonus star at once, like any super move. */
  const lavaMoved = (s: LavaState) => {
    const isSuper = s.meter.supers > lavaRef.current.meter.supers;
    setLava(s);
    const r = roundRef.current;
    if (isSuper && progress && r) changeProgress({ ...progress, cards: r.plan.cards, stars: progress.stars + 1 });
  };

  /** Bip is over a river: its word is reported, and the next river or the volcano comes. */
  const riverCrossed = () => {
    const before = roundRef.current;
    if (!before?.current || !progress) return;
    const { wrongTaps } = riverOutcome(lavaRef.current);
    const { round: r, state, bonus } = lavaTurn(before, lavaRef.current);
    if (r === before) return;
    setLava(state);
    return moveOn(before, r, { bonus, won: state.won, wrongTaps, base: progress, supers: state.meter.supers });
  };

  /** The round after an answer: saved, then the next question, a lesson or bonus sound first, or the win. */
  const moveOn = async (
    before: Round,
    r: Round,
    { bonus, won, wrongTaps, base, supers }: { bonus: string | null; won: boolean; wrongTaps: number; base: Progress; supers: number },
  ) => {
    // An egg round's book of babies is newer than the round-start progress: carry it, or this save would erase it.
    if (r.plan.cards !== before.plan.cards || base !== progress)
      saveProgress({ ...base, cards: r.plan.cards, ...(game === 'egg' ? { babies: bookRef.current } : {}) });
    setRound(r);
    setQKey((k) => k + 1);
    // The opponent falls, the ninja boss leaves, or Bip reaches the volcano, on the round's last question.
    if (won || !r.current) return finish(r, base, supers);
    const owed = lessonOwed(before, wrongTaps);
    if (owed) {
      setLesson(owed);
      setScreen('meet');
    } else if (bonus) {
      setTeaching(false);
      setMeetIdx(r.plan.meet.length - 1);
      setScreen('meet');
    }
  };

  /** The sound on the Meet the sound screen is done: the next one, or the game. */
  const metOne = () => {
    if (!plan) return;
    if (!lesson && meetIdx + 1 < plan.meet.length) {
      setMeetIdx(meetIdx + 1);
      setTeaching(false);
    } else setScreen('play');
    setLesson(null);
  };

  /** The level check, from the grown-ups page: a battle that finds the child's stage. Leaving it early saves nothing. */
  const beginCheck = () => {
    const c = progress && startCheck(progress.cards);
    if (!c) return;
    enterFullscreen();
    beep.tap();
    startRoundLines();
    setCheck(c);
    setBattle(startBattle(TRAINING_BOT));
    setEntered(false);
    setReward(null);
    setQKey((k) => k + 1);
    setScreen('check');
  };

  const answerLevel = async (_: Outcome, wrongTaps: number) => {
    if (!check?.current || !progress) return;
    const c = answerCheck(check, wrongTaps);
    setCheck(c);
    setQKey((k) => k + 1);
    if (c.current) {
      // How many questions are left is not known, so the hearts only ever shrink toward the last one.
      setBattle((b) => ({ ...b, opp: Math.max(1, b.opp * 0.88) }));
      return;
    }
    setBattle((b) => ({ ...b, opp: 0, won: true }));
    // However far the child got, there is a sticker, and stars for the questions as in any battle.
    const sticker = STICKERS[Math.floor(Math.random() * STICKERS.length)].id;
    const p = applyCheck(progress, c, new Date().toISOString());
    changeProgress({ ...p, tray: [...(p.tray ?? []), sticker], stars: p.stars + c.asked });
    setReward({ stars: c.asked, sticker });
  };

  /** A full word hatches a baby: the book is saved at once, so leaving home keeps it. */
  const hatch = () => {
    const h = hatchBaby(bookRef.current, false);
    bookRef.current = h.babies;
    setRoundBabies((b) => [...b, h.id]);
    const r = roundRef.current;
    if (progress && r) saveProgress({ ...progress, cards: r.plan.cards, babies: h.babies });
    return { id: h.id, isNew: h.isNew };
  };

  /** `progress` with this round's bonus stars already saved, and the super moves made. */
  const finish = async (r: Round, progress: Progress, supers: number) => {
    const { plan, clean } = r;
    const scored = r.scored.length || 1;
    // Volcano run pays a star for each rock, every other game one for each question.
    const earned = game === 'volcano' ? lavaRef.current.stars : r.asked;
    // A win: a random sticker for the tray, plus stars for the shop. Beating
    // a boss gives its own sticker, which nothing else gives.
    const ninjaWin = game === 'ninja';
    const trainWin = game === 'train' || game === 'egg';
    const eggWin = game === 'egg';
    const volcanoWin = game === 'volcano';
    const digWin = game === 'dig';
    const treasure = volcanoWin ? nextTreasure(progress.volcano?.found ?? []) : null;
    // An Egg hatch round ends with the golden egg's baby, not a sticker.
    const golden = eggWin ? hatchBaby(bookRef.current, true) : null;
    if (golden) bookRef.current = golden.babies;
    // A dig gives its skeleton as the sticker, and no random one.
    const sticker = digWin
      ? fossilStickerId(fossil.id)
      : treasure
        ? treasure.id
        : ninjaWin
          ? ninjaBoss.sticker
          : game === 'dino' && opponent.boss
            ? BOOMER_STICKER
          : STICKERS[Math.floor(Math.random() * STICKERS.length)].id;
    const p: Progress = {
      ...progress,
      cards: plan.cards,
      tray: eggWin ? progress.tray : [...(progress.tray ?? []), sticker],
      ...(eggWin ? { babies: bookRef.current } : {}),
      battles: ninjaWin || trainWin || volcanoWin || digWin ? progress.battles : recordWin(progress.battles, opponent, dinoPlace),
      ninja: ninjaWin ? recordNinjaWin(progress.ninja ?? emptyNinja(), ninjaBoss, ninjaPlace) : progress.ninja,
      ...(digWin ? { digs: recordDig(progress.digs ?? emptyDig(), fossil.id) } : {}),
      ...(treasure ? { volcano: recordVolcano(progress.volcano ?? emptyVolcano(), treasure) } : {}),
      sessions: plan.session,
      // In a spelling game only the sound cards say how well sounds are known; with none, a slower spelling round leaves it as it was.
      lastAccuracy: trainWin || volcanoWin ? (r.soundScored ? r.soundClean / r.soundScored : progress.lastAccuracy) : clean / scored,
      stars: progress.stars + earned,
      history: [
        ...progress.history,
        {
          session: plan.session,
          date: new Date().toISOString(),
          questions: r.asked,
          clean,
          minutes: Math.round((Date.now() - startedAt.current) / 60000),
        },
      ],
    };
    await saveProgress(p);
    setProgress(p);
    // The bonus stars are already in the count; the win screen adds them to the rest.
    if (golden) setEggReward({ stars: earned + supers, hatched: r.asked + 1, golden: { id: golden.id, isNew: golden.isNew } });
    else setReward({ stars: earned + supers, sticker });
  };

  const changeProgress = (p: Progress) => {
    setProgress(p);
    saveProgress(p);
  };
  /** Done after a game's prize: a trophy moment first when the road reached a new trophy, otherwise home.
   *  The count is saved as the moment opens, so a trophy is celebrated once even if the page closes during it. */
  const goHome = () => {
    stopSpeaking();
    const m = progress ? pendingTrophy(progress.cards, progress.trophies, progress.revealed ?? 0) : null;
    if (progress && m) {
      changeProgress({ ...progress, trophies: m.total, revealed: m.total });
      setTrophyMoment(m);
      setScreen('trophy');
    } else setScreen('home');
  };
  const goRoom = () => {
    stopSpeaking();
    setScreen('trophies');
  };
  const goMuseum = () => {
    stopSpeaking();
    setScreen('museum');
  };
  const goShop = () => {
    stopSpeaking();
    setScreen('shop');
    const goal = progress?.outfits?.goal ? outfitById(progress.outfits.goal) : undefined;
    say(goal && progress && progress.stars >= goal.price ? L.outfitReady() : L.shop());
  };
  const goScene = () => {
    stopSpeaking();
    setScreen('scene');
    say(L.scene());
  };

  const goNursery = () => {
    stopSpeaking();
    setScreen('nursery');
    say(L.nursery());
  };

  if (screen === 'loading' || !progress) return <div className="app" />;

  // A sound met this session is in both lists: count it once.
  const introduced = plan ? [...new Set([...introducedLetters(plan.cards), ...plan.meet])] : [];
  const card = plan && round?.current ? plan.cards[round.current.cardId] : null;

  return (
    <WornContext.Provider value={progress.outfits?.worn ?? NOT_WEARING}>
    <div className={`app ${screen === 'home' ? 'app-home' : ''}`}>
      <header>
        <span className="logo">Dinospell</span>
        <span className="stars">⭐ {progress.stars}</span>
        <GoalChip progress={progress} />
        <FullscreenButton />
        {screen === 'home' && <HoldGear onOpen={() => setScreen('parent')} />}
        {(screen === 'play' || screen === 'check' || screen === 'meet' || screen === 'shop' || screen === 'scene' || screen === 'museum' || screen === 'nursery' || screen === 'trophies') && (
          <button
            className="home-btn"
            aria-label="Home"
            onClick={() => {
              if (screen === 'play' || screen === 'meet' || (screen === 'check' && !reward)) {
                stopSpeaking();
                loadProgress().then(setProgress);
                setScreen('home');
              } else goHome(); // the picture, museum, nursery and shop are where a prize's other buttons lead
            }}
          >
            <HomeIcon />
          </button>
        )}
      </header>

      {screen === 'home' && (
        <main className="home">
          <div className="home-bip">
            <Bip mood="happy" size={300} fill />
          </div>
          <div className="home-games">
            <button className="play" onClick={() => startSession('dino')} aria-label="Play Dino Battle">
              <DinoIcon />
            </button>
            <button className="play play-ninja" onClick={() => startSession('ninja')} aria-label="Play Ninja Bip">
              <NinjaIcon />
            </button>
            <button className="play play-train" onClick={() => startSession('train')} aria-label="Play Letter train">
              <TrainIcon />
            </button>
            <button className="play play-volcano" onClick={() => startSession('volcano')} aria-label="Play volcano run">
              <VolcanoIcon />
            </button>
            <button className="play play-dig" onClick={() => startSession('dig')} aria-label="Play Fossil dig">
              <DigIcon />
            </button>
            <button className="play play-egg" onClick={() => startSession('egg')} aria-label="Play Egg hatch">
              <EggIcon />
            </button>
          </div>
          <div className="home-places">
            <button className="round shop-round" onClick={() => { enterFullscreen(); goShop(); }} aria-label="Sticker shop">
              <ShopIcon />
            </button>
            <button className="round scene-round" onClick={() => { enterFullscreen(); goScene(); }} aria-label="My picture">
              <PictureIcon />
            </button>
            <button className="round trophy-round" onClick={() => { enterFullscreen(); goRoom(); }} aria-label="Trophy room">
              <CupIcon />
            </button>
          </div>
        </main>
      )}

      {screen === 'check' && check && (
        <BattleShell
          check
          opponent={TRAINING_BOT}
          state={battle}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={check.current}
          qKey={qKey}
          introduced={lettersThrough(check.stage)}
          onAnswer={answerLevel}
          onMiss={() => {}}
          reward={reward}
          onHome={goHome}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'meet' && plan && !teaching && !lesson && (
        <TryFirst
          key={`try ${plan.meet[meetIdx]}`}
          letter={plan.meet[meetIdx]}
          introduced={introduced}
          bonus={plan.bonusFrom !== undefined && meetIdx >= plan.bonusFrom}
          onKnown={() => {
            if (roundRef.current) setRound(knewSound(roundRef.current, plan.meet[meetIdx]));
            metOne();
          }}
          onTeach={() => setTeaching(true)}
        />
      )}
      {screen === 'meet' && plan && (teaching || lesson) && (
        <MeetSound
          key={lesson ?? plan.meet[meetIdx]}
          letter={lesson ?? plan.meet[meetIdx]}
          training={meetIdx === 0 && !entered ? (game === 'volcano' ? 'volcano' : game === 'egg' ? 'eggs' : game !== 'train' && game !== 'dig') : false}
          onNext={() => {
            beep.tap();
            metOne();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'ninja' && (
        <NinjaShell
          key={plan.session}
          boss={ninjaBoss}
          beaten={progress.ninja?.beaten[ninjaBoss.id] ?? 0}
          place={ninjaPlace}
          newPlace={!(progress.ninja?.placesSeen ?? []).includes(ninjaPlace)}
          state={ninja}
          left={round?.queue.length ?? 0}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          onAnswer={answer}
          onMiss={() => setNinja(ninjaBump(ninjaRef.current).state)}
          power={meter.power}
          supers={meter.supers}
          reward={reward}
          onHome={goHome}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'train' && (
        <TrainShell
          key={plan.session}
          card={card}
          qKey={qKey}
          introduced={introduced}
          asked={round?.asked ?? 0}
          total={round ? roundLength(round) : 0}
          power={meter.power}
          supers={meter.supers}
          entered={entered}
          onEntered={() => setEntered(true)}
          onAnswer={answer}
          reward={reward}
          onHome={goHome}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'volcano' && (
        <LavaShell
          key={plan.session}
          View={River3D}
          state={lava}
          onState={lavaMoved}
          onCross={riverCrossed}
          found={progress.volcano?.found ?? []}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          reward={reward}
          onHome={goHome}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'dig' && (
        <DigShell
          key={plan.session}
          fossil={fossil}
          gold={goldDig}
          state={dig}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          onAnswer={answer}
          power={meter.power}
          supers={meter.supers}
          reward={reward}
          onHome={goHome}
          onMuseum={() => {
            enterFullscreen();
            goMuseum();
          }}
        />
      )}

      {screen === 'play' && plan && game === 'egg' && (
        <EggShell
          key={plan.session}
          card={card}
          qKey={qKey}
          introduced={introduced}
          asked={round?.asked ?? 0}
          total={round ? roundLength(round) : 0}
          babies={roundBabies}
          entered={entered}
          onEntered={() => setEntered(true)}
          onHatch={hatch}
          onAnswer={answer}
          power={meter.power}
          supers={meter.supers}
          reward={eggReward}
          onHome={goHome}
          onNursery={goNursery}
        />
      )}

      {screen === 'play' && plan && game === 'dino' && (
        <BattleShell
          key={plan.session}
          opponent={opponent}
          place={dinoPlace}
          newPlace={!(progress.battles.placesSeen ?? []).includes(dinoPlace)}
          beaten={progress.battles.beaten[opponent.id] ?? 0}
          state={battle}
          entered={entered}
          onEntered={() => setEntered(true)}
          card={card}
          qKey={qKey}
          introduced={introduced}
          onAnswer={answer}
          onMiss={() => setBattle((b) => bump(b))}
          power={meter.power}
          supers={meter.supers}
          reward={reward}
          onHome={goHome}
          onScene={() => {
            enterFullscreen();
            goScene();
          }}
        />
      )}

      {screen === 'trophy' && trophyMoment && (
        <TrophyMoment
          moment={trophyMoment}
          onDone={() => {
            setTrophyMoment(null);
            setScreen('home');
          }}
          onRoom={() => {
            setTrophyMoment(null);
            goRoom();
          }}
        />
      )}
      {screen === 'trophies' && <TrophyRoom progress={progress} onNursery={goNursery} onMuseum={goMuseum} />}
      {screen === 'museum' && <Museum digs={progress.digs ?? emptyDig()} />}
      {screen === 'shop' && <Shop progress={progress} onChange={changeProgress} onScene={goScene} />}
      {screen === 'nursery' && <Nursery babies={progress.babies ?? {}} />}
      {screen === 'scene' && <Scene progress={progress} onChange={changeProgress} onShop={goShop} />}

      {screen === 'parent' && (
        <Parent progress={progress} onChange={setProgress} onClose={() => setScreen('home')} onCheck={beginCheck} onUndoCheck={() => changeProgress(undoCheck(progress))} />
      )}
    </div>
    </WornContext.Provider>
  );
}

/** Goes back to full screen after Esc (or a swipe on a tablet) left it. Shown
 *  on every screen, and hidden while the game is full screen. Pressing play,
 *  the shop or the picture also goes full screen. */
function FullscreenButton() {
  const [full, setFull] = useState(isFullscreen);
  useEffect(() => onFullscreenChange(() => setFull(isFullscreen())), []);
  if (full || !fullscreenSupported()) return null;
  return (
    <button className="fs-btn" aria-label="Full screen" title="Full screen" onClick={enterFullscreen}>
      <FullscreenIcon />
    </button>
  );
}

/** Parent area: press and hold for 3 seconds so the child does not wander in. */
function HoldGear({ onOpen }: { onOpen: () => void }) {
  const t = useRef<number | undefined>(undefined);
  const [holding, setHolding] = useState(false);
  const start = () => {
    setHolding(true);
    t.current = window.setTimeout(onOpen, 3000);
  };
  const stop = () => {
    setHolding(false);
    window.clearTimeout(t.current);
  };
  return (
    <button
      className={`gear ${holding ? 'holding' : ''}`}
      aria-label="Grown-ups: press and hold"
      title="Grown-ups: press and hold for 3 seconds"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
    >
      ⚙
    </button>
  );
}
