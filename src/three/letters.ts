import * as T from 'three';
import { flat, prop } from './kit';
import { LOOK, backOut, clamp01, ease, spring } from './look';
import { faceOnScreen, type Lens, type Rect, type Seat } from './seats';

// The answer letters as things in a 3D scene: each is a body the game supplies (an egg, a
// crate, a sand block, a stone) with one, two or three letters on its face.
//
//   const letters = new LetterSet(scene, eggShape());
//   letters.put('a', { label: 'sh', seat, face, font });   every frame, from its button (playHost.ts does this)
//   await letters.fly('a', { object: nestSlot, size: 0.6 });   a right answer flies into the scene
//   letters.update(dt);
//
// A letter at rest holds still, square on to the viewer, exactly over its button (seats.ts).
// It moves only when it arrives, when a wrong tap shakes it, and when it flies to its target.
//
// However many letters there are, they cost four draw calls: all the bodies are one instanced
// mesh, all the painted letters one mesh of flat cards cut from one drawn sheet, the shadows
// and glows another, and the stands under raised letters the last.
//
// Letters at rest are drawn in front of everything else in the scene, whatever stands between
// them and the camera: an answer is never hidden behind a rock or a flower. A flying letter
// takes its true place in the scene by the time it lands.

/** The body a game gives its letters. */
export interface LetterShape {
  /**
   * The body, modelled in a box one unit wide and one tall around the middle of its face,
   * with the face at z = 0 and the rest behind it, back to z = -1. It is stretched to each
   * tile's shape. The set adds to it and disposes it: give each set its own.
   */
  geometry: T.BufferGeometry;
  /** Its material: one of three.js's own. The set changes it and disposes it: give each set its own. */
  material: T.Material;
  /** How far the body reaches back, as a part of its height. */
  deep: number;
  /** Colors the bodies take in turn. Left out, the material's own. */
  tints?: string[];
  /** The color of the letters. */
  ink?: string;
  /** What holds up a letter that is raised off the ground (the top row on a phone held sideways). */
  stand?: LetterStand;
}

export interface LetterStand {
  color?: string;
  /** Its width as a part of the letter's. */
  wide?: number;
  /** A round post. Otherwise a square block. */
  round?: boolean;
}

/** The type the letters are drawn in: the button's own. */
export interface LetterFont {
  family: string;
  weight: string;
  /** Letter height and the space after each letter, in CSS pixels. */
  px: number;
  spacing: number;
  /**
   * Where the button really puts its text, in CSS pixels: `dx` is the middle of the text from
   * the middle of the button, and `base` is the line the letters stand on, from the button's
   * top edge. Browsers round these their own way, so they are measured (playHost.ts), not
   * worked out. Left out: the text is centered.
   */
  dx?: number;
  base?: number;
}

export interface LetterSpec {
  /** One, two or three letters, or a whole word. */
  label: string;
  seat: Seat;
  /** The size of its face on screen in CSS pixels, so its letters are drawn at that size. */
  face: { w: number; h: number };
  font: LetterFont;
  /** Which of the shape's tints it takes. Left out, the next in turn. */
  tint?: number;
  /** A wrong answer already tried: nearly see-through. */
  faded?: boolean;
  /** The hint: a glow behind it. */
  glow?: boolean;
  /** A finger is dragging it: it follows at once. */
  held?: boolean;
}

export interface FlyTo {
  /** Where it lands: a thing in the scene, followed as it moves... */
  object?: T.Object3D;
  /** ...or a fixed place. */
  at?: T.Vector3;
  /** The height of its face when it lands, in world units. Left out, it keeps its size. */
  size?: number;
  /** Stay where it landed, moving with `object`, until `release`. Otherwise it is gone on landing. */
  keep?: boolean;
  /** Seconds in the air. */
  dur?: number;
  /** How high it arcs on the way, in world units. */
  arc?: number;
}

export type LetterMode = 'seat' | 'fly' | 'dock' | 'leave';

export interface LetterFace extends Rect {
  key: string;
  label: string;
  mode: LetterMode;
  /** How far its corners are from a true upright box, in pixels. */
  skew: number;
  /** Whether its letters are drawn in the 3D picture now. At rest the button's own text shows instead. */
  painted: boolean;
  /** Whether it is in its seat and at rest: it has arrived, and is not shaking, held or leaving. */
  still: boolean;
}

