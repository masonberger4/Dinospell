import { useRef } from 'react';
import { ALL_SOUNDS, STAGES, showLetter } from '../content';
import { weakest } from '../engine/scheduler';
import { CHECK_MAX, metThrough } from '../engine/check';
import { readingStage, type Progress } from '../engine/session';
import { needsHomeScreenSteps, SHARE_STEP, shareRoute } from '../fullscreen';
import { learned, trophies as trophiesOf, TROPHY_COUNT } from '../engine/road';
import { totalHatched } from '../egg/babies';
import { exportProgress, importProgress, resetProgress } from '../storage';

const BOX_LABEL = ['New', 'Weak', 'Shaky', 'Getting there', 'Strong', 'Mastered'];

/** Milestone 1 parent view. The full dashboard comes in milestone 5. */
export function Parent({
  progress,
  onChange,
  onClose,
  onCheck,
  onUndoCheck,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onClose: () => void;
  /** Start the level check. */
  onCheck: () => void;
  onUndoCheck: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const cards = Object.values(progress.cards);
  const last = progress.history.slice(-5).reverse();
  const reading = readingStage(progress.cards);
  return (
    <main className="parent">
      <h1>Grown-ups</h1>
      <p>
        {progress.sessions} sessions played · {progress.battles.wins} battles won · {progress.ninja?.wins ?? 0} Ninja Bip missions won · {progress.digs?.wins ?? 0} fossil digs · {totalHatched(progress.babies ?? {})} babies hatched · last session {progress.lastAccuracy === null ? '—' : `${Math.round(progress.lastAccuracy * 100)}% with no help`}
      </p>

      <p>Reading trophies: {trophiesOf(progress.cards)} of {TROPHY_COUNT} ({learned(progress.cards)} sounds and words)</p>

      <h2>Level check</h2>
      {metThrough(progress.cards) === STAGES.length ? (
        <p>Every sound and word has been met, so there is nothing left to check.</p>
      ) : (
        <>
          <p>
            A short battle that finds what your child already knows, so the game can skip ahead. It takes up to {CHECK_MAX}{' '}
            questions, with no timer. Let your child answer alone: help would place them too high. It never takes progress away.
          </p>
          <button className="check-start" onClick={onCheck}>
            Start the level check
          </button>
        </>
      )}
      {progress.check && (
        <div className="check-result">
          <p>
            Last check, {new Date(progress.check.date).toLocaleDateString()}: {progress.check.right} of {progress.check.questions} right on the
            first tap.{' '}
            {progress.check.stage === 0 ? 'The game carries on from the first sounds.' : `Knows the sounds and words up to stage ${progress.check.stage} of ${STAGES.length}.`}{' '}
            {Object.keys(progress.check.marked).length} sounds and words were newly marked as known.
          </p>
          <button
            onClick={() => {
              if (confirm('Undo the level check? Sounds and words it marked go back to how they were, except any practiced since.')) onUndoCheck();
            }}
          >
            Undo the level check
          </button>
        </div>
      )}

      <h2>Sounds</h2>
      <div className="grid">
        {ALL_SOUNDS.map((s) => {
          const c = progress.cards[`sound:${s.letter}`];
          const box = c?.seen ? c.box : -1;
          return (
            <div key={s.letter} className={`cell box${box}`} title={box < 0 ? 'Not met yet' : BOX_LABEL[box]}>
              {showLetter(s.letter)}
            </div>
          );
        })}
      </div>
      <p className="legend">
        <span className="cell box-1">·</span> not met <span className="cell box0">·</span> new or forgotten{' '}
        <span className="cell box1">·</span> weak <span className="cell box2">·</span> shaky{' '}
        <span className="cell box3">·</span> getting there <span className="cell box4">·</span> strong{' '}
        <span className="cell box5">·</span> mastered
      </p>

      <h2>Words</h2>
      <p>{reading === null ? 'No words met yet.' : `Reading stage ${reading} words now.`}</p>
      {STAGES.map((st) => (
        <div key={st.n} className="stage-words">
          <span className="stage-name">Stage {st.n}</span>
          <div className="grid">
            {st.words.map((w) => {
              const c = progress.cards[`read:${w}`];
              const box = c?.seen ? c.box : -1;
              return (
                <div key={w} className={`cell word box${box}`} title={box < 0 ? 'Not met yet' : BOX_LABEL[box]}>
                  {w}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <h2>Spelling</h2>
      <p>Words spelled on Letter train and Egg hatch, tracked apart from reading.</p>
      {STAGES.map((st) => (
        <div key={st.n} className="stage-words">
          <span className="stage-name">Stage {st.n}</span>
          <div className="grid">
            {st.words.map((w) => {
              const c = progress.cards[`spell:${w}`];
              const box = c?.seen ? c.box : -1;
              return (
                <div key={w} className={`cell word box${box}`} title={box < 0 ? 'Not met yet' : BOX_LABEL[box]}>
                  {w}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <h2>Practise these off-screen</h2>
      <p>{weakest(cards, 10).map((c) => c.target).join(', ') || 'Nothing yet.'}</p>

      <h2>Recent sessions</h2>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Questions</th>
            <th>No help</th>
            <th>Minutes</th>
          </tr>
        </thead>
        <tbody>
          {last.map((h) => (
            <tr key={h.session}>
              <td>{new Date(h.date).toLocaleString()}</td>
              <td>{h.questions}</td>
              <td>{h.clean}</td>
              <td>{h.minutes}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {needsHomeScreenSteps() && (
        <section className="fs-steps" aria-label="Full screen steps">
          <h2>Full screen</h2>
          <p>This browser cannot make Dinospell full screen. Adding it to the Home Screen opens it with no browser bars.</p>
          <ol>
            <li>{SHARE_STEP[shareRoute()]}</li>
            <li>Tap Add to Home Screen, then tap Add.</li>
            <li>Open Dinospell from its new icon on the Home Screen.</li>
          </ol>
          <p>
            The Home Screen app keeps its own progress, separate from this browser. Use Download backup here first,
            then Restore backup inside the Home Screen app (both are under Backup below).
          </p>
        </section>
      )}

      <h2>Backup</h2>
      <p>Progress is saved only in this browser on this computer.</p>
      <div className="row">
        <button onClick={() => exportProgress(progress)}>Download backup</button>
        <button onClick={() => file.current?.click()}>Restore backup</button>
        <input
          ref={file}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              onChange(await importProgress(f));
            } catch (err) {
              alert((err as Error).message);
            }
          }}
        />
        <button
          onClick={async () => {
            if (confirm('Erase all progress? This cannot be undone.')) onChange(await resetProgress());
          }}
        >
          Reset progress
        </button>
      </div>

      <h2>Credits</h2>
      <p className="credits">
        Most of the letter sounds are a person's recordings from{' '}
        <a href="https://github.com/XPRIZE/GLEXP-Team-KitkitSchool" target="_blank" rel="noreferrer">
          Kitkit School
        </a>
        , Copyright 2018 Enuma, Inc, used under the{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          Creative Commons Attribution 4.0 International License
        </a>{' '}
        and the{' '}
        <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noreferrer">
          Apache License 2.0
        </a>
        . Each was cut to the sound, leveled and saved as MP3. Enuma does not endorse this game. The other letter
        sounds and Bip's voice are made with the open{' '}
        <a href="https://github.com/hexgrad/kokoro" target="_blank" rel="noreferrer">
          Kokoro
        </a>{' '}
        voice model (Apache License 2.0).{' '}
        <a href="sounds/index.html" target="_blank" rel="noreferrer">
          Hear every letter sound
        </a>{' '}
        and see which are recordings.
      </p>
      <button className="close" onClick={onClose}>
        Back to the game
      </button>
    </main>
  );
}
