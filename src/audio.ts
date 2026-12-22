import { lineKey, plainText, type Line, type Speech } from './lines';

// Bip's voice: pre-made Kokoro clips (natural voice, no effect), with the
// browser's built-in speech as a backup for any line without a clip.
// Words the child learns play from public/words (scripts/make_words.py).
// Pure letter sounds play clean clips from public/sounds (scripts/import_kitkit.py).

let voice: SpeechSynthesisVoice | null = null;

/** Clearest voices first: Edge's "Natural" voices, then Chrome's Google voice, then macOS voices. */
const PREFERRED = [/natural/i, /google us english/i, /\b(aria|jenny|ava|samantha|allison|susan)\b/i];

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const us = voices.filter((v) => v.lang.replace('_', '-') === 'en-US');
  for (const re of PREFERRED) {
    const v = us.find((x) => re.test(x.name));
    if (v) return v;
  }
  return us[0] ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  voice = pickVoice();
  window.speechSynthesis.onvoiceschanged = () => {
    voice = pickVoice();
  };
}

// Recorded clips (made ahead of time by scripts/make_voice.py) are listed in
// public/voice/manifest.json. Lines without a clip fall back to the browser voice.
let manifest: Record<string, string> = {};
const manifestReady = fetch('./voice/manifest.json', { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : {}))
  .then((m) => {
    manifest = m;
  })
  .catch(() => {});

/** Clip URL with its content hash, so a re-made clip is fetched fresh after a deploy. */
function clipUrl(dir: 'sounds' | 'voice' | 'words', file: string): string {
  const v = __AUDIO_VERSIONS__[dir][file];
  return v ? `./${dir}/${file}?v=${v}` : `./${dir}/${file}`;
}

let current: HTMLAudioElement | null = null;

/** Goes up with every say() and stopSpeaking(): a say whose id is no longer current plays nothing more. */
let speechId = 0;

/**
 * Milliseconds to wait between two lines. The clips add a little silence of their own (about 0.1 s
 * at each end of Bip's, 0.15 s before a word or letter sound), so the pause heard is longer.
 */
export function gapBetween(before: Line, after: Line): number {
  if (before.pure) return 450; // room for the letter sound to stand alone
  if (after.pure) return 200; // "This letter says:" leads straight into the sound
  if (after.word) return 100; // "Which word says:" leads straight into the word
  return 250; // one sentence, a breath, the next
}

/** Speak in Bip's voice: one line, or several in a row. Resolves when finished, or when stopped. */
export async function say(speech: Speech): Promise<void> {
  // The id is taken after this wait, not at the call: when a press swaps
  // screens, the old screen unmounts and calls stopSpeaking after the new
  // screen has called say(), and that stop must not end the new say.
  await manifestReady;
  stopSpeaking();
  const id = speechId;
  const lines = Array.isArray(speech) ? speech : [speech];
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, gapBetween(lines[i - 1], lines[i])));
    // Checked after the gap: a stop or a newer say can come during it, and
    // this say must not play its next line over the newer one.
    if (id !== speechId) return;
    await sayLine(lines[i], id);
  }
}

async function sayLine(line: Line, id: number): Promise<void> {
  if (line.clip) {
    const ok = await playClip(clipUrl('sounds', `${line.clip}.mp3`));
    if (ok && line.twice && id === speechId) {
      await new Promise((r) => setTimeout(r, 650));
      if (id === speechId) await playClip(clipUrl('sounds', `${line.clip}.mp3`));
    }
    // A pure sound is never read by the browser voice: it would say the letter's name.
    if (ok || line.pure) return;
  }
  if (line.word && (await playClip(clipUrl('words', `${line.word}.mp3`)))) return;
  const file = manifest[lineKey(line)];
  if (file) {
    const ok = await playClip(clipUrl('voice', file));
    if (ok) return;
  }
  return speak(plainText(line.text), line.pure);
}

function playClip(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const a = new Audio(src);
    current = a;
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.onpause = () => done(true);
    a.play().catch(() => done(false));
    setTimeout(() => done(true), 15000);
  });
}

function speak(text: string, slow?: boolean): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = 'en-US';
    u.pitch = 1;
    u.rate = slow ? 0.65 : 0.85;
    const done = () => resolve();
    u.onend = done;
    u.onerror = done;
    setTimeout(done, 8000);
    window.speechSynthesis.speak(u);
  });
}

/** Stop Bip now: the line playing is cut and the rest of its say never plays. */
export function stopSpeaking(): void {
  speechId++;
  if (current) {
    current.pause();
    current = null;
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

// Short robot beeps for taps and celebrations, made with Web Audio.
let ctx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.06) {
  ctx ??= new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur);
}

/** A tone that slides from one pitch to another. */
function slide(from: number, to: number, start: number, dur: number, type: OscillatorType, vol: number) {
  ctx ??= new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = ctx.currentTime + start;
  o.type = type;
  o.frequency.setValueAtTime(from, t0);
  o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur);
}

