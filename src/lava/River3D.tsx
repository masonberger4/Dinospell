import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { showLetter } from '../content';
import { FrameAnswers, FrameScene, GameFrame } from '../frame/GameFrame';
import { useStage3D } from '../frame/Stage3D';
import type { RiverScene } from '../three/riverScene';
import { WornContext } from '../wornContext';
import type { RiverViewProps } from './river';
import { RiverFlat, RiverPicture } from './RiverFlat';
import './river3d.css';

/** Seconds a letter takes from its button to its rock: it is there just before Bip is. */
const FLY = 0.4;

/**
 * Lava river in 3D: the same props as RiverFlat, drawn by src/three/riverScene.ts behind the
 * shared game frame. The letters to choose from stay real buttons, each with a stone standing
 * where it is. Without 3D it is RiverFlat.
 */
export function River3D(p: RiverViewProps) {
  const worn = useContext(WornContext);
  // Read once: the scene is built when the game opens, and he does not change clothes in it.
  const look = useMemo(() => worn, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s3 = useStage3D<RiverScene>(() =>
    import('../three/riverScene').then((m) => m.riverScene({ worn: look, label: showLetter, font: getComputedStyle(document.body).fontFamily })),
  );
  const play = s3.play;
  const tapped = useRef<{ letter: string; el: HTMLElement } | null>(null);
  const before = useRef<(string | null)[]>([]);

  // Before the paint, so the letter leaves its button in the frame its rock gets it.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = p.rocks.map((r) => r.letter);
    if (!play) return;
    play.scene.set(p);
    const tap = tapped.current;
    if (!tap || p.act === 'stand') return;
    const i = p.rocks.findIndex((r, k) => r.letter === tap.letter && !was[k]);
    const face = play.scene.face(i);
    if (!face) return;
    tapped.current = null;
    play.scene.await(i, play.fly(tap.el, { object: face, size: face.userData.size, dur: FLY }));
  });

  // The letters on the rocks are painted: paint them again if the page's font comes late.
  useLayoutEffect(() => {
    if (!play || !document.fonts?.addEventListener) return;
    const again = () => play.scene.redraw();
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  }, [play]);

  if (s3.mode === 'off') return <RiverFlat {...p} />;
  return (
    <GameFrame className="river3d">
      {s3.stage}
      <FrameScene>
        {s3.mode === 'wait' && (
          <div className="river">
            <RiverPicture {...p} />
          </div>
        )}
      </FrameScene>
      <FrameAnswers>
        {p.speaker}
        {/* A new river, a new box: the frame sizes the letters for the fullest its box has been. */}
        <div key={p.river} className="choices">
          {p.choices.map((c) =>
            // Falling with Bip: only its place is kept, and it comes back as a new button.
            c.state === 'out' ? (
              <span key={c.id} className="tile river3d-out" aria-hidden="true">
                {showLetter(c.letter)}
              </span>
            ) : (
              <button
                key={c.id}
                className={`tile ${c.state === 'faded' ? 'faded' : ''} ${c.glow ? 'glow' : ''}`}
                onClick={(e) => {
                  tapped.current = { letter: c.letter, el: e.currentTarget };
                  p.onPick(c.id);
                }}
              >
                {showLetter(c.letter)}
              </button>
            ),
          )}
        </div>
      </FrameAnswers>
    </GameFrame>
  );
}
