import Dexie, { type Table } from 'dexie';
import { emptyProgress, type Progress } from './engine/session';

// Progress is kept only in this browser, in IndexedDB. Nothing is sent anywhere.

interface Row {
  key: string;
  value: Progress;
}

class DinospellDB extends Dexie {
  kv!: Table<Row, string>;
  constructor() {
    super('dinospell');
    this.version(1).stores({ kv: 'key' });
  }
}

const db = new DinospellDB();
const KEY = 'progress';

export async function loadProgress(): Promise<Progress> {
  try {
    const row = await db.kv.get(KEY);
    return row?.value ?? emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export async function saveProgress(p: Progress): Promise<void> {
  await db.kv.put({ key: KEY, value: p });
}

export async function resetProgress(): Promise<Progress> {
  const p = emptyProgress();
  await saveProgress(p);
  return p;
}

/** Download a backup file of progress. */
export function exportProgress(p: Progress): void {
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dinospell-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importProgress(file: File): Promise<Progress> {
  const p = JSON.parse(await file.text()) as Progress;
  if (p.version !== 1 || typeof p.sessions !== 'number' || typeof p.cards !== 'object') {
    throw new Error('That file is not a Dinospell backup.');
  }
  await saveProgress(p);
  return p;
}
