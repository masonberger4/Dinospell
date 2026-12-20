// Full screen for laptops and tablets (Chrome, Edge, Fire tablet Silk).
// Browsers only allow entering full screen from a tap or click, so the game
// asks for it when a button is pressed (play, shop, picture or full screen).
// When the game is opened from a home-screen icon, the manifest already
// starts it full screen and these calls do nothing.

type FsDoc = Document & {
  webkitFullscreenElement?: Element | null;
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

export function onFullscreenChange(cb: () => void): () => void {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  // The browser's own full screen (F11) fires no fullscreenchange; it shows
  // only as a change of display-mode.
  const mode = window.matchMedia?.('(display-mode: fullscreen)');
  mode?.addEventListener?.('change', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
    mode?.removeEventListener?.('change', cb);
  };
}

/** True inside an icon opened from the Home Screen (iPhone sets navigator.standalone). */
export function isHomeScreenApp(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    (window.matchMedia?.('(display-mode: standalone)').matches ?? false) ||
    (window.matchMedia?.('(display-mode: fullscreen)').matches ?? false)
  );
}

/** Which browser the grown-up is in, as far as the first Share step differs. */
export type ShareRoute = 'safari26' | 'safari' | 'chrome-iphone' | 'other';

export function shareRoute(ua: string = navigator.userAgent): ShareRoute {
  if (/CriOS\//.test(ua)) return 'chrome-iphone';
  // Firefox, Edge and others on iPhone run Apple's engine but have their own menus.
  if (/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//.test(ua) || !/Safari\//.test(ua)) return 'other';
  const major = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
  if (/iPhone|iPad|iPod|Macintosh/.test(ua) && /Version\//.test(ua)) return major >= 26 ? 'safari26' : 'safari';
  return 'other';
}

/** Steps show where the page cannot go full screen and is not already a Home Screen app. */
export function needsHomeScreenSteps(): boolean {
  return !fullscreenSupported() && !isHomeScreenApp();
}

export const SHARE_STEP: Record<ShareRoute, string> = {
  safari26: 'In Safari, tap the ••• button at the bottom right, then tap Share.',
  safari: 'In Safari, tap the Share button (a square with an arrow pointing up) at the bottom of the screen.',
  'chrome-iphone': 'In Chrome, tap the Share button (a square with an arrow) in the address bar.',
  other: 'Open this page in Safari (copy the address, or use your browser’s “Open in Safari” choice), then tap Share.',
};
