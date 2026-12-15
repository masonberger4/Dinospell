// Full screen for laptops and tablets (Chrome, Edge, Fire tablet Silk).
// Browsers only allow entering full screen from a tap or click, so the game
// asks for it when the child presses a home-screen button.
// When the game is opened from a home-screen icon, the manifest already
// starts it full screen and these calls do nothing.

type FsDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = document as FsDoc;

export function fullscreenSupported(): boolean {
  return !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
}

export function isFullscreen(): boolean {
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;
  // Launched from a home-screen icon with display: fullscreen.
  return window.matchMedia?.('(display-mode: fullscreen)').matches ?? false;
}

export function enterFullscreen(): void {
  if (isFullscreen() || !fullscreenSupported()) return;
  const el = document.documentElement as FsEl;
  try {
    const r = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.();
    // A refusal (e.g. not from a tap) is harmless: the game still works.
    if (r && 'catch' in r) r.catch(() => {});
  } catch {
    /* ignore */
  }
}

export function exitFullscreen(): void {
  try {
    const r = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.();
    if (r && 'catch' in r) r.catch(() => {});
  } catch {
    /* ignore */
  }
}

export function onFullscreenChange(cb: () => void): () => void {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
  };
}
