// Placeholder voice for milestone 1: the browser's built-in speech, pitched up
// to sound like a friendly little robot. Milestone 2 replaces this with
// pre-generated clips (free Kokoro voice + light robot effect) and clean
// human recordings of the pure sounds.

let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const us = voices.filter((v) => v.lang === 'en-US');
  return (
    us.find((v) => /samantha|aria|jenny|google us english/i.test(v.name)) ?? us[0] ?? voices[0] ?? null
  );
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  voice = pickVoice();
  window.speechSynthesis.onvoiceschanged = () => {
    voice = pickVoice();
  };
}

/** Speak a line in Bip's voice. Resolves when finished (or after a timeout). */
export function say(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = 'en-US';
    u.pitch = 1.7;
    u.rate = opts.slow ? 0.7 : 0.95;
    const done = () => resolve();
    u.onend = done;
    u.onerror = done;
    setTimeout(done, 8000);
    window.speechSynthesis.speak(u);
  });
}

export function stopSpeaking(): void {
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

export const beep = {
  tap: () => tone(660, 0, 0.08),
  yes: () => {
    tone(523, 0, 0.12, 'triangle', 0.12);
    tone(784, 0.12, 0.18, 'triangle', 0.12);
  },
  oops: () => tone(220, 0, 0.18, 'sine', 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.12)),
};
