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
// (the tests' browser has none), a scene that failed to build, or a game that asked for flat.
// In 'wait' and 'off' the game draws its flat picture and its buttons look as they always did.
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
}

/**
 * `load` brings the function that builds the game's scene, in a chunk of its own so three.js
 * stays out of the first screen. It is called once, when the game opens.
 */
export function useStage3D<S extends PlayScene>(load: () => Promise<(kit: PlayKit) => S>, opts: Stage3DOpts = {}): Stage3D<S> {
  const el = useRef<HTMLDivElement>(null);
  const loader = useRef(load);
  const [play, setPlay] = useState<Play<S> | null>(null);
  const [failed, setFailed] = useState(false);
  const { off = false, tiles, paint } = opts;

  useEffect(() => {
    if (off) return;
    let live = true;
    let mounted: Play<S> | null = null;
    Promise.all([import('../three/playHost'), loader.current()])
      .then(([host, make]) => {
        if (!live || !el.current) return;
        if (!host.webglOk()) throw new Error('no 3D here');
        mounted = host.mountPlay(el.current, make, { tiles, paint });
        setPlay(mounted);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      mounted?.unmount();
      setPlay(null);
    };
  }, [off, tiles, paint]);

  const mode: Mode3D = off || failed ? 'off' : play ? 'on' : 'wait';
  return {
    mode,
    play: mode === 'on' ? play : null,
    stage: mode === 'off' ? null : <div className="gf-stage3d" ref={el} aria-hidden="true" />,
  };
}
