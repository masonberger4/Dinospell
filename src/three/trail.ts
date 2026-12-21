import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flat } from './kit';
import { TRAILS, type TrailShape } from '../outfits';
import { trailCap } from './stage';

// Bip's bought trail: hearts, bubbles, notes, snow or rainbow dots. All of
// them are one InstancedMesh, so a trail is a single draw call however many
// shapes fly. Shapes face the camera and shrink away as they age.

export const TRAIL_MAX = 48;
/** How long a shape lives, in seconds, and how long a burst's shapes do. */
const LIFE = 0.7;
const BURST_LIFE = 0.85;
/** Seconds between shapes dropped by a moving part. */
const EVERY = 0.05;

function shapeGeometry(kind: TrailShape): T.BufferGeometry {
  const s = new T.Shape();
  const circle = (r: number, x = 0, y = 0) => new T.CircleGeometry(r, 14).translate(x, y, 0);
  switch (kind) {
    case 'heart': {
      s.moveTo(0, -0.45);
      s.bezierCurveTo(-0.6, 0, -0.45, 0.5, 0, 0.2);
      s.bezierCurveTo(0.45, 0.5, 0.6, 0, 0, -0.45);
      return new T.ShapeGeometry(s);
    }
    case 'flake': {
      const pts = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const r = i % 2 ? 0.2 : 0.5;
        return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      });
      return new T.ShapeGeometry(new T.Shape(pts));
    }
    case 'note': {
      const stem = new T.Shape([new T.Vector2(0.05, -0.3), new T.Vector2(0.17, -0.3), new T.Vector2(0.17, 0.5), new T.Vector2(0.05, 0.5)]);
      const flag = new T.Shape([new T.Vector2(0.17, 0.5), new T.Vector2(0.45, 0.2), new T.Vector2(0.17, 0.25)]);
      const parts = [circle(0.2, -0.1, -0.3), new T.ShapeGeometry(stem), new T.ShapeGeometry(flag)];
      return mergeGeometries(parts, false)!;
    }
    default:
      return circle(kind === 'bubble' ? 0.5 : 0.4);
  }
}

export interface Trail {
  /** Drop a shape now and then at `at`, as a part of Bip moves. */
  follow(at: T.Vector3, dt: number): void;
  /** `n` shapes fly out of `at`. */
  burst(at: T.Vector3, n: number): void;
  update(dt: number): void;
  dispose(): void;
}

/** The worn trail in a scene, or null when none is worn. */
export function makeTrail(scene: T.Scene, camera: T.Camera, id: string | undefined): Trail | null {
  const def = id ? TRAILS[id.slice(id.indexOf(':') + 1)] : undefined;
  if (!def) return null;
  const mesh = new T.InstancedMesh(shapeGeometry(def.shape), flat('#ffffff', { side: T.DoubleSide }), TRAIL_MAX);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pos = Array.from({ length: TRAIL_MAX }, () => new T.Vector3());
  const vel = Array.from({ length: TRAIL_MAX }, () => new T.Vector3());
  const age = new Float32Array(TRAIL_MAX).fill(Infinity);
  const ttl = new Float32Array(TRAIL_MAX).fill(1);
  const size = new Float32Array(TRAIL_MAX).fill(0.3);
  const color = new T.Color();
  for (let i = 0; i < TRAIL_MAX; i++) mesh.setColorAt(i, color.set(def.colors[0]));
  let next = 0;
  let clock = 0;
  let colorAt = 0;

  const spawn = (at: T.Vector3, v: T.Vector3, life: number, s: number) => {
    // The oldest shape makes way: the ring never grows past the quality step's cap.
    const cap = Math.min(TRAIL_MAX, trailCap());
    const i = next % cap;
    next = (next + 1) % cap;
    pos[i].copy(at);
    vel[i].copy(v);
    age[i] = 0;
    ttl[i] = life;
    size[i] = s;
    mesh.setColorAt(i, color.set(def.colors[colorAt++ % def.colors.length]));
    mesh.instanceColor!.needsUpdate = true;
  };
  const m = new T.Matrix4();
  const scale = new T.Vector3();
  const rand = (a: number) => (Math.random() - 0.5) * a;

  return {
    follow(at, dt) {
      clock += dt;
      if (clock < EVERY) return;
      clock = 0;
      spawn(at, new T.Vector3(rand(0.6), 0.3 + Math.random() * 0.5, rand(0.6)), LIFE, 0.28 + Math.random() * 0.12);
    },
    burst(at, n) {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + Math.random();
        spawn(at, new T.Vector3(Math.cos(a) * 2.2, 1.2 + Math.random() * 1.8, Math.sin(a) * 1.2), BURST_LIFE, 0.32 + Math.random() * 0.14);
      }
    },
    update(dt) {
      const cap = Math.min(TRAIL_MAX, trailCap());
      for (let i = 0; i < TRAIL_MAX; i++) {
        age[i] += dt;
        const alive = i < cap && age[i] < ttl[i];
        if (!alive) {
          scale.setScalar(0);
        } else {
          pos[i].addScaledVector(vel[i], dt);
          vel[i].y -= dt * 0.4;
          scale.setScalar(size[i] * Math.sqrt(1 - age[i] / ttl[i]));
        }
        m.compose(pos[i], camera.quaternion, scale);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as T.Material).dispose();
      mesh.dispose();
    },
  };
}
