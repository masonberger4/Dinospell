// Prints every line Bip says as JSON, for scripts/make_voice.py.
import { allLines, lineKey } from '../src/lines';

const seen = new Set<string>();
const out = allLines()
  .filter((l) => !seen.has(lineKey(l)) && seen.add(lineKey(l)))
  .map((l) => ({ key: lineKey(l), text: l.text, slow: !!l.slow, pure: !!l.pure }));
console.log(JSON.stringify(out, null, 1));
