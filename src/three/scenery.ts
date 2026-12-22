import * as T from 'three';

// What the places are built from: the shapes, the scenery pieces (trees, rocks,
// plants, glowing things) and the way they are packed for drawing.
//
// A place is drawn in very few calls. Every piece is written into one of a few
// big meshes and carries its color on its corners, so a hundred pieces with
// twenty colors still cost one draw call. Inside a mesh the pieces are kept in
// order of importance, so quality can step down by drawing a shorter run of
// the same mesh: no pieces are shown or hidden one by one.

/** How long a piece stays as quality steps down: 0 always, 1 until the lowest step, 2 only at full quality. */
export type Tier = 0 | 1 | 2;

/** The part of the ground kept empty for the game's own things: `x` to each side, and from `back` to `front` in depth. */
export interface Clear {
  x: number;
  back: number;
  front: number;
}

/** Where a piece stands on the ground. */
export interface Spot {
  x: number;
  z: number;
  r: number;
  tier: Tier;
}

/** Repeatable random numbers from 0 to 1, so a place looks the same every time for the same seed. */
export function rng(seed: number): () => number {
  let s = Math.floor(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const _a = new T.Color();
const _b = new T.Color();
/** A color part of the way from a to b. */
export const mix = (a: string, b: string, k: number): string => '#' + _a.set(a).lerp(_b.set(b), k).getHexString();

// ------------------------------------------------------------------ shapes
/** Move a shape up so it stands on y = 0 and reaches y = 1. */
const based = <G extends T.BufferGeometry>(g: G): G => g.translate(0, 0.5, 0) as G;
/** Give a shape flat faces, for rock and crystal. */
function facet(g: T.BufferGeometry): T.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  f.computeVertexNormals();
  return f;
}
/** A flat shape in the xy plane facing the viewer, from corner points. */
function cutout(points: [number, number][]): T.BufferGeometry {
  const g = new T.BufferGeometry();
  const pos: number[] = [];
  for (let i = 1; i < points.length - 1; i++) for (const p of [points[0], points[i], points[i + 1]]) pos.push(p[0], p[1], 0);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function makeShapes() {
  const star: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 ? 0.45 : 1;
    star.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  return {
    /** Balls, from smooth to rough: use the rough ones for small or far things. */
    ballA: new T.SphereGeometry(1, 9, 6),
    ballB: new T.SphereGeometry(1, 7, 5),
    ballC: new T.SphereGeometry(1, 6, 4),
    /** A chunky rock, and a small chip of one. */
    rock: new T.DodecahedronGeometry(1, 0),
    chip: new T.OctahedronGeometry(1, 0),
    /** Cones standing on y = 0, one unit tall: round, six-sided with flat faces, and thin ones for leaves. */
    cone: based(new T.ConeGeometry(1, 1, 8, 1, true)),
    spike: facet(based(new T.ConeGeometry(1, 1, 6, 1, true))),
    leaf: based(new T.ConeGeometry(1, 1, 4, 1, true)),
    blade: based(new T.ConeGeometry(1, 1, 3, 1, true)),
    /** A trunk or stem, a little thinner at the top. */
    trunk: based(new T.CylinderGeometry(0.8, 1, 1, 6, 1, true)),
    /** A slab of layered rock with flat faces, and the body and tip of a crystal. */
    slab: facet(based(new T.CylinderGeometry(0.84, 1, 1, 8, 1, true))),
    prism: facet(based(new T.CylinderGeometry(1, 0.7, 1, 5, 1, true))),
    tip: facet(based(new T.ConeGeometry(1, 1, 5, 1, true))),
    /** The top half of a ball: a mushroom cap, a mound, snow on a rock. */
    cap: new T.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
    button: new T.SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2),
    /** The front half of a hill. Far hills are only ever seen from the front. */
    dome: new T.SphereGeometry(1, 8, 6, 0, Math.PI, 0, Math.PI / 2),
    /** Flat on the ground: a round patch, a star and a ring that fades from its inner edge to its rim. */
    disc: new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    spot: new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    star: cutout([[0, 0], ...star, star[0]]).rotateX(-Math.PI / 2),
    /** Standing up and facing the viewer, for the farthest things: half a circle, a peak, a flat-topped rock and a strip. */
    fan: new T.CircleGeometry(1, 18, 0, Math.PI),
    peak: cutout([
      [-1, 0],
      [1, 0],
      [0, 1],
    ]),
    mesa: cutout([
      [-1, 0],
      [1, 0],
      [0.78, 1],
      [-0.78, 1],
    ]),
    strip: based(new T.PlaneGeometry(2, 1)),
  };
}
let shapes: ReturnType<typeof makeShapes> | null = null;
/** The shapes every place shares. They are only read from, never drawn, so they are made once. */
export const SHAPES = () => (shapes ??= makeShapes());

// ------------------------------------------------------------------ packing
/** Where a piece goes: position, turn (y, then x, then z), size, and a second color to fade to at its top. */
export interface At {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number | [number, number, number];
  top?: string;
}

const _m = new T.Matrix4();
const _n = new T.Matrix3();
const _v = new T.Vector3();
const _p = new T.Vector3();
const _s = new T.Vector3();
const _q = new T.Quaternion();
const _e = new T.Euler();

/** Set how much of a packed mesh is drawn: tiers 0 to `last`. */
export function showTiers(mesh: T.Mesh | T.Points, last: Tier): void {
  const ends = mesh.userData.ends as number[];
  mesh.geometry.setDrawRange(0, ends[last]);
  mesh.visible = ends[last] > 0;
}

/** Triangles a packed mesh draws now. */
export const trianglesOf = (mesh: T.Mesh): number => (mesh.visible ? mesh.geometry.drawRange.count / 3 : 0);

function packed(geo: T.BufferGeometry, counts: number[], vertices: number, index: number[], material: T.Material): T.Mesh {
  geo.setIndex(vertices > 65535 ? new T.Uint32BufferAttribute(index, 1) : new T.Uint16BufferAttribute(index, 1));
  const mesh = new T.Mesh(geo, material);
  mesh.userData.ends = [counts[0], counts[0] + counts[1], counts[0] + counts[1] + counts[2]];
  // The mesh is as wide as the place, so checking whether it is in view would never rule it out.
  mesh.frustumCulled = false;
  showTiers(mesh, 2);
  return mesh;
}

/** Collects pieces of one material and turns them into one mesh. */
export class Batch {
  private parts = [0, 1, 2].map(() => ({ pos: [] as number[], nor: [] as number[], col: [] as number[], idx: [] as number[] }));

  get empty(): boolean {
    return this.parts.every((p) => p.idx.length === 0);
  }

  add(tier: Tier, geo: T.BufferGeometry, color: string, at: At = {}): void {
    const part = this.parts[tier];
    const s = at.s ?? 1;
    if (typeof s === 'number') _s.setScalar(s);
    else _s.set(s[0], s[1], s[2]);
    _m.compose(_p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, 'YXZ')), _s);
    _n.getNormalMatrix(_m);
    const P = geo.getAttribute('position');
    const N = geo.getAttribute('normal');
    const base = part.pos.length / 3;
    _a.set(color);
    let y0 = 0;
    let dy = 1;
    if (at.top) {
      _b.set(at.top);
      if (!geo.boundingBox) geo.computeBoundingBox();
      y0 = geo.boundingBox!.min.y;
      dy = geo.boundingBox!.max.y - y0 || 1;
    }
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i);
      const k = at.top ? (_v.y - y0) / dy : 0;
      _v.applyMatrix4(_m);
      part.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      part.nor.push(_v.x, _v.y, _v.z);
      if (at.top) part.col.push(_a.r + (_b.r - _a.r) * k, _a.g + (_b.g - _a.g) * k, _a.b + (_b.b - _a.b) * k);
      else part.col.push(_a.r, _a.g, _a.b);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) part.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < P.count; i++) part.idx.push(base + i);
  }

  /** One mesh of every piece added, drawn with `material` (which must read the colors on the corners). */
  mesh(material: T.Material): T.Mesh {
    const geo = new T.BufferGeometry();
    const index: number[] = [];
    let vertices = 0;
    for (const p of this.parts) {
      for (const i of p.idx) index.push(i + vertices);
      vertices += p.pos.length / 3;
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.pos), 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.nor), 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.col), 3));
    return packed(geo, this.parts.map((p) => p.idx.length), vertices, index, material);
  }
}