/** A burst of noise through a filter: sand brushing and rock crumbling. */
function noise(freq: number, start: number, dur: number, type: BiquadFilterType, vol: number) {
  ctx ??= new AudioContext();
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + start;
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

let lastBrush = 0;

/** Battle sound effects: short and friendly, never scary. */
export const sfx = {
  zap: () => {
    slide(300, 1400, 0, 0.35, 'sawtooth', 0.05);
    slide(600, 2400, 0.05, 0.3, 'square', 0.03);
  },
  whoosh: () => slide(200, 900, 0, 0.5, 'triangle', 0.1),
  roar: () => {
    slide(110, 70, 0, 0.7, 'sawtooth', 0.07);
    slide(165, 90, 0, 0.7, 'square', 0.04);
  },
  hit: () => {
    slide(500, 120, 0, 0.18, 'square', 0.06);
    tone(1200, 0.05, 0.08, 'triangle', 0.05);
  },
  boing: () => {
    slide(180, 420, 0, 0.15, 'sine', 0.14);
    slide(420, 160, 0.15, 0.2, 'sine', 0.12);
  },
  shield: () => slide(800, 1600, 0, 0.25, 'sine', 0.08),
  stomp: () => {
    slide(90, 50, 0, 0.18, 'sine', 0.2);
    slide(90, 50, 0.35, 0.18, 'sine', 0.2);
  },
  /** The meter's pip `n` (1 to 3) fills: a chime a step higher than the last. */
  pip: (n: number) => tone([784, 988, 1175][Math.min(Math.max(n, 1), 3) - 1], 0, 0.22, 'triangle', 0.08),
  sparkle: () => [1319, 1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.15, 'triangle', 0.06)),
  chomp: () => {
    slide(260, 120, 0, 0.09, 'square', 0.09);
    tone(90, 0.07, 0.08, 'square', 0.08);
  },
  pew: () => slide(1800, 420, 0, 0.12, 'square', 0.04),
  rocket: () => {
    slide(140, 520, 0, 0.6, 'sawtooth', 0.05);
    slide(300, 900, 0.05, 0.5, 'triangle', 0.05);
  },
  charge: () => slide(200, 1600, 0, 0.7, 'triangle', 0.07),
  freeze: () => [2637, 2093, 2349, 1760, 1976].forEach((f, i) => tone(f, i * 0.06, 0.2, 'sine', 0.06)),
  boom: () => {
    slide(120, 40, 0, 0.35, 'sine', 0.25);
    slide(200, 60, 0, 0.2, 'square', 0.04);
  },
  pop: () => slide(500, 1200, 0, 0.07, 'sine', 0.1),
  click: () => tone(1500, 0, 0.04, 'square', 0.05),
  spring: () => {
    slide(300, 900, 0, 0.18, 'sine', 0.1);
    slide(900, 300, 0.2, 0.2, 'sine', 0.08);
  },
  clank: () => {
    tone(180, 0, 0.1, 'square', 0.08);
    tone(1100, 0, 0.07, 'triangle', 0.06);
    slide(300, 90, 0.02, 0.12, 'sine', 0.12);
  },
  chug: () => [0, 0.22, 0.44, 0.66].forEach((t) => slide(220, 90, t, 0.12, 'sawtooth', 0.05)),
  whistle: () => {
    slide(900, 1200, 0, 0.18, 'sine', 0.08);
    slide(1200, 1000, 0.18, 0.5, 'sine', 0.08);
  },
  /** Fossil dig: sand brushing, at most once every 90 ms however fast the finger moves. */
  brush: () => {
    const now = performance.now();
    if (now - lastBrush < 90) return;
    lastBrush = now;
    noise(3200, 0, 0.09, 'bandpass', 0.05);
  },
  /** A buried tile comes clear. */
  tink: () => {
    tone(2093, 0, 0.12, 'triangle', 0.07);
    tone(3136, 0.06, 0.16, 'sine', 0.05);
  },
  /** A wrong tile turns to rock. */
  crumble: () => {
    noise(500, 0, 0.3, 'lowpass', 0.18);
    slide(160, 70, 0, 0.25, 'triangle', 0.08);
  },
  crack: () => {
    tone(1800, 0, 0.03, 'square', 0.07);
    slide(900, 300, 0.02, 0.1, 'sawtooth', 0.04);
    tone(1400, 0.08, 0.03, 'square', 0.05);
  },
  cheep: () => {
    slide(1500, 2500, 0, 0.1, 'sine', 0.1);
    slide(1800, 2800, 0.14, 0.12, 'sine', 0.1);
  },
  /** Lava river: Bip plops into the lava. A deep, round plop with a soft splash and three bubbles. */
  splash: () => {
    slide(420, 110, 0, 0.18, 'sine', 0.2);
    noise(1100, 0.06, 0.45, 'lowpass', 0.16);
    [0.3, 0.42, 0.54].forEach((t, i) => slide(240 + i * 70, 520 + i * 110, t, 0.09, 'sine', 0.08));
  },
  /** Lava river: Bip pops back out with a puff of steam. */
  steamPop: () => {
    slide(320, 1100, 0, 0.1, 'sine', 0.16);
    noise(4200, 0.07, 0.5, 'bandpass', 0.1);
  },
  /** Lava river: a heart goes. Two soft notes stepping down, gentler than a wrong-answer buzz. */
  heartLost: () => {
    tone(659, 0, 0.18, 'sine', 0.09);
    tone(494, 0.15, 0.3, 'sine', 0.09);
  },
  thunder: () => {
    slide(900, 200, 0, 0.12, 'sawtooth', 0.05);
    slide(1200, 150, 0.12, 0.15, 'sawtooth', 0.05);
    slide(100, 50, 0.25, 0.4, 'sine', 0.15);
  },
};

export const beep = {
  tap: () => tone(660, 0, 0.08),
  yes: () => {
    tone(523, 0, 0.12, 'triangle', 0.12);
    tone(784, 0.12, 0.18, 'triangle', 0.12);
  },
  oops: () => tone(220, 0, 0.18, 'sine', 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.12)),
};
