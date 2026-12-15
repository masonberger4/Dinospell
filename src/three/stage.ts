import * as T from 'three';

// One WebGL renderer for the whole game, moved to whichever screen shows 3D.
// Tablets allow only a few WebGL contexts, so screens never make their own.
//
// Quality steps down by itself when frames come too slowly (a Fire tablet),
// and the level is remembered on the device so the next visit starts there.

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
let envTex: T.Texture | null = null;
let level = Math.min(LEVELS.length - 1, Number(localStorage.getItem(KEY)) || 0);
let active: { el: HTMLElement; view: View; ro: ResizeObserver } | null = null;
let raf = 0;

/** Numbers a test can read: quality level and recent frames per second. */
const stats = { level, fps: 0, frames: 0, calls: 0, triangles: 0 };
(window as unknown as { __dino3d: typeof stats }).__dino3d = stats;

export function webglOk(): boolean {
  return !!getRenderer();
}

function getRenderer(): T.WebGLRenderer | null {
  if (renderer || failed) return renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setPixelRatio(LEVELS[level].pixelRatio);
    renderer.domElement.className = 'stage3d';
    // Metal needs something to reflect: a plain studio with a bright top light.
    const pm = new T.PMREMGenerator(renderer);
    const studio = new T.Scene();
    studio.background = new T.Color('#3a3a3a');
    const top = new T.Mesh(new T.BoxGeometry(5, 0.4, 3), new T.MeshBasicMaterial({ color: '#ffffff' }));
    top.position.set(0, 6, 0);
    const low = new T.Mesh(new T.BoxGeometry(5, 0.4, 3), new T.MeshBasicMaterial({ color: '#555555' }));
    low.position.set(0, -6, 0);
    studio.add(top, low);
    envTex = pm.fromScene(studio, 0.04).texture;
    pm.dispose();
  } catch {
    failed = true;
    renderer = null;
  }
  return renderer;
}

export function environment(): T.Texture | null {
  return envTex;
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
    const dt = Math.min(0.1, (now - last) / 1000);
    const frameMs = now - last;
    last = now;
    const t = (now - start) / 1000;
    active.view.update(t, dt);
    renderer.render(active.view.scene, active.view.camera);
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