export interface LetterOpts {
  /** The most letters at once, flying and landed ones included. */
  cap?: number;
  /** The height of the ground, for shadows and stands. */
  ground?: number;
  /** True for the calmer version: no arcs, shakes or pulsing. */
  calm?: () => boolean;
  /** Drawn pixels for each CSS pixel of a letter. */
  texel?: number;
  /** Paint every letter in the 3D picture, at rest too. */
  paintAll?: boolean;
}

/** Seconds a letter takes to arrive, to shake, to leave and to fly. */
export const ARRIVE_S = 0.32;
export const SHAKE_S = 0.45;
export const LEAVE_S = 0.16;
export const FLY_S = 0.55;
const LAND_S = 0.3;

interface One {
  key: string;
  label: string;
  font: LetterFont;
  face: { w: number; h: number };
  tint: number;
  seat: Seat;
  mode: LetterMode;
  born: number;
  shakeAt: number;
  fade: number;
  fadeTo: number;
  glow: number;
  glowTo: number;
  held: boolean;
  from?: { pos: T.Vector3; quat: T.Quaternion; w: number; h: number; deep: number };
  to?: FlyTo;
  t0: number;
  dur: number;
  arc: number;
  lean: number;
  landed?: () => void;
  // Where it is this frame.
  pos: T.Vector3;
  quat: T.Quaternion;
  w: number;
  h: number;
  deep: number;
  front: number;
  alpha: number;
  painted: boolean;
  still: boolean;
  cell: [number, number, number, number] | null;
  /** Its face as drawn this frame, a shake's roll and a landing's squash included. */
  shown: { pos: T.Vector3; quat: T.Quaternion; w: number; h: number };
}

const UP = new T.Vector3(0, 1, 0);
const M = new T.Matrix4();
const Q = new T.Quaternion();
const A = new T.Vector3();
const B = new T.Vector3();
const C = new T.Vector3();
const X = new T.Vector3();
const Y = new T.Vector3();
const Z = new T.Vector3();
const SCALE = new T.Vector3();
const ROLL = new T.Vector3(0, 0, 1);
const WHITE = new T.Color(1, 1, 1);
const SHADE = new T.Color('#1a2a33');
const SUN = new T.Color('#ffc94d');
/**
 * The painted letters lie flat on the face, so they are exactly where the button's own text is,
 * which they swap with. The graphics card is told they are this much nearer (in its own depth
 * units, where the whole view is 2 deep), so the face never shows through them.
 */
const INK_LIFT = 2e-4;

/**
 * Lets a material draw in front of the scene and fade, one letter at a time. `aLetter` holds,
 * for each letter, how far forward it is drawn (1 in front of everything, 0 in its true place)
 * and how solid it is.
 */
export function letterMaterial<M extends T.Material>(m: M, lift = 0): M {
  const nearer = lift ? `\n\tgl_Position.z -= ${lift.toFixed(6)} * gl_Position.w;` : '';
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLetter;\nvarying float vLetterAlpha;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\n\tgl_Position.z = mix( gl_Position.z, gl_Position.z * 0.5 - 0.5 * gl_Position.w, aLetter.x );${nearer}\n\tvLetterAlpha = aLetter.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLetterAlpha;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vLetterAlpha;');
  };
  m.customProgramCacheKey = () => `letter${lift}`;
  m.transparent = true;
  return m;
}

/** A soft round spot, bright in the middle: read through a material's alphaMap. */
function spotTexture(): T.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.55, '#ddd');
    grad.addColorStop(1, '#000');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new T.CanvasTexture(c);
}

/** Flat cards, four corners each, that the set moves every frame: one draw call for all of them. */
class Cards {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private pos: T.BufferAttribute;
  private uv: T.BufferAttribute;
  private color: T.BufferAttribute;
  private letter: T.BufferAttribute;
  private n = 0;