/** Collects soft glows: flat squares of light that add to what is behind them. */
export class Glows {
  private parts = [0, 1, 2].map(() => ({ pos: [] as number[], uv: [] as number[], col: [] as number[] }));

  get empty(): boolean {
    return this.parts.every((p) => p.pos.length === 0);
  }

  /**
   * A glow `w` wide and `h` tall centered on x, y, z. It stands facing the viewer, or with `lie`
   * it lies on the ground as a pool of light. `disc` gives it a bright round middle, for a sun.
   * `power` dims it: 1 is full strength.
   */
  add(tier: Tier, x: number, y: number, z: number, w: number, h: number, color: string, o: { lie?: boolean; disc?: boolean; power?: number } = {}): void {
    const part = this.parts[tier];
    const u0 = o.disc ? 0.5 : 0;
    _a.set(color).multiplyScalar(o.power ?? 1);
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      if (o.lie) part.pos.push(x + (cx * w) / 2, y, z - (cy * h) / 2);
      else part.pos.push(x + (cx * w) / 2, y + (cy * h) / 2, z);
      part.uv.push(u0 + (cx + 1) / 4, (cy + 1) / 2);
      part.col.push(_a.r, _a.g, _a.b);
    }
  }

  mesh(material: T.Material): T.Mesh {
    const geo = new T.BufferGeometry();
    const index: number[] = [];
    const counts: number[] = [];
    let quads = 0;
    for (const p of this.parts) {
      const n = p.pos.length / 12;
      for (let q = quads; q < quads + n; q++) index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
      quads += n;
      counts.push(n * 6);
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.pos), 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.uv), 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.parts.flatMap((p) => p.col), 3));
    return packed(geo, counts, quads * 4, index, material);
  }
}

// ----------------------------------------------------------------- textures
// Made from numbers, not drawn on a canvas, so they also exist in the tests.

