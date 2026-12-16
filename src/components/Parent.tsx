import { useRef } from 'react';
import { ALL_SOUNDS, showLetter } from '../content';
import { weakest } from '../engine/scheduler';
import type { Progress } from '../engine/session';
import { exportProgress, importProgress, resetProgress } from '../storage';

const BOX_LABEL = ['New', 'Weak', 'Shaky', 'Getting there', 'Strong', 'Mastered'];

/** Milestone 1 parent view. The full dashboard comes in milestone 5. */
export function Parent({
  progress,
  onChange,
  onClose,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onClose: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const cards = Object.values(progress.cards);
  const last = progress.history.slice(-5).reverse();
  return (
    <main className="parent">
      <h1>Grown-ups</h1>
      <p>
        {progress.sessions} sessions played · {progress.battles.wins} battles won · {progress.ninja?.wins ?? 0} Ninja Bip missions won · last session {progress.lastAccuracy === null ? '—' : `${Math.round(progress.lastAccuracy * 100)}% with no help`}
      </p>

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
      <button className="close" onClick={onClose}>
        Back to the game
      </button>
    </main>
  );
}