  constructor(cap: number, map: T.Texture, order: number, lift = 0) {
    const geo = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(new Float32Array(cap * 12), 3);
    this.uv = new T.BufferAttribute(new Float32Array(cap * 8), 2);
    this.color = new T.BufferAttribute(new Float32Array(cap * 16), 4);
    this.letter = new T.BufferAttribute(new Float32Array(cap * 8), 2);
    for (const a of [this.pos, this.uv, this.color, this.letter]) a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('uv', this.uv);
    geo.setAttribute('color', this.color);
    geo.setAttribute('aLetter', this.letter);
    const index: number[] = [];
    for (let i = 0; i < cap; i++) index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
    geo.setIndex(index);
    const m = letterMaterial(flat('#ffffff', { alphaMap: map, vertexColors: true, depthWrite: false, fog: false, side: T.DoubleSide }), lift);
    this.mesh = new T.Mesh(geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  begin(): void {
    this.n = 0;
  }

  /** A card from its corners: top left, top right, bottom right, bottom left. `move` shifts all four. */
  add(corners: T.Vector3[], cell: readonly [number, number, number, number], color: T.Color, alpha: number, front: number, move: T.Matrix4 | null): void {
    const i = this.n++ * 4;
    if (move) for (const c of corners) c.applyMatrix4(move);
    const [u0, v0, u1, v1] = cell;
    const uvs = [u0, v1, u1, v1, u1, v0, u0, v0];
    for (let k = 0; k < 4; k++) {
      this.pos.setXYZ(i + k, corners[k].x, corners[k].y, corners[k].z);
      this.uv.setXY(i + k, uvs[k * 2], uvs[k * 2 + 1]);
      this.color.setXYZW(i + k, color.r, color.g, color.b, alpha);
      this.letter.setXY(i + k, front, 1);
    }
  }

  end(): void {
    this.mesh.geometry.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    for (const a of [this.pos, this.uv, this.color, this.letter]) a.needsUpdate = true;
  }

  get count(): number {
    return this.n;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The sheet every letter's label is drawn on, white on black, each in a cell of its own. */
/** How many times bigger than life the sheet measures a type's box. */
const FINE = 16;

class Sheet {
  readonly canvas = document.createElement('canvas');
  tex: T.CanvasTexture;
  private g: CanvasRenderingContext2D | null;

  constructor() {
    this.canvas.width = this.canvas.height = 64;
    this.g = this.canvas.getContext('2d');
    this.tex = new T.CanvasTexture(this.canvas);
    this.tex.generateMipmaps = false;
    this.tex.minFilter = T.LinearFilter;
  }

  /** Draw every label again. Returns true when the sheet changed size and needs a new texture. */
  draw(all: One[], texel: number): boolean {
    const g = this.g;
    if (!g) return false;
    const WIDE = 1024;
    const PAD = 2;
    let scale = texel;
    let tall = 0;
    const cells: [number, number, number, number][] = [];
    // Shelves, left to right. Too many big letters for the sheet: draw them all a little smaller.
    for (let tries = 0; tries < 6; tries++) {
      cells.length = 0;
      let x = 0;
      let y = 0;
      let row = 0;
      for (const o of all) {
        const w = Math.min(WIDE, Math.ceil(o.face.w * scale) + PAD);
        const h = Math.ceil(o.face.h * scale) + PAD;
        if (x + w > WIDE) {
          x = 0;
          y += row;
          row = 0;
        }
        cells.push([x, y, w - PAD, h - PAD]);
        x += w;
        row = Math.max(row, h);
      }
      tall = y + row;
      if (tall <= 2048) break;
      scale *= 0.75;
    }
    const high = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, tall))));
    const resized = this.canvas.width !== WIDE || this.canvas.height !== high;
    if (resized) {
      this.canvas.width = WIDE;
      this.canvas.height = high;
    }
    g.fillStyle = '#000';
    g.fillRect(0, 0, WIDE, high);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    all.forEach((o, i) => {
      const [x, y, w, h] = cells[i];
      const s = w / o.face.w;
      // The line the letters stand on. Not measured: center the type's own box, as a button
      // does (not the letter's ink). That box comes back in whole pixels, so it is measured
      // many times bigger and scaled down.
      let base = (o.font.base ?? 0) * s;
      if (o.font.base === undefined) {
        g.font = `${o.font.weight} ${o.font.px * FINE}px ${o.font.family}`;
        const m = g.measureText(o.label);
        const up = ((m.fontBoundingBoxAscent ?? o.font.px * FINE * 0.8) / FINE) * s;
        const down = ((m.fontBoundingBoxDescent ?? o.font.px * FINE * 0.2) / FINE) * s;
        base = h / 2 + (up - down) / 2;
      }
      g.font = `${o.font.weight} ${o.font.px * s}px ${o.font.family}`;
      // The space after each letter, as the button sets it. Older browsers leave it out.
      (g as unknown as { letterSpacing: string }).letterSpacing = `${o.font.spacing * s}px`;
      // A canvas draws a line of text on a whole pixel, so draw it there and slide the cell by
      // what was left over: the cells have room between them for that.
      const line = Math.round(y + base);
      const slip = line - (y + base);
      g.save();
      g.beginPath();
      g.rect(x, y - 1, w, h + 2);
      g.clip();
      g.fillText(o.label, x + w / 2 + (o.font.dx ?? 0) * s, line);
      g.restore();
      o.cell = [x / WIDE, 1 - (y + slip + h) / high, (x + w) / WIDE, 1 - (y + slip) / high];
    });
    if (resized) {
      // A texture keeps the size it was made with.
      this.tex.dispose();
      this.tex = new T.CanvasTexture(this.canvas);
      this.tex.generateMipmaps = false;
      this.tex.minFilter = T.LinearFilter;
    }
    this.tex.needsUpdate = true;
    return resized;
  }

