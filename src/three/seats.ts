import * as T from 'three';

// Where the answer letters stand in a 3D scene, worked out from where their buttons are on
// screen. No drawing here: only the camera and the measuring, so the tests can run it.
//
// A game's screen has two parts (src/frame): the scene and the answers. The 3D picture is
// drawn behind both. `frameCamera` aims the camera so the scene's part shows the game's
// action, and lets the picture run on under the answers. `seatFor` then gives a letter the
// place in the world whose picture is exactly its button: the same size on screen as the flat
// tile, square on to the viewer, and standing on the ground where the ground is there to
// stand on.

/** A box on screen, in CSS pixels from the top left of the 3D picture. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the scene's part of the screen must show. */
export interface Framing {
  /** The middle of the action. */
  at: T.Vector3;
  /** The width and height around it that must stay in view, in world units. */
  fit: [number, number];
  /** How steeply the camera looks down: how far it rises for each unit it stands back. */
  rise?: number;
  /** The angle the scene's part takes up, top to bottom, in degrees. */
  fov?: number;
}

export interface Framed {
  /** Where the camera stands, and what it looks at. */
  home: T.Vector3;
  look: T.Vector3;
  /** How far the camera stands from what it looks at. */
  dist: number;
}

const RISE = 0.19;
const FOV = 30;

/**
 * Aim a camera for a picture `w` by `h` pixels whose `part` is the scene. The action is fitted
 * to the part, as if the part were the whole picture; the rest of the picture is more of the
 * same view, with nothing bent: upright things stay upright all the way to the edges.
 */
export function frameCamera(cam: T.PerspectiveCamera, f: Framing, w: number, h: number, part: Rect): Framed {
  const fov = f.fov ?? FOV;
  const tan = Math.tan(T.MathUtils.degToRad(fov / 2));
  const dist = Math.max(f.fit[0] / 2 / (tan * (part.w / part.h)), f.fit[1] / 2 / tan);
  const home = new T.Vector3(0, f.rise ?? RISE, 1).normalize().multiplyScalar(dist).add(f.at);
  cam.fov = fov;
  // The camera's own view is the part; the picture is that view, widened to the whole canvas.
  cam.setViewOffset(part.w, part.h, -part.x, -part.y, w, h);
  cam.position.copy(home);
  cam.lookAt(f.at);
  cam.updateMatrixWorld();
  return { home, look: f.at.clone(), dist };
}

/**
 * A camera's view of a picture `w` by `h` pixels, for turning pixels into places and back.
 * It is a still copy: make a new one when the camera or the picture changes.
 */
export class Lens {
  readonly eye = new T.Vector3();
  readonly quat = new T.Quaternion();
  /** World units across one pixel, one unit in front of the camera. */
  readonly perPx: number;
  readonly w: number;
  readonly h: number;
  /** The pixel the camera looks straight at: the middle of the scene's part, not of the picture. */
  readonly cx: number;
  readonly cy: number;
  private readonly inverse = new T.Matrix4();
  private readonly forward = new T.Vector3();
  private readonly viewProjection = new T.Matrix4();

  constructor(cam: T.PerspectiveCamera, w: number, h: number) {
    this.w = w;
    this.h = h;
    cam.updateMatrixWorld();
    cam.matrixWorld.decompose(this.eye, this.quat, new T.Vector3());
    this.forward.set(0, 0, -1).applyQuaternion(this.quat);
    this.viewProjection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.inverse.copy(this.viewProjection).invert();
    this.perPx = this.ray(1, 0, new T.Vector3()).sub(this.ray(0, 0, new T.Vector3())).length();
    const ahead = this.toScreen(new T.Vector3().copy(this.eye).add(this.forward));
    this.cx = ahead.x;
    this.cy = ahead.y;
  }