function dataTexture(w: number, h: number, pixel: (x: number, y: number) => [number, number, number, number]): T.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(pixel(x, y), (y * w + x) * 4);
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** The sky: colors from the top (0) to the bottom (1) of the view. */
export function skyTexture(stops: [number, string][]): T.DataTexture {
  const H = 128;
  const rgb = stops.map(([at, c]) => [at, parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  return dataTexture(2, H, (_x, y) => {
    const t = 1 - y / (H - 1);
    let i = 0;
    while (i < rgb.length - 2 && t > rgb[i + 1][0]) i++;
    const [a, b] = [rgb[i], rgb[i + 1]];
    const k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0] || 1)));
    return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, 255];
  });
}

const soft = (r: number) => (r >= 1 ? 0 : (1 - r) ** 2);
/** Two glows side by side: a soft one on the left, and one with a bright round middle on the right. */
export function glowTexture(): T.DataTexture {
  const S = 64;
  return dataTexture(S * 2, S, (x, y) => {
    const r = Math.hypot((x % S) + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2);
    const a = x < S ? soft(r) : r < 0.36 ? 1 : r < 0.42 ? 1 - ((r - 0.36) / 0.06) * 0.55 : 0.45 * soft((r - 0.42) / 0.58);
    return [255, 255, 255, a * 255];
  });
}

/** One small soft dot, for drifting lights. */
export function dotTexture(): T.DataTexture {
  const S = 32;
  return dataTexture(S, S, (x, y) => {
    const r = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2);
    return [255, 255, 255, (r < 0.3 ? 1 : soft((r - 0.3) / 0.7)) * 255];
  });
}

// ------------------------------------------------------------ drifting lights
export interface MoteSpec {
  n: number;
  /** Where they live: x from, x to, y from, y to, z from, z to. */
  box: [number, number, number, number, number, number];
  colors: string[];
  /** Size in scene units. */
  size: number;
  /** `float` wanders and twinkles (fireflies, dust), `fall` drifts down (snow), `glint` flashes in place (light on water). */
  kind: 'float' | 'fall' | 'glint';
  /** Drawn as solid dots, not as light: for snow, which must show against a pale sky. */
  solid?: boolean;
}

/** Small lights that drift around the edges of a place, all in one draw call. */
export class Motes {
  readonly points: T.Points<T.BufferGeometry, T.PointsMaterial>;
  private home: Float32Array;
  private tint: Float32Array;
  private phase: Float32Array;
  private pos: T.BufferAttribute;
  private col: T.BufferAttribute;
  private spec: MoteSpec;

  /** `ok` says whether a light may live at x, z: they stay out of the middle, so none drifts across a letter. */
  constructor(spec: MoteSpec, r: () => number, ok: (x: number, z: number) => boolean, map: T.Texture) {
    this.spec = spec;
    const [x0, x1, y0, y1, z0, z1] = spec.box;
    const home: number[] = [];
    const tint: number[] = [];
    const phase: number[] = [];
    for (let tries = 0; home.length < spec.n * 3 && tries < spec.n * 20; tries++) {
      const x = x0 + r() * (x1 - x0);
      const z = z0 + r() * (z1 - z0);
      if (!ok(x, z)) continue;
      home.push(x, y0 + r() * (y1 - y0), z);
      _a.set(spec.colors[(home.length / 3) % spec.colors.length]);
      tint.push(_a.r, _a.g, _a.b);
      phase.push(r() * 6.283, r() * 6.283, 0.6 + r() * 0.8);
    }
    this.home = new Float32Array(home);
    this.tint = new Float32Array(tint);
    this.phase = new Float32Array(phase);
    const geo = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(new Float32Array(home), 3);
    this.col = new T.BufferAttribute(new Float32Array(tint), 3);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('color', this.col);
    const material = new T.PointsMaterial({
      map,
      size: spec.size,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: spec.solid ? T.NormalBlending : T.AdditiveBlending,
    });
    this.points = new T.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.userData.ends = [0, Math.floor(this.count / 2), this.count];
  }

  get count(): number {
    return this.home.length / 3;
  }

  /** Move every light to where it is at time `t`. The camera sets how big a dot is drawn. */
  update(t: number, camera: T.PerspectiveCamera): void {
    // three.js sizes a dot as if the view were 90 degrees tall; this makes `size` true scene units.
    this.points.material.size = this.spec.size / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const { kind, box, solid } = this.spec;
    const tall = box[3] - box[2];
    const P = this.pos.array as Float32Array;
    const C = this.col.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      const [a, b, rate] = [this.phase[j], this.phase[j + 1], this.phase[j + 2]];
      let glow = 1;
      if (kind === 'float') {
        P[j] = this.home[j] + Math.sin(t * 0.5 * rate + a) * 0.35;
        P[j + 1] = this.home[j + 1] + Math.sin(t * 0.7 * rate + b) * 0.3;
        P[j + 2] = this.home[j + 2] + Math.cos(t * 0.4 * rate + a + b) * 0.25;
        glow = 0.6 + 0.4 * Math.sin(t * 1.7 * rate + b);
      } else if (kind === 'fall') {
        const fallen = (t * 0.7 * rate + (b / 6.283) * tall) % tall;
        P[j] = this.home[j] + Math.sin(t * 0.8 * rate + a) * 0.3;
        P[j + 1] = box[3] - fallen;
      } else {
        glow = Math.max(0, Math.sin(t * 1.4 * rate + a)) ** 3;
      }
      // Light adds to what is behind it, so a darker color is a dimmer light. Solid dots keep their color.
      if (!solid) {
        C[j] = this.tint[j] * glow;
        C[j + 1] = this.tint[j + 1] * glow;
        C[j + 2] = this.tint[j + 2] * glow;
      }
    }
    this.pos.needsUpdate = true;
    if (!solid) this.col.needsUpdate = true;
  }
}

