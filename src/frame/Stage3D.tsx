// The 3D picture behind a framed game, with the flat game as the backup.
//
//   const s3 = useStage3D(() => import('../three/eggScene').then((m) => m.eggScene));
//   <GameFrame>
//     {s3.stage}
//     <FrameScene>{s3.mode !== 'on' && <TheFlatPicture />}</FrameScene>
//     <FrameAnswers>...the same answer buttons as ever...</FrameAnswers>
//   </GameFrame>
//   // a right answer, in its tap:  await s3.play?.fly(button, { object: slot });
//
// The picture is drawn behind the frame's scene and its answers both. The answer buttons stay
// where the frame puts them and stay real buttons: while 3D is on they turn see-through, and
// each has a 3D letter standing where it is (src/three/playHost.ts).
//
// `mode` is 'wait' while three.js loads, then 'on', or 'off' where there is no 3D: no WebGL
// (the tests' browser has none), a scene that failed to build, a game that asked for flat, or
// `?flat` in the page's address (for looking at the backup, and for the layout check).
// In 'wait' and 'off' the game draws its flat picture and its buttons look as they always did.
//
// A game whose picture cannot change halfway through a question passes `hold` while that is
// so: a scene that finishes loading meanwhile waits, and shows when `hold` is false again.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Play, PlayKit, PlayOpts, PlayScene } from '../three/playHost';
import './stage3d.css';

export type Mode3D = 'wait' | 'on' | 'off';

export interface Stage3D<S extends PlayScene> {
  mode: Mode3D;
  /** The running scene, once `mode` is 'on'. */
  play: Play<S> | null;
  /** The picture's place on the page: put it inside the GameFrame, before the scene and the answers. */
  stage: ReactElement | null;
}

export interface Stage3DOpts extends PlayOpts {
  /** Play flat, whatever the device can do. */
  off?: boolean;
  /** Not now: stay in 'wait', with the flat picture, until this is false. A scene already showing stays. */
  hold?: boolean;
}

/** `?flat` in the address: every game plays its flat backup. */
const askedFlat = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('flat');

/**
 * `load` brings the function that builds the game's scene, in a chunk of its own so three.js
 * stays out of the first screen. It is called once, when the game opens.
 */
export function useStage3D<S extends PlayScene>(load: () => Promise<(kit: PlayKit) => S>, opts: Stage3DOpts = {}): Stage3D<S> {
  const el = useRef<HTMLDivElement>(null);
  const loader = useRef(load);
  const [play, setPlay] = useState<Play<S> | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState<{ host: typeof import('../three/playHost'); make: (kit: PlayKit) => S } | null>(null);
  const { tiles, paint, hold = false } = opts;
  const [flat] = useState(askedFlat);
  const off = opts.off || flat;

  // Bring three.js and the scene's own code.
  useEffect(() => {
    if (off) return;
    let live = true;
    Promise.all([import('../three/playHost'), loader.current()])
      .then(([host, make]) => {
        if (!live) return;
        if (!host.webglOk()) throw new Error('no 3D here');
        setReady({ host, make });
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [off]);

  // Show it, once the game is ready for its picture to change.
  const wait = hold && !play;
  useEffect(() => {
    if (off || !ready || wait || !el.current) return;
    let mounted: Play<S>;
    try {
      mounted = ready.host.mountPlay(el.current, ready.make, { tiles, paint });
    } catch {
      setFailed(true);
      return;
    }
    setPlay(mounted);
    return () => {
      mounted.unmount();
      setPlay(null);
    };
  }, [off, ready, wait, tiles, paint]);

  const mode: Mode3D = off || failed ? 'off' : play ? 'on' : 'wait';
  return {
    mode,
    play: mode === 'on' ? play : null,
    stage: mode === 'off' ? null : <div className="gf-stage3d" ref={el} aria-hidden="true" />,
  };
}