  /** The way from the eye through a pixel, as long as it takes to go one unit forward. */
  ray(x: number, y: number, out: T.Vector3): T.Vector3 {
    out.set((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0.5).applyMatrix4(this.inverse).sub(this.eye);
    return out.divideScalar(out.dot(this.forward));
  }

  /** The place `depth` units in front of the camera that shows at a pixel. */
  at(x: number, y: number, depth: number, out: T.Vector3): T.Vector3 {
    return this.ray(x, y, out).multiplyScalar(depth).add(this.eye);
  }

  /** Where a place shows, in pixels, and how far in front of the camera it is. */
  toScreen(p: T.Vector3): { x: number; y: number; depth: number } {
    const depth = S.copy(p).sub(this.eye).dot(this.forward);
    S.copy(p).applyMatrix4(this.viewProjection);
    return { x: ((S.x + 1) / 2) * this.w, y: ((1 - S.y) / 2) * this.h, depth };
  }
}

const V = new T.Vector3();
const S = new T.Vector3();

/** Where a letter object rests. */
export interface Seat {
  /** The middle of its face. */
  pos: T.Vector3;
  /** It faces the viewer: flat against the picture. */
  quat: T.Quaternion;
  /** The size of its face, and how far its body reaches back, in world units. */
  w: number;
  h: number;
  deep: number;
  /** How far it is in front of the camera. */
  depth: number;
  /** Where the middle of its bottom edge is. */
  foot: T.Vector3;
  /** How high its bottom edge is above the ground: 0 when it stands on the ground. */
  lift: number;
}

export interface SeatRules {
  /** The height of the ground. */
  ground: number;
  /** The nearest and the farthest a letter may stand from the camera. */
  near: number;
  far: number;
  /** How much farther back a raised letter stands for each unit it is lifted, like seats on steps. */
  step: number;
  /** How far a body reaches back, as a part of its height. */
  deep: number;
  /** The most of a body's side or top that may show, as a part of its face's height. */
  side: number;
}

/**
 * The seat whose picture is the box `face`. The letter stands on the ground when the ground
 * under the box is between `near` and `far`. A box too high on the screen for that (the top
 * row on a phone held sideways) gets a seat at `far` or a little behind it, lifted off the
 * ground: it needs a stand.
 */
export function seatFor(lens: Lens, face: Rect, rules: SeatRules): Seat {
  const cx = face.x + face.w / 2;
  const down = lens.ray(cx, face.y + face.h, new T.Vector3());
  const onGround = down.y < -1e-6 ? (rules.ground - lens.eye.y) / down.y : Infinity;
  let depth = Math.max(rules.near, onGround);
  if (depth > rules.far) {
    // Lifted off the ground. Rows of lifted letters step back as they go up, so no stand runs
    // through the letter below it: solve depth = far + step x (how high the foot is at that depth).
    const slope = 1 - rules.step * down.y;
    depth = slope > 0.2 ? Math.min(rules.far * 1.6, (rules.far + rules.step * (lens.eye.y - rules.ground)) / slope) : rules.far;
    depth = Math.max(depth, rules.far);
  }
  const foot = down.multiplyScalar(depth).add(lens.eye);
  const pos = lens.at(cx, face.y + face.h / 2, depth, new T.Vector3());
  const scale = lens.perPx * depth;
  const h = face.h * scale;
  // A body far from where the camera looks shows its side or its top. Keep that sliver thin,
  // so it never reaches the letter next to it: the farther out, the thinner the body.
  const reach = Math.max(Math.abs(face.x - lens.cx), Math.abs(face.x + face.w - lens.cx), Math.abs(face.y - lens.cy), Math.abs(face.y + face.h - lens.cy));
  const sliver = rules.side * face.h;
  const thin = reach > sliver ? (depth * sliver) / (reach - sliver) : Infinity;
  const lift = foot.y - rules.ground;
  return {
    pos,
    quat: lens.quat.clone(),
    w: face.w * scale,
    h,
    deep: Math.min(rules.deep * h, thin),
    depth,
    foot,
    lift: Math.abs(lift) < 0.02 * h ? 0 : lift,
  };
}

const CORNERS: [number, number][] = [
  [-0.5, 0.5],
  [0.5, 0.5],
  [0.5, -0.5],
  [-0.5, -0.5],
];

/**
 * The box a face takes up on screen, from where it is in the world. `skew` is how far, in
 * pixels, its corners are from a true upright box: 0 for a face square on to the viewer.
 */
export function faceOnScreen(lens: Lens, pos: T.Vector3, quat: T.Quaternion, w: number, h: number): Rect & { skew: number } {
  const pts = CORNERS.map(([x, y]) => lens.toScreen(V.set(x * w, y * h, 0).applyQuaternion(quat).add(pos)));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const skew = Math.max(Math.abs(pts[0].x - pts[3].x), Math.abs(pts[1].x - pts[2].x), Math.abs(pts[0].y - pts[1].y), Math.abs(pts[3].y - pts[2].y));
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, skew };
}
