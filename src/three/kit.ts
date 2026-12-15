import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Small building blocks for the armored robot dinosaurs: boxes, cylinders and
// cones placed on groups, plus a bake step that merges each group's pieces so a
// whole dinosaur draws in a few dozen calls (that keeps the Fire tablet smooth).

export type Mat = T.MeshStandardMaterial;

export function mat(color: string, metalness: number, roughness: number, emissive?: string, glow = 0): Mat {
  const m = new T.MeshStandardMaterial({ color, metalness, roughness });
  if (emissive) {
    m.emissive.set(emissive);
    m.emissiveIntensity = glow;
  }
  return m;
}

/** The usual material set for one robot: colored plates, dark core, chrome, teeth and glowing eyes. */
export function robotMats(plate: string, dark: string, eye: string) {
  return {
    plate: mat(plate, 0.35, 0.32),
    dark: mat(dark, 0.4, 0.45),
    chrome: mat('#d8dce0', 1, 0.2),
    tooth: mat('#d0d0d0', 0.8, 0.3),
    eye: mat('#220000', 0, 1, eye, 2.2),
  };
}

export function grp(p: T.Object3D, x = 0, y = 0, z = 0): T.Group {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

function put(p: T.Object3D, geo: T.BufferGeometry, m: Mat, x: number, y: number, z: number): T.Mesh {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  p.add(o);
  return o;
}

export const box = (p: T.Object3D, w: number, h: number, d: number, m: Mat, x = 0, y = 0, z = 0) =>
  put(p, new T.BoxGeometry(w, h, d), m, x, y, z);

/** A cylinder lying along z (an axle or piston seen from the side). */
export function cyl(p: T.Object3D, r: number, l: number, m: Mat, x: number, y: number, z: number, seg = 16) {
  const o = put(p, new T.CylinderGeometry(r, r, l, seg), m, x, y, z);
  o.rotation.x = Math.PI / 2;
  return o;
}

export function cone(p: T.Object3D, r: number, h: number, m: Mat, x: number, y: number, z: number, rz = 0, rx = 0, seg = 4) {
  const o = put(p, new T.ConeGeometry(r, h, seg), m, x, y, z);
  o.rotation.z = rz;
  o.rotation.x = rx;
  return o;
}

export function ball(p: T.Object3D, r: number, m: Mat, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
  const o = put(p, new T.SphereGeometry(r, 18, 12), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/** A box from point a to point b in the xy plane: a limb or strut. */
export function seg(p: T.Object3D, a: [number, number], b: [number, number], w: number, d: number, m: Mat, z = 0) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const o = box(p, Math.hypot(dx, dy), w, d, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
  o.rotation.z = Math.atan2(dy, dx);
  return o;
}

/**
 * Merge every group's own meshes that share a material into one mesh.
 * Groups stay, so the parts that move (head, jaw, legs, tail) still move.
 * Meshes named "keep" stay separate (they get shown, hidden or scaled alone).
 */
export function bake(root: T.Object3D): void {
  const groups: T.Object3D[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) groups.push(o);
  });
  for (const g of groups) {
    const byMat = new Map<T.Material, T.Mesh[]>();
    for (const c of g.children) {
      if (c instanceof T.Mesh && c.name !== 'keep' && !Array.isArray(c.material)) {
        const list = byMat.get(c.material) ?? [];
        list.push(c);
        byMat.set(c.material, list);
      }
    }
    for (const [m, meshes] of byMat) {
      if (meshes.length < 2) continue;
      const geos = meshes.map((c) => {
        c.updateMatrix();
        return c.geometry.clone().applyMatrix4(c.matrix);
      });
      const merged = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      if (!merged) continue;
      for (const c of meshes) {
        g.remove(c);
        c.geometry.dispose();
      }
      const one = new T.Mesh(merged, m);
      one.castShadow = true;
      one.receiveShadow = true;
      g.add(one);
    }
  }
}

export const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
export const clamp01 = (p: number) => Math.min(1, Math.max(0, p));
/** Part of an action's progress: 0 before `a`, 1 after `b`. */
export const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