  dispose(): void {
    this.tex.dispose();
  }
}

export class LetterSet {
  /** Everything the set draws. */
  readonly group = new T.Group();
  private bodies: T.InstancedMesh;
  private stands: T.InstancedMesh;
  private spots: Cards;
  private ink: Cards;
  private sheet = new Sheet();
  private spotMap = spotTexture();
  private bodyLetter: T.InstancedBufferAttribute;
  private standLetter: T.InstancedBufferAttribute;
  private all = new Map<string, One>();
  private tints: T.Color[];
  private inkColor: T.Color;
  private now = 0;
  private made = 0;
  private stale = false;
  private cap: number;
  private ground: number;
  private calm: () => boolean;
  private texel: number;
  private standWide: number;
  private standRound: boolean;
  /** Paint every letter in the 3D picture, at rest too. */
  paintAll: boolean;
  /**
   * How the camera has moved from where the seats were worked out. Letters at rest are carried
   * along with it, so a show's push-in or a shake never slides an answer off its button.
   */
  readonly carry = new T.Matrix4();

  constructor(scene: T.Object3D, shape: LetterShape, opts: LetterOpts = {}) {
    this.cap = opts.cap ?? 16;
    this.ground = opts.ground ?? 0;
    this.calm = opts.calm ?? (() => false);
    this.texel = opts.texel ?? Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    this.paintAll = opts.paintAll ?? false;
    this.tints = (shape.tints ?? ['#ffffff']).map((c) => new T.Color(c));
    this.inkColor = new T.Color(shape.ink ?? '#112233');

    this.bodyLetter = new T.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2);
    this.bodyLetter.setUsage(T.DynamicDrawUsage);
    shape.geometry.setAttribute('aLetter', this.bodyLetter);
    this.bodies = new T.InstancedMesh(shape.geometry, letterMaterial(shape.material), this.cap);
    this.bodies.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < this.cap; i++) this.bodies.setColorAt(i, WHITE);

    const stand = shape.stand ?? {};
    this.standWide = stand.wide ?? 0.56;
    this.standRound = stand.round ?? true;
    const block = (this.standRound ? new T.CylinderGeometry(0.46, 0.5, 1, 10) : new T.BoxGeometry(1, 1, 1)).translate(0, 0.5, 0);
    this.standLetter = new T.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2);
    this.standLetter.setUsage(T.DynamicDrawUsage);
    block.setAttribute('aLetter', this.standLetter);
    this.stands = new T.InstancedMesh(block, letterMaterial(prop(stand.color ?? '#b8a68e')), this.cap);
    this.stands.instanceMatrix.setUsage(T.DynamicDrawUsage);

    this.spots = new Cards(this.cap * 2, this.spotMap, 30);
    this.ink = new Cards(this.cap, this.sheet.tex, 33, INK_LIFT);
    // The letters lie on the face. A face that is turned, as in a flight, needs this as well.
    Object.assign(this.ink.mesh.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    this.stands.renderOrder = 31;
    this.bodies.renderOrder = 32;
    for (const m of [this.bodies, this.stands]) {
      m.frustumCulled = false;
      m.count = 0;
    }
    this.spots.mesh.visible = this.ink.mesh.visible = false;
    this.group.name = 'letters';
    this.group.add(this.spots.mesh, this.stands, this.bodies, this.ink.mesh);
    scene.add(this.group);
  }

  /** How many letters there are, flying and landed ones included. */
  get count(): number {
    return this.all.size;
  }

  has(key: string): boolean {
    return this.all.has(key);
  }

  mode(key: string): LetterMode | undefined {
    return this.all.get(key)?.mode;
  }

  /** Whether a letter's label is drawn in the 3D picture now. At rest its button's own text shows instead. */
  painted(key: string): boolean {
    return this.all.get(key)?.painted ?? false;
  }

  /**
   * A letter at rest: add it, or move it to where its button is now. Returns false when the
   * letter has left its seat (it is flying, has landed or is going), or there is no room.
   */
  put(key: string, spec: LetterSpec): boolean {
    let o = this.all.get(key);
    if (!o) {
      if (this.all.size >= this.cap) return false;
      o = {
        key,
        label: spec.label,
        font: spec.font,
        face: spec.face,
        tint: (spec.tint ?? this.made) % this.tints.length,
        seat: spec.seat,
        mode: 'seat',
        born: this.now,
        shakeAt: -9,
        fade: spec.faded ? 1 : 0,
        fadeTo: 0,
        glow: 0,
        glowTo: 0,
        held: false,
        t0: 0,
        dur: 0,
        arc: 0,
        lean: 0,
        pos: spec.seat.pos.clone(),
        quat: spec.seat.quat.clone(),
        w: spec.seat.w,
        h: spec.seat.h,
        deep: spec.seat.deep,
        front: 1,
        alpha: 0,
        painted: true,
        still: false,
        cell: null,
        shown: { pos: spec.seat.pos.clone(), quat: spec.seat.quat.clone(), w: 0, h: 0 },
      };
      this.made++;
      this.all.set(key, o);
      this.stale = true;
    }
    if (o.mode !== 'seat') return false;
    if (o.label !== spec.label || o.font.px !== spec.font.px || o.font.family !== spec.font.family || o.font.weight !== spec.font.weight || o.font.spacing !== spec.font.spacing || o.font.dx !== spec.font.dx || o.font.base !== spec.font.base || o.face.w !== spec.face.w || o.face.h !== spec.face.h) {
      this.stale = true;
    }
    o.label = spec.label;
    o.font = spec.font;
    o.face = spec.face;
    o.seat = spec.seat;
    o.fadeTo = spec.faded ? 1 : 0;
    o.glowTo = spec.glow ? 1 : 0;
    o.held = !!spec.held;
    return true;
  }

  /** A wrong tap: the letter shakes where it stands. */
  shake(key: string): void {
    const o = this.all.get(key);
    if (o?.mode === 'seat') o.shakeAt = this.now;
  }

  /** Its button is gone: a letter still at rest shrinks away. Flying and landed letters stay. */
  drop(key: string): void {
    const o = this.all.get(key);
    if (o?.mode !== 'seat') return;
    o.mode = 'leave';
    o.t0 = this.now;
  }

  /**
   * Send a letter from its seat to a target in the scene. Settles when it lands, or at once
   * when there is no such letter at rest: a game can always wait for it.
   */
  fly(key: string, to: FlyTo): Promise<void> {
    const o = this.all.get(key);
    if (!o || (o.mode !== 'seat' && o.mode !== 'leave')) return Promise.resolve();
    const calm = this.calm();
    o.from = { pos: o.pos.clone(), quat: o.quat.clone(), w: o.w, h: o.h, deep: o.deep };
    o.to = to;
    o.mode = 'fly';
    o.t0 = this.now;
    o.dur = (to.dur ?? (calm ? FLY_S * 0.6 : FLY_S)) / LOOK.paceX;
    this.target(o, A, Q);
    const far = A.distanceTo(o.pos);
    o.arc = calm ? 0 : (to.arc ?? Math.max(0.5, far * 0.22));
    o.lean = calm ? 0 : Math.sign(A.x - o.pos.x || 1) * -0.3;
    o.glowTo = 0;
    return new Promise((done) => (o.landed = done));
  }

  /** Take away a landed letter, or all of them. */
  release(key?: string): void {
    for (const o of [...this.all.values()]) {
      if (o.mode === 'dock' && (key === undefined || o.key === key)) this.remove(o);
    }
  }

  /** Draw the labels again: the letters' type has only now loaded. */
  redraw(): void {
    this.stale = true;
  }

  /** Where each letter's face is on screen now. */
  faces(lens: Lens): LetterFace[] {
    return [...this.all.values()].map((o) => ({
      key: o.key,
      label: o.label,
      mode: o.mode,
      painted: o.painted,
      still: o.still,
      ...faceOnScreen(lens, o.shown.pos, o.shown.quat, o.shown.w, o.shown.h),
    }));
  }

  /** Move everything on by `dt` seconds. Call every frame, after the letters are put. */
  update(dt: number): void {
    // A busy page can hand its first frame a step back in time.
    dt = Math.max(0, dt);
    this.now += dt;
    if (this.stale) {
      this.stale = false;
      if (this.sheet.draw([...this.all.values()], this.texel)) this.ink.mesh.material.alphaMap = this.sheet.tex;
    }
    const calm = this.calm();
    const ease3 = Math.min(1, dt * 12);
    const moved = !this.carry.equals(SAME);
    if (moved) this.carry.decompose(B, CARRY_Q, SCALE);
    let n = 0;
    let stands = 0;
    this.spots.begin();
    this.ink.begin();
    for (const o of [...this.all.values()]) {
      o.fade += (o.fadeTo - o.fade) * ease3;
      o.glow += (o.glowTo - o.glow) * ease3;
      let wide = 1;
      let tall = 1;
      let roll = 0;
      let solid = 1;
      let raised = 0;
      let moving = false;
      if (o.mode === 'seat' || o.mode === 'leave') {
        const s = o.seat;
        o.pos.copy(s.pos);
        o.quat.copy(s.quat);
        o.w = s.w;
        o.h = s.h;
        o.deep = s.deep;
        o.front = 1;
        raised = s.lift;
        // It arrives by growing from its foot; the calmer version only fades in.
        const p = clamp01((this.now - o.born) / (ARRIVE_S / LOOK.paceX));
        if (p < 1) {
          moving = true;
          if (calm) solid = p;
          else wide = tall = Math.max(0.001, backOut(p));
        }
        const q = (this.now - o.shakeAt) / (SHAKE_S / LOOK.paceX);
        if (q >= 0 && q < 1) {
          moving = true;
          if (calm) solid *= 0.55 + 0.45 * Math.abs(Math.cos(q * Math.PI * 2));
          else roll = Math.sin(q * Math.PI * 5) * 0.2 * (1 - q);
        }
        if (o.mode === 'leave') {
          moving = true;
          const gone = clamp01((this.now - o.t0) / LEAVE_S);
          if (gone >= 1) {
            this.remove(o);
            continue;
          }
          wide = tall = Math.max(0.001, 1 - gone);
        }
        if (o.held) moving = true;
      } else if (o.mode === 'fly') {
        moving = true;
        const f = o.from!;
        const p = clamp01((this.now - o.t0) / o.dur);
        const e = ease(p);
        const size = this.target(o, A, Q);
        o.pos.lerpVectors(f.pos, A, e).addScaledVector(UP, Math.sin(Math.PI * p) * o.arc);
        o.quat.slerpQuaternions(f.quat, Q, e);
        roll = Math.sin(Math.PI * p) * o.lean;
        o.h = f.h + (size - f.h) * e;
        o.w = (o.h * f.w) / f.h;
        o.deep = (o.h * f.deep) / f.h;
        o.front = 1 - e;
        if (p >= 1) {
          o.front = 0;
          const landed = o.landed;
          o.landed = undefined;
          if (o.to!.keep) {
            o.mode = 'dock';
            o.t0 = this.now;
          } else this.remove(o);
          landed?.();
          if (!o.to!.keep) continue;
        }
      }
      if (o.mode === 'dock') {
        moving = true;
        const f = o.from!;
        o.h = this.target(o, o.pos, o.quat);
        o.w = (o.h * f.w) / f.h;
        o.deep = (o.h * f.deep) / f.h;
        o.front = 0;
        // It lands with a small squash, then holds still.
        const q = clamp01((this.now - o.t0) / (LAND_S / LOOK.paceX));
        if (q < 1 && !calm) {
          const k = 0.2 * (1 - spring(q));
          tall = 1 - k;
          wide = 1 + 0.6 * k;
        }
      }
      o.alpha = solid * (1 - 0.8 * o.fade);
      o.still = !moving;
      o.painted = this.paintAll || moving;
      // A letter at rest is worked out where its seat is, then carried with the camera.
      const carry = moved && (o.mode === 'seat' || o.mode === 'leave') ? this.carry : null;

      // Its own directions: right, up and out of its face. A roll turns it about its foot.
      const foot = A.set(0, 1, 0).applyQuaternion(o.quat).multiplyScalar(-o.h / 2).add(o.pos);
      Q.copy(o.quat);
      if (roll) Q.multiply(M_Q.setFromAxisAngle(ROLL, roll));
      X.set(1, 0, 0).applyQuaternion(Q);
      Y.set(0, 1, 0).applyQuaternion(Q);
      Z.set(0, 0, 1).applyQuaternion(Q);
      const w = o.w * wide;
      const h = o.h * tall;
      const mid = B.copy(foot).addScaledVector(Y, h / 2);

      M.compose(mid, Q, SCALE.set(w, h, o.deep * Math.min(wide, 1)));
      if (carry) M.premultiply(carry);
      this.bodies.setMatrixAt(n, M);
      this.bodies.setColorAt(n, this.tints[o.tint]);
      this.bodyLetter.setXY(n, o.front, o.alpha);
      n++;

      // The ground under it, straight ahead of the viewer.
      const away = C.set(-Z.x, 0, -Z.z);
      if (away.lengthSq() < 1e-6) away.set(0, 0, -1);
      away.normalize();
      const side = X_FLAT.crossVectors(away, UP).normalize();
      // A letter a finger is dragging has left its stand behind.
      const stand = o.mode === 'seat' && !o.held && raised > 0.08 * o.h;
      const base = P.copy(foot).addScaledVector(away, o.deep / 2);
      const high = Math.max(0, base.y - this.ground);
      base.y = this.ground;
      if (stand && stands < this.cap) {
        Q2.setFromUnitVectors(Z_AXIS, P2.copy(away).negate());
        const across = w * this.standWide;
        const back = Math.max(o.deep, o.w * 0.3) * 0.86;
        M.compose(base, Q2, SCALE.set(across, raised * tall, this.standRound ? Math.min(across, Math.max(back, across * 0.6)) : back));
        if (carry) M.premultiply(carry);
        this.stands.setMatrixAt(stands, M);
        this.standLetter.setXY(stands, o.front, o.alpha);
        stands++;
      }
      // A shadow on the ground, fainter the higher the letter is above it.
      const dim = stand ? 1 : 1 / (1 + (3 * high) / Math.max(0.01, o.h));
      const a = w * 0.66;
      const b = Math.max(o.deep * 0.9, o.w * 0.26) * Math.min(wide, 1);
      base.y += 0.03;
      this.spots.add(
        [
          K[0].copy(base).addScaledVector(side, -a).addScaledVector(away, b),
          K[1].copy(base).addScaledVector(side, a).addScaledVector(away, b),
          K[2].copy(base).addScaledVector(side, a).addScaledVector(away, -b),
          K[3].copy(base).addScaledVector(side, -a).addScaledVector(away, -b),
        ],
        FULL,
        SHADE,
        0.34 * dim * o.alpha,
        o.front,
        carry,
      );
      // The hint: a glow behind the body. It brightens and dims, and never moves.
      if (o.glow > 0.01) {
        const g = B2.copy(mid).addScaledVector(Z, -o.deep * 0.5);
        const r = 0.82;
        this.spots.add(
          [
            K[0].copy(g).addScaledVector(X, -w * r).addScaledVector(Y, h * r),
            K[1].copy(g).addScaledVector(X, w * r).addScaledVector(Y, h * r),
            K[2].copy(g).addScaledVector(X, w * r).addScaledVector(Y, -h * r),
            K[3].copy(g).addScaledVector(X, -w * r).addScaledVector(Y, -h * r),
          ],
          FULL,
          SUN,
          o.glow * (calm ? 0.85 : 0.72 + 0.26 * Math.sin(this.now * 7)),
          o.front,
          carry,
        );
      }
      // Its letters, on a card that lies on the face.
      if (o.painted && o.cell) {
        const c = B2.copy(mid);
        this.ink.add(
          [
            K[0].copy(c).addScaledVector(X, -w / 2).addScaledVector(Y, h / 2),
            K[1].copy(c).addScaledVector(X, w / 2).addScaledVector(Y, h / 2),
            K[2].copy(c).addScaledVector(X, w / 2).addScaledVector(Y, -h / 2),
            K[3].copy(c).addScaledVector(X, -w / 2).addScaledVector(Y, -h / 2),
          ],
          o.cell,
          this.inkColor,
          o.alpha,
          o.front,
          carry,
        );
      }
      o.shown.pos.copy(mid);
      o.shown.quat.copy(Q);
      o.shown.w = w;
      o.shown.h = h;
      if (carry) {
        o.pos.applyMatrix4(carry);
        o.quat.premultiply(CARRY_Q);
        o.shown.pos.applyMatrix4(carry);
        o.shown.quat.premultiply(CARRY_Q);
      }
    }
    this.bodies.count = n;
    this.stands.count = stands;
    this.bodies.visible = n > 0;
    this.stands.visible = stands > 0;
    this.bodies.instanceMatrix.needsUpdate = true;
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true;
    this.bodyLetter.needsUpdate = true;
    this.stands.instanceMatrix.needsUpdate = true;
    this.standLetter.needsUpdate = true;
    this.spots.end();
    this.ink.end();
  }

  /** What the set costs to draw now. */
  cost(): { calls: number; triangles: number } {
    const tris = (g: T.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const calls = [this.bodies.count, this.stands.count, this.spots.count, this.ink.count].filter((c) => c > 0).length;
    return {
      calls,
      triangles: this.bodies.count * tris(this.bodies.geometry) + this.stands.count * tris(this.stands.geometry) + (this.spots.count + this.ink.count) * 2,
    };
  }

  dispose(): void {
    // A game that waits for a flight must not wait for ever.
    for (const o of this.all.values()) o.landed?.();
    this.all.clear();
    this.group.removeFromParent();
    for (const m of [this.bodies, this.stands]) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
      m.dispose();
    }
    this.spots.dispose();
    this.ink.dispose();
    this.sheet.dispose();
    this.spotMap.dispose();
  }

  private remove(o: One): void {
    this.all.delete(o.key);
    this.stale = true;
  }

  /** Where a flying or landed letter is headed: its place and facing are written out, its face's height returned. */
  private target(o: One, pos: T.Vector3, quat: T.Quaternion): number {
    const to = o.to!;
    const f = o.from!;
    if (to.object) {
      to.object.updateWorldMatrix(true, false);
      to.object.matrixWorld.decompose(pos, quat, SCALE);
    } else {
      pos.copy(to.at ?? f.pos);
      quat.copy(f.quat);
    }
    return to.size ?? f.h;
  }
}

const M_Q = new T.Quaternion();
const CARRY_Q = new T.Quaternion();
const SAME = new T.Matrix4();
const Q2 = new T.Quaternion();
const X_FLAT = new T.Vector3();
const P = new T.Vector3();
const P2 = new T.Vector3();
const B2 = new T.Vector3();
const Z_AXIS = new T.Vector3(0, 0, 1);
const K = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
const FULL = [0, 0, 1, 1] as const;