// ---------------------------------------------------------- scenery pieces
/** Heights of the flat layers on the ground. All sit under y = 0, where the scene's shadow floor is, so shadows fall on top of them. */
const Y = { ground: -0.04, patch: -0.03, pool: -0.02, shade: -0.01 };

/** One place being built: the meshes it fills, and the pieces a place can ask for. */
export class Build {
  /** Shaded scenery: trees, rocks, plants. */
  readonly lit = new Batch();
  /** Unshaded scenery: the ground, far hills, and anything that should look as if it gives off light. */
  readonly flat = new Batch();
  /** Clouds: unshaded, never hazed, and they drift. */
  readonly sky = new Batch();
  readonly glow = new Glows();
  readonly spots: Spot[] = [];
  readonly clear: Clear;
  readonly r: () => number;
  private shadeColor: string;
  private S = SHAPES();

  constructor(clear: Clear, ground: string, seed: number) {
    this.clear = clear;
    this.r = rng(seed);
    this.shadeColor = mix(ground, '#1f2f4a', 0.24);
  }

  rand(a: number, b: number): number {
    return a + this.r() * (b - a);
  }

  /** True when something `r` wide at x, z stays out of the empty middle. */
  free(x: number, z: number, r = 0): boolean {
    const c = this.clear;
    return Math.abs(x) - r >= c.x || z + r <= c.back || z - r >= c.front;
  }

  /** A spot behind the middle: `x` across and `d` behind its back edge. */
  back(x: number, d: number): [number, number] {
    return [x, this.clear.back - d];
  }

  /** A spot beside the middle: `side` is -1 for left and 1 for right, `d` is how far outside its edge. */
  side(side: number, d: number, z: number): [number, number] {
    return [side * (this.clear.x + d), z];
  }

  private stand(tier: Tier, x: number, z: number, r: number): void {
    this.spots.push({ x, z, r, tier });
  }

  /** The soft dark patch under something, which makes it sit on the ground. */
  shade(tier: Tier, x: number, z: number, r: number): void {
    this.flat.add(tier, this.S.spot, this.shadeColor, { x, y: Y.shade, z, s: [r, 1, r * 0.62] });
  }

