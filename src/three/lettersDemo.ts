import * as T from 'three';
import { makeBursts } from './bursts';
import { Director, cue, either, flourish, hold, pullBack, pushIn, skipOnTap, type Ending } from './director';
import { prop, rbox } from './kit';
import { LETTER_SHAPES, type LetterShapeName } from './letterShapes';
import { bip } from './models';
import { makePlace, type PlaceId } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { Actor, baseScene, blob, disposeScene, makeShow, shadows } from './show';

// The test scene for letters in a 3D scene, and the pattern a game copies. Bip stands beside
// a stone bench in one of the places; a right letter flies from its button to the next space
// on the bench and stays there, and a finished word gets a short show. The game itself does
// not load this: the test page under preview/letters does.
//
// How a game's scene meets the host (playHost.ts), in the order used below:
//   baseScene(), makePlace(...)        the lights, the ground and the scenery
//   new Director(kit.rig)              the host owns the camera; shows only move the rig
//   shape                              the body its answer letters take
//   frame(wide)                        what the scene's part of the screen must show
//   update(t, dt)                      its own clock, actors, shows and place
// The page then calls play.fly(button, { object: demo.space(i), size, keep: true }).

export interface LettersDemo extends PlayScene {
  /** The height of a letter's face once it is on the bench, in world units. */
  readonly size: number;
  /** Lay out the bench for a word: how wide each of its pieces is, as a part of its height. */
  setSpaces(wide: number[]): void;
  /** Where the letter for piece `i` lands. */
  space(i: number): T.Object3D;
  /** The show after the last letter. Settles when it is over, however it ended. */
  cheer(): Promise<Ending>;
  /** Bip's look: he thinks after a wrong tap. */
  mood(m: 'happy' | 'think' | 'cheer'): void;
}

const BIP_AT = new T.Vector3(-2.35, 0, 0.5);
const BENCH_AT = new T.Vector3(1.15, 0, 0);
const BENCH_W = 4.6;
const BENCH_H = 0.5;
const SIZE = 1.05;

export const lettersDemo =
  (opts: { place?: PlaceId; shape?: LetterShapeName } = {}) =>
  (kit: PlayKit): LettersDemo => {
    const { scene, key, floor } = baseScene();
    const place = makePlace(scene, opts.place ?? 'meadow');
    const show = makeShow(scene, kit.camera);
    const director = new Director(kit.rig, { calm: kit.calm });
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });
    const offTap = skipOnTap(kit.root, director);

    // Bip, turned a little toward the viewer.
    const rig = bip();
    rig.root.scale.setScalar(0.9);
    scene.add(rig.root);
    const B = new Actor(rig, BIP_AT, Math.PI - 0.5, new T.Vector3(1, 0, 0));
    rig.mood?.('happy');

    // The bench the word is built on.
    const bench = new T.Group();
    bench.position.copy(BENCH_AT);
    scene.add(bench);
    rbox(bench, BENCH_W, BENCH_H, 1.3, 0.14, prop('#c9bfae'), 0, BENCH_H / 2, 0).castShadow = true;
    rbox(bench, BENCH_W - 0.5, 0.1, 1.0, 0.04, prop('#e3dccd'), 0, BENCH_H + 0.03, 0);
    const spaces: T.Object3D[] = [];
    const marks: T.Mesh[] = [];
    const markMat = prop('#a89f90');

    const blobs = [blob(2.6), blob(5.6)];
    blobs[0].position.set(BIP_AT.x, 0.05, BIP_AT.z);
    blobs[1].position.set(BENCH_AT.x, 0.05, BENCH_AT.z + 0.1);
    scene.add(...blobs);

    const wordAt = new T.Vector3(BENCH_AT.x, BENCH_H + SIZE * 0.6, 0.4);
    const between = new T.Vector3(0.4, 1.4, 0);

    return {
      scene,
      shape: LETTER_SHAPES[opts.shape ?? 'egg'](),
      size: SIZE,
      // Bip and the bench, with room over their heads.
      frame: (wide) => ({ at: new T.Vector3(0, wide < 1 ? 1.5 : 1.35, 0), fit: [8.4, 4.1] }),
      update(_t, dt) {
        const t = show.tick(dt);
        B.update(t);
        director.tick(dt);
        place.update(dt, kit.camera);
      },
      setShadows: (on) => shadows(key, floor, blobs, on),
      setSpaces(wide) {
        for (const s of spaces) s.removeFromParent();
        for (const m of marks) {
          m.removeFromParent();
          m.geometry.dispose();
        }
        spaces.length = marks.length = 0;
        const GAP = 0.16;
        const total = wide.reduce((sum, w) => sum + w * SIZE, 0) + GAP * (wide.length - 1);
        // A long word shrinks to fit the bench.
        const k = Math.min(1, (BENCH_W - 0.7) / total);
        let x = (-total * k) / 2;
        for (const w of wide) {
          const span = w * SIZE * k;
          const s = new T.Object3D();
          // A landed letter leans back a little against nothing at all, like a card on a shelf.
          s.position.set(x + span / 2, BENCH_H + 0.08 + (SIZE * k) / 2, 0.42);
          s.rotation.x = -0.1;
          s.userData.size = SIZE * k;
          bench.add(s);
          spaces.push(s);
          // A mark on the bench where it will stand.
          const m = rbox(bench, span * 0.9, 0.05, 0.34 * k, 0.02, markMat, x + span / 2, BENCH_H + 0.09, 0.3);
          marks.push(m);
          x += span + GAP * k;
        }
      },
      space: (i) => spaces[Math.min(i, spaces.length - 1)],
      mood: (m) => rig.mood?.(m),
      cheer: () =>
        director.play([
          pushIn(0.45, 0.82, between),
          flourish(() => void bursts.stars(wordAt)),
          either(
            cue(() => void B.play('cheer')),
            cue(() => rig.mood?.('cheer')),
          ),
          hold(0.7),
          flourish(() => void bursts.sparkles(wordAt, { size: 1.2 })),
          pullBack(0.5),
          cue(() => rig.mood?.('happy')),
        ]),
      dispose() {
        offTap();
        director.close();
        show.end();
        B.stop();
        place.dispose();
        disposeScene(scene);
      },
    };
  };
