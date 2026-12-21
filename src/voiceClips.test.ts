// Intent (a bug fixed here): every line Bip says plays in his one recorded voice. The Trophy room's
// lines played in the browser's speech voice because its pull request merged before the Make Bip's
// voice workflow had committed their clips, and nothing on the pull request waited for them.
// The clip list is the game's own public/voice/manifest.json and the clips on disk.
import { describe, expect, it } from 'vitest';
import manifest from '../public/voice/manifest.json';
import { allLines, lineKey } from './lines';

const clips: Record<string, string> = manifest;
/** The clip files in public/voice, by file name. The glob only lists them; nothing is loaded. */
const onDisk = new Set(Object.keys(import.meta.glob('../public/voice/*.mp3')).map((path) => path.split('/').pop()));

describe('Bip’s voice clips', () => {
  it('every line Bip says has a recorded clip, so none falls back to the browser voice', () => {
    const missing = allLines()
      .map(lineKey)
      .filter((key) => !onDisk.has(clips[key]));
    expect(
      [...new Set(missing)],
      'These lines have no clip in public/voice. Push the branch: the Make Bip\u2019s voice workflow makes them and commits them to it.',
    ).toEqual([]);
  });
});