  /**
   * Drop up to `n` small things at random spots in an area (x from, x to, z from, z to),
   * keeping `gap` away from the middle and from anything bigger already standing.
   */
  scatter(n: number, area: [number, number, number, number], gap: number, put: (x: number, z: number, i: number) => void): void {
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const x = this.rand(area[0], area[1]);
      const z = this.rand(area[2], area[3]);
      if (!this.free(x, z, gap)) continue;
      if (this.spots.some((s) => s.tier < 2 && Math.hypot(s.x - x, s.z - z) < s.r + gap)) continue;
      put(x, z, i++);
    }
  }

  // ---- the ground and what is far away

  /** The ground: `mid` where the game is played, fading to `rim` far away. */
  ground(mid: string, rim: string, size = 66): void {
    const inner = based(new T.ConeGeometry(1, 1, 32, 1, true));
    const outer = based(new T.CylinderGeometry(0.2, 1, 1, 32, 1, true));
    const flatten: [number, number, number] = [size, 0.0001, size];
    this.flat.add(0, inner, mix(mid, rim, 0.55), { y: Y.ground, s: [size * 0.2, 0.0001, size * 0.2], top: mid });
    this.flat.add(0, outer, rim, { y: Y.ground, s: flatten, top: mix(mid, rim, 0.55) });
    inner.dispose();
    outer.dispose();
  }

  /** A flat patch of another color on the ground: grass of another green, wet sand, a frozen pond. */
  patch(tier: Tier, x: number, z: number, rx: number, rz: number, color: string, turn = 0): void {
    this.flat.add(tier, this.S.disc, color, { x, y: Y.patch, z, ry: turn, s: [rx, 1, rz] });
  }

  /** A brighter pool of ground under the middle, so the game's own things stand out. */
  pool(color: string): void {
    const c = this.clear;
    const front = Math.min(c.front, 4);
    this.flat.add(0, this.S.disc, color, { y: Y.pool, z: (c.back + front) / 2, s: [c.x * 1.05, 1, (front - c.back) * 0.6] });
  }

  /** The sea behind a beach: water from `shore` back to the horizon, a line of foam and a band of wet sand. */
  sea(shore: number, near: string, far: string, wet: string): void {
    const lie = { rx: -Math.PI / 2 };
    this.flat.add(0, this.S.strip, near, { ...lie, y: Y.patch, z: shore, s: [90, 80, 1], top: far });
    this.flat.add(0, this.S.strip, wet, { ...lie, y: Y.patch, z: shore + 1.5, s: [90, 1.5, 1] });
    this.flat.add(0, this.S.strip, '#ffffff', { ...lie, y: Y.pool, z: shore + 0.3, s: [90, 0.75, 1] });
    this.flat.add(1, this.S.strip, mix(near, '#ffffff', 0.45), { ...lie, y: Y.pool, z: shore - 2.2, s: [90, 0.3, 1] });
  }

  /** A far hill, rounded, fading to `top` at its crest. */
  hill(x: number, z: number, wide: number, tall: number, color: string, top = mix(color, '#ffffff', 0.22)): void {
    this.flat.add(0, this.S.dome, color, { x, y: -0.3, z, s: [wide, tall, wide * 0.7], top });
  }

  /** A hill so far away that it is only an outline. */
  ridge(x: number, z: number, wide: number, tall: number, color: string, top = mix(color, '#ffffff', 0.25)): void {
    this.flat.add(0, this.S.fan, color, { x, y: -0.3, z, s: [wide, tall, 1], top });
  }

  /** A far mountain with a pale cap. */
  mountain(x: number, z: number, wide: number, tall: number, color: string, cap: string): void {
    this.flat.add(0, this.S.peak, color, { x, y: -0.3, z, s: [wide, tall, 1], top: mix(color, '#ffffff', 0.2) });
    this.flat.add(0, this.S.peak, cap, { x, y: -0.3 + tall * 0.62, z: z + 0.05, s: [wide * 0.38, tall * 0.38, 1] });
  }

  /** A far flat-topped rock with darker stripes across it. */
  mesa(x: number, z: number, wide: number, tall: number, color: string, stripe: string): void {
    this.flat.add(0, this.S.mesa, color, { x, y: -0.3, z, s: [wide, tall, 1], top: mix(color, '#ffe2b0', 0.3) });
    for (const at of [0.38, 0.7]) {
      const w = wide * (1 - 0.22 * at) * 0.985;
      this.flat.add(1, this.S.strip, stripe, { x, y: -0.3 + tall * at, z: z + 0.05, s: [w, tall * 0.07, 1] });
    }
  }

  /** A row of clouds across the sky, laid out so the row can slide sideways for ever. */
  clouds(color: string, y: number, z: number): void {
    for (let rep = -1; rep <= 1; rep++) {
      for (const [x, dy, s] of [
        [-12, 0, 1.5],
        [9, 1.6, 1.2],
      ]) {
        for (const [dx, py, r] of [
          [-1.5, -0.15, 0.95],
          [0, 0.25, 1.35],
          [1.5, -0.1, 1.05],
        ]) {
          this.sky.add(0, this.S.spot, color, { x: x + rep * CLOUD_SPAN + dx * s, y: y + dy + py * s, z, rx: Math.PI / 2, s: [r * s * 1.25, 1, r * s * 0.72] });
        }
      }
    }
  }

  // ---- things that stand on the ground

  rock(tier: Tier, x: number, z: number, s: number, color: string, cap?: string): void {
    this.lit.add(tier, this.S.rock, color, { x, y: s * 0.42, z, rx: this.rand(0, 3), ry: this.rand(0, 3), rz: this.rand(0, 3), s: [s, s * 0.76, s] });
    if (cap) this.lit.add(tier, this.S.cap, cap, { x, y: s * 0.66, z, s: [s * 0.74, s * 0.4, s * 0.74] });
    this.shade(tier, x, z, s * 1.3);
    this.stand(tier, x, z, s);
  }

  /** A big rock with a smaller one leaning on it. */
  boulder(tier: Tier, x: number, z: number, s: number, color: string, cap?: string): void {
    this.rock(tier, x, z, s, color, cap);
    this.rock(tier, x + s * 0.95, z + s * 0.5, s * 0.52, mix(color, '#ffffff', 0.12), cap);
  }

  /** A tree with a round top made of three balls of leaves. */
  tree(tier: Tier, x: number, z: number, s: number, leaves: [string, string, string], bark: string): void {
    const L = this.lit;
    L.add(tier, this.S.trunk, bark, { x, z, s: [0.32 * s, 2.7 * s, 0.32 * s] });
    const tops: [number, number, number, number, T.BufferGeometry][] = [
      [0, 3.5, 0, 1.5, this.S.ballA],
      [0.95, 2.9, 0.4, 1.1, this.S.ballB],
      [-0.95, 3.0, -0.2, 1.0, this.S.ballB],
    ];
    tops.forEach(([dx, y, dz, r, geo], i) => L.add(tier, geo, leaves[i], { x: x + dx * s, y: y * s, z: z + dz * s, ry: this.rand(0, 6), s: r * s, top: mix(leaves[i], '#fffbd0', 0.2) }));
    this.shade(tier, x, z, 2.1 * s);
    this.stand(tier, x, z, 0.6 * s);
  }

  /** A smaller, plainer tree for far away. */
  farTree(tier: Tier, x: number, z: number, s: number, leaves: [string, string, string], bark: string): void {
    const L = this.lit;
    L.add(tier, this.S.trunk, bark, { x, z, s: [0.32 * s, 2.7 * s, 0.32 * s] });
    L.add(tier, this.S.ballB, leaves[0], { x, y: 3.4 * s, z, ry: this.rand(0, 6), s: 1.5 * s, top: mix(leaves[0], '#fffbd0', 0.2) });
    L.add(tier, this.S.ballC, leaves[1], { x: x + 0.95 * s, y: 2.8 * s, z: z + 0.3 * s, s: 1.05 * s });
    this.shade(tier, x, z, 2.1 * s);
    this.stand(tier, x, z, 0.6 * s);
  }

  /** A pine: three cones on a stump, with `cap` (snow) on each when given. */
  pine(tier: Tier, x: number, z: number, s: number, green: string, bark: string, cap?: string): void {
    const L = this.lit;
    L.add(tier, this.S.trunk, bark, { x, z, s: [0.22 * s, 0.9 * s, 0.22 * s] });
    for (let i = 0; i < 3; i++) {
      const r = (1.3 - i * 0.32) * s;
      const base = (0.65 + i * 0.95) * s;
      const tall = 1.55 * s;
      L.add(tier, this.S.cone, green, { x, y: base, z, s: [r, tall, r], top: mix(green, '#ffffff', 0.12) });
      if (cap) L.add(tier, this.S.cone, cap, { x, y: base + tall * 0.5, z, s: [r * 0.58, tall * 0.53, r * 0.58] });
    }
    this.shade(tier, x, z, 1.5 * s);
    this.stand(tier, x, z, 0.7 * s);
  }

  /** A palm that leans by `lean`, with a fan of drooping leaves and two coconuts. */
  palm(tier: Tier, x: number, z: number, s: number, lean: number, green: string, bark: string): void {
    const L = this.lit;
    let [px, py] = [x, 0];
    for (const [tilt, len, r] of [
      [lean * 0.5, 1.8, 0.24],
      [lean * 1.5, 1.7, 0.19],
    ]) {
      L.add(tier, this.S.trunk, bark, { x: px, y: py, z, rz: tilt, s: [r * s, len * s * 1.04, r * s] });
      px -= Math.sin(tilt) * len * s;
      py += Math.cos(tilt) * len * s;
    }
    for (let i = 0; i < 7; i++) {
      const droop = 0.3 + (i % 2) * 0.18;
      L.add(tier, this.S.leaf, i % 2 ? green : mix(green, '#e8ff9a', 0.22), { x: px, y: py, z, ry: (i / 7) * Math.PI * 2 + 0.3, rz: -Math.PI / 2 - droop, s: [0.44 * s, 2.5 * s, 0.14 * s] });
    }
    for (const dx of [-0.2, 0.22]) L.add(tier, this.S.chip, mix(bark, '#3a2414', 0.5), { x: px + dx * s, y: py - 0.2 * s, z: z + 0.15 * s, s: 0.2 * s });
    this.shade(tier, px, z, 1.7 * s);
    this.stand(tier, x, z, 0.5 * s);
  }

  /** A round bush of two balls, with small dots of `berry` on it when given. */
  bush(tier: Tier, x: number, z: number, s: number, leaves: [string, string], berry?: string): void {
    const L = this.lit;
    L.add(tier, this.S.ballB, leaves[0], { x, y: 0.42 * s, z, ry: this.rand(0, 6), s: [0.72 * s, 0.6 * s, 0.66 * s], top: mix(leaves[0], '#fffbd0', 0.2) });
    L.add(tier, this.S.ballC, leaves[1], { x: x + 0.55 * s, y: 0.3 * s, z: z + 0.2 * s, ry: this.rand(0, 6), s: [0.5 * s, 0.42 * s, 0.46 * s] });
    if (berry) {
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        L.add(tier, this.S.chip, berry, { x: x + Math.sin(a) * 0.6 * s, y: (0.5 + 0.3 * Math.cos(a * 2.3)) * s, z: z + 0.55 * s * Math.cos(a * 0.8), s: 0.07 * s });
      }
    }
    this.shade(tier, x, z, 1.05 * s);
    this.stand(tier, x, z, 0.8 * s);
  }

  /** A fan of long leaves growing from one point. */
  fern(tier: Tier, x: number, z: number, s: number, leaves: [string, string]): void {
    const turn = this.rand(0, 6);
    for (let i = 0; i < 6; i++) {
      this.lit.add(tier, this.S.blade, leaves[i % 2], { x, z, ry: turn + (i / 6) * Math.PI * 2, rz: -0.6 - (i % 3) * 0.14, s: [0.19 * s, (1.25 + (i % 2) * 0.3) * s, 0.07 * s] });
    }
    this.stand(tier, x, z, 0.55 * s);
  }

  /** A few blades of grass. */
  tuft(tier: Tier, x: number, z: number, s: number, colors: [string, string]): void {
    for (let i = 0; i < 3; i++) {
      this.lit.add(tier, this.S.blade, colors[i % 2], { x: x + (i - 1) * 0.09 * s, z, ry: this.rand(0, 6), rz: (i - 1) * 0.32 + this.rand(-0.1, 0.1), s: [0.07 * s, this.rand(0.42, 0.75) * s, 0.04 * s] });
    }
    this.stand(tier, x, z, 0.15 * s);
  }

  flower(tier: Tier, x: number, z: number, s: number, petal: string, stem: string): void {
    const L = this.lit;
    L.add(tier, this.S.blade, stem, { x, z, s: [0.035 * s, 0.44 * s, 0.035 * s] });
    // The head fades to yellow at its top, which reads as the middle of the flower.
    L.add(tier, this.S.chip, petal, { x, y: 0.47 * s, z, ry: this.rand(0, 3), rx: 0.5, s: [0.16 * s, 0.09 * s, 0.16 * s], top: '#ffb000' });
    this.stand(tier, x, z, 0.15 * s);
  }

  /** A small stone, or a shell on a beach. */
  pebble(tier: Tier, x: number, z: number, s: number, color: string): void {
    this.lit.add(tier, this.S.chip, color, { x, y: s * 0.3, z, ry: this.rand(0, 3), rz: this.rand(-0.3, 0.3), s: [s, s * 0.55, s * 0.8] });
    this.stand(tier, x, z, s);
  }

  /** A rounded heap: a snow drift, a dune, a hummock. */
  mound(tier: Tier, x: number, z: number, wide: number, tall: number, color: string): void {
    this.lit.add(tier, this.S.cap, color, { x, z, ry: this.rand(0, 3), s: [wide, tall, wide * 0.8], top: mix(color, '#ffffff', 0.3) });
    this.stand(tier, x, z, wide);
  }

  /** A star lying on the ground: a starfish. */
  starfish(tier: Tier, x: number, z: number, s: number, color: string): void {
    this.lit.add(tier, this.S.star, color, { x, y: 0.03, z, ry: this.rand(0, 6), s });
    this.stand(tier, x, z, s);
  }

  /** A mushroom whose cap gives off light. */
  mushroom(tier: Tier, x: number, z: number, s: number, color: string): void {
    this.lit.add(tier, this.S.trunk, '#fff6e0', { x, z, s: [0.1 * s, 0.5 * s, 0.1 * s] });
    this.flat.add(tier, this.S.button, color, { x, y: 0.44 * s, z, s: [0.32 * s, 0.26 * s, 0.32 * s], top: mix(color, '#ffffff', 0.45) });
    this.light(tier, x, 0.5 * s, z, 1.5 * s, color);
    this.stand(tier, x, z, 0.3 * s);
  }

  /** A cluster of crystals that give off light. */
  crystals(tier: Tier, x: number, z: number, s: number, color: string): void {
    const shards: [number, number, number, number][] = [
      [0, 0, 1, 0],
      [0.34, 0.1, 0.62, -0.5],
      [-0.32, 0.06, 0.72, 0.42],
      [0.05, 0.3, 0.45, -0.15],
    ];
    const turn = this.rand(-0.4, 0.4);
    for (const [dx, dz, tall, tilt] of shards) {
      const at = { x: x + dx * s, z: z + dz * s, ry: turn + dx * 2, rz: tilt };
      const [w, h] = [0.2 * s * (0.7 + tall * 0.4), tall * s];
      const pale = mix(color, '#ffffff', 0.55);
      this.flat.add(tier, this.S.prism, mix(color, '#1c1848', 0.25), { ...at, s: [w, h * 0.72, w], top: color });
      // The tip starts where the tilted, turned body ends.
      const lean = -Math.sin(tilt) * h * 0.72;
      this.flat.add(tier, this.S.tip, color, { ...at, x: at.x + lean * Math.cos(at.ry), y: Math.cos(tilt) * h * 0.72, z: at.z - lean * Math.sin(at.ry), s: [w, h * 0.34, w], top: pale });
    }
    this.light(tier, x, 0.55 * s, z, 2.3 * s, color);
    this.shade(tier, x, z, 0.6 * s);
    this.stand(tier, x, z, 0.5 * s);
  }

  /** The light around a glowing thing: a halo standing behind it and a pool on the ground under it. */
  light(tier: Tier, x: number, y: number, z: number, size: number, color: string): void {
    this.glow.add(tier, x, Math.max(y, size * 0.3), z - 0.05, size, size, color, { power: 0.55 });
    this.glow.add(tier, x, Y.shade + 0.004, z + size * 0.1, size * 1.5, size * 1.1, color, { lie: true, power: 0.4 });
  }

  /** A snowman with a carrot nose, facing the viewer. */
  snowman(tier: Tier, x: number, z: number, s: number): void {
    const L = this.lit;
    const snow = '#ffffff';
    L.add(tier, this.S.ballB, snow, { x, y: 0.62 * s, z, s: 0.75 * s, top: '#ffffff' });
    L.add(tier, this.S.ballB, snow, { x, y: 1.62 * s, z, s: 0.52 * s });
    L.add(tier, this.S.cone, '#ff7a2f', { x, y: 1.62 * s, z: z + 0.45 * s, rx: Math.PI / 2, s: [0.09 * s, 0.42 * s, 0.09 * s] });
    for (const dx of [-0.19, 0.19]) L.add(tier, this.S.chip, '#2a3440', { x: x + dx * s, y: 1.8 * s, z: z + 0.45 * s, s: 0.06 * s });
    for (const side of [-1, 1]) L.add(tier, this.S.trunk, '#7a5230', { x: x + side * 0.6 * s, y: 0.95 * s, z, rz: -side * 1.05, s: [0.045 * s, 0.75 * s, 0.045 * s] });
    this.shade(tier, x, z, 1.1 * s);
    this.stand(tier, x, z, 0.8 * s);
  }

  /** A tall cactus with two arms and a flower on top. */
  cactus(tier: Tier, x: number, z: number, s: number, green: string, bloom: string): void {
    const L = this.lit;
    const top = mix(green, '#f4ffb0', 0.25);
    const post = (px: number, py: number, r: number, tall: number) => {
      L.add(tier, this.S.trunk, green, { x: px, y: py, z, s: [r, tall, r], top });
      L.add(tier, this.S.cap, top, { x: px, y: py + tall, z, s: [r * 0.8, r * 0.8, r * 0.8] });
    };
    post(x, 0, 0.3 * s, 2.1 * s);
    for (const [side, y, tall] of [
      [-1, 0.9, 0.8],
      [1, 1.25, 0.65],
    ]) {
      L.add(tier, this.S.trunk, green, { x: x + side * 0.2 * s, y: y * s, z, rz: -side * (Math.PI / 2), s: [0.17 * s, 0.5 * s, 0.17 * s] });
      post(x + side * 0.66 * s, (y - 0.08) * s, 0.18 * s, tall * s);
    }
    L.add(tier, this.S.chip, bloom, { x, y: 2.42 * s, z, s: [0.16 * s, 0.1 * s, 0.16 * s] });
    this.shade(tier, x, z, 0.85 * s);
    this.stand(tier, x, z, 0.8 * s);
  }

  /** A stack of layered rock, wider at the bottom. */
  butte(tier: Tier, x: number, z: number, wide: number, tall: number, colors: [string, string, string]): void {
    const L = this.lit;
    const turn = this.rand(0, 1);
    let y = 0;
    [1, 0.74, 0.5].forEach((k, i) => {
      const h = tall * [0.42, 0.34, 0.24][i];
      L.add(tier, this.S.slab, colors[i], { x: x + i * wide * 0.05, y, z, ry: turn + i * 0.4, s: [wide * k, h, wide * k * 0.8] });
      y += h;
      L.add(tier, this.S.disc, mix(colors[i], '#ffe2b0', 0.35), { x: x + i * wide * 0.05, y, z, ry: turn + i * 0.4, s: [wide * k * 0.84, 1, wide * k * 0.8 * 0.84] });
    });
    this.shade(tier, x, z, wide * 1.3);
    this.stand(tier, x, z, wide);
  }

  /** An old bone lying on the ground. */
  bone(tier: Tier, x: number, z: number, s: number, turn: number): void {
    const L = this.lit;
    const white = '#fff4dc';
    const [dx, dz] = [Math.cos(turn) * 0.5 * s, -Math.sin(turn) * 0.5 * s];
    L.add(tier, this.S.trunk, white, { x: x - dx, y: 0.1 * s, z: z - dz, ry: turn, rz: -Math.PI / 2, s: [0.09 * s, s, 0.09 * s] });
    for (const end of [-1, 1]) for (const k of [-1, 1]) L.add(tier, this.S.chip, white, { x: x + end * dx + k * dz * 0.24, y: 0.12 * s, z: z + end * dz + k * dx * 0.24, s: 0.14 * s });
    this.stand(tier, x, z, 0.6 * s);
  }

  /** A pointed rock growing up from a cave floor, or with `hang` down from its roof. */
  spike(tier: Tier, x: number, z: number, wide: number, tall: number, color: string, hang = 0): void {
    if (hang) {
      this.lit.add(tier, this.S.spike, color, { x, y: hang, z, rz: Math.PI, ry: this.rand(0, 3), s: [wide, tall, wide], top: mix(color, '#ffffff', 0.2) });
      return;
    }
    this.lit.add(tier, this.S.spike, color, { x, z, ry: this.rand(0, 3), s: [wide, tall, wide], top: mix(color, '#ffffff', 0.25) });
    this.shade(tier, x, z, wide * 1.3);
    this.stand(tier, x, z, wide);
  }

  /** A little sand castle: three towers with pointed tops. */
  castle(tier: Tier, x: number, z: number, s: number, sand: string, roof: string): void {
    const L = this.lit;
    for (const [dx, dz, tall] of [
      [0, 0, 1],
      [-0.55, 0.15, 0.7],
      [0.55, 0.15, 0.7],
    ]) {
      L.add(tier, this.S.trunk, sand, { x: x + dx * s, z: z + dz * s, s: [0.3 * s, tall * s, 0.3 * s], top: mix(sand, '#ffffff', 0.25) });
      L.add(tier, this.S.cone, roof, { x: x + dx * s, y: tall * s, z: z + dz * s, s: [0.34 * s, 0.42 * s, 0.34 * s] });
    }
    this.shade(tier, x, z, 1.1 * s);
    this.stand(tier, x, z, 0.9 * s);
  }

  /** A pearl that gives off light, sitting in a shell. */
  pearl(tier: Tier, x: number, z: number, s: number, shell: string, color: string): void {
    this.lit.add(tier, this.S.cap, shell, { x, y: 0.02, z, rx: -0.5, s: [0.5 * s, 0.42 * s, 0.5 * s], top: mix(shell, '#ffffff', 0.4) });
    this.flat.add(tier, this.S.ballC, color, { x, y: 0.2 * s, z: z + 0.18 * s, s: 0.2 * s, top: '#ffffff' });
    this.light(tier, x, 0.3 * s, z + 0.18 * s, 1.3 * s, color);
    this.stand(tier, x, z, 0.5 * s);
  }

  /** A plain ball: a beach ball. */
  ball(tier: Tier, x: number, z: number, s: number, color: string): void {
    this.lit.add(tier, this.S.ballB, color, { x, y: s, z, rz: 0.4, s, top: mix(color, '#ffffff', 0.35) });
    this.shade(tier, x, z, s * 1.2);
    this.stand(tier, x, z, s);
  }
}

/** How far apart the cloud rows repeat. The clouds slide by up to half of this and jump back unseen. */
export const CLOUD_SPAN = 44;
