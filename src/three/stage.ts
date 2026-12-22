import * as T from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { LOOK } from './look';

// One WebGL renderer for the whole game, moved to whichever screen shows 3D.
// Tablets allow only a few WebGL contexts, so screens never make their own.
//
// Quality steps down by itself when frames come too slowly (a Fire tablet),
// and the level is remembered on the device so the next visit starts there.
// The lowest step also drops the ink outlines, when the look has them.

export interface View {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  update(t: number, dt: number): void;
  resize(w: number, h: number): void;
  setShadows(on: boolean): void;
  dispose(): void;
}

interface Level {
  pixelRatio: number;
  shadows: boolean;
}

const KEY = 'dinospell-3d-quality';
const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
const LEVELS: Level[] = [
  { pixelRatio: Math.min(dpr, 1.5), shadows: true },
  { pixelRatio: Math.min(dpr, 1), shadows: false },
  { pixelRatio: Math.min(dpr, 0.75), shadows: false },
];

let renderer: T.WebGLRenderer | null = null;
let failed = false;
let ink: OutlineEffect | null = null;
let level = Math.min(LEVELS.length - 1, Number(localStorage.getItem(KEY)) || 0);
let active: { el: HTMLElement; view: View; ro: ResizeObserver } | null = null;
let raf = 0;

/** Numbers a test can read: quality level and recent frames per second. */
const stats = { level, fps: 0, frames: 0, calls: 0, triangles: 0 };
(window as unknown as { __dino3d: typeof stats }).__dino3d = stats;

/** The most trail shapes in flight: fewer at the lowest quality step. */
export const trailCap = () => (level === LEVELS.length - 1 ? 24 : 48);

export function webglOk(): boolean {
  return !!getRenderer();
}

function getRenderer(): T.WebGLRenderer | null {
  if (renderer || failed) return renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    // The palette is drawn as picked: no film curve bending the colors.
    renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setPixelRatio(LEVELS[level].pixelRatio);
    renderer.domElement.className = 'stage3d';
    // Two passes share a frame when outlines are on, so the counts reset by hand.
    renderer.info.autoReset = false;
  } catch {
    failed = true;
    renderer = null;
  }
  return renderer;
}

/** The outline pass, when the look asks for ink and the device keeps up. */
function inkPass(R: T.WebGLRenderer): OutlineEffect | null {
  if (LOOK.outline !== 'ink' || LOOK.outlinePxPer750 <= 0 || level === LEVELS.length - 1) return null;
  // The effect measures thickness against half the view's width.
  ink ??= new OutlineEffect(R, { defaultThickness: LOOK.outlinePxPer750 / 375, defaultColor: [0.1, 0.16, 0.2] });
  return ink;
}

function setLevel(n: number) {
  level = n;
  stats.level = n;
  localStorage.setItem(KEY, String(n));
  renderer?.setPixelRatio(LEVELS[n].pixelRatio);
  if (active) {
    active.view.setShadows(LEVELS[n].shadows);
    sizeTo(active.el, active.view);
  }
}

function sizeTo(el: HTMLElement, view: View) {
  const w = Math.max(1, el.clientWidth);
  const h = Math.max(1, el.clientHeight);
  renderer?.setSize(w, h, false);
  view.resize(w, h);
}

/**
 * Draw a view once into a picture and let it go. Returns null where 3D is missing or a screen
 * is showing 3D now, since the one renderer is in use. The read happens in the same task as the
 * draw: the canvas does not keep its pixels after that.
 */
export function snapshot(view: View, w: number, h: number): string | null {
  const R = getRenderer();
  if (!R || active) return null;
  R.setPixelRatio(1);
  R.setSize(w, h, false);
  view.resize(w, h);
  view.update(0, 0);
  (inkPass(R) ?? R).render(view.scene, view.camera);
  const url = R.domElement.toDataURL('image/png');
  R.setPixelRatio(LEVELS[level].pixelRatio);
  view.dispose();
  return url;
}

/** Show a view in an element. Returns the function that takes it away. */
export function mount(el: HTMLElement, view: View): () => void {
  const R = getRenderer();
  if (!R) return () => {};
  if (active) unmountActive();
  el.appendChild(R.domElement);
  view.setShadows(LEVELS[level].shadows);
  const ro = new ResizeObserver(() => active && sizeTo(active.el, active.view));
  ro.observe(el);
  active = { el, view, ro };
  sizeTo(el, view);
  loop();
  return () => {
    if (active?.view === view) unmountActive();
    view.dispose();
  };
}

function unmountActive() {
  if (!active) return;
  active.ro.disconnect();
  active.el.contains(renderer!.domElement) && active.el.removeChild(renderer!.domElement);
  active = null;
  cancelAnimationFrame(raf);
}

function loop() {
  cancelAnimationFrame(raf);
  const start = performance.now();
  let last = start;
  let samples: number[] = [];
  const tick = (now: number) => {
    if (!active || !renderer) return;
    // A busy page can stamp its first frame earlier than `start`: never step back in time.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    const frameMs = now - last;
    last = now;
    const t = Math.max(0, (now - start) / 1000);
    active.view.update(t, dt);
    renderer.info.reset();
    (inkPass(renderer) ?? renderer).render(active.view.scene, active.view.camera);
    stats.frames++;
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    // Watch speed after a short warm-up; step down when the median frame is slow.
    if (t > 1.5 && !document.hidden) {
      samples.push(frameMs);
      if (samples.length >= 60) {
        const med = [...samples].sort((a, b) => a - b)[30];
        stats.fps = Math.round(1000 / med);
        if (med > 34 && level < LEVELS.length - 1) setLevel(level + 1);
        samples = [];
      }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
