import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOK } from './look';

// Small building blocks for the cartoon robots: rounded boxes, pills, balls and
// chunky cones placed on groups, plus a bake step that merges each group's
// pieces so a whole robot draws in a few dozen calls (that keeps the Fire
// tablet smooth).

export { clamp01, ease, span } from './look';

export type Mat = T.MeshToonMaterial;

/** How bright each shading step is, darkest first. The light's angle picks the step. */
const STEPS = { toon: [0, 0, 0.45, 1], flat: [1] };
let ramp: T.DataTexture | null = null;
function rampTexture(): T.DataTexture {
  if (ramp) return ramp;
  const steps = STEPS[LOOK.shading];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((s, i) => data.set([s * 255, s * 255, s * 255, 255], i * 4));
  ramp = new T.DataTexture(data, steps.length, 1, T.RGBAFormat);
  // Nearest keeps the steps hard-edged; smoothing would turn them into a gradient.
  ramp.minFilter = ramp.magFilter = T.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

/** A cartoon material: flat color shaded in steps. */
export function mat(color: string, emissive?: string, glow = 0): Mat {
  const m = new T.MeshToonMaterial({ color, gradientMap: rampTexture() });
  if (emissive) {
    m.emissive.set(emissive);
    m.emissiveIntensity = glow;
  }
  return m;
}

/** An unshaded color for faces, scenery and effects. The ink outline skips it. */
export function flat(color: string, opts: T.MeshBasicMaterialParameters = {}): T.MeshBasicMaterial {
  const m = new T.MeshBasicMaterial({ color, ...opts });
  m.userData.outlineParameters = { visible: false };
  return m;
}

/** A shaded color for scenery. The ink outline skips it. */
export function prop(color: string): Mat {
  const m = mat(color);
  m.userData.outlineParameters = { visible: false };
  return m;
}

export interface RobotMats {
  plate: Mat;
  /** The plate color one step darker: far limbs and undersides. */
  shade: Mat;
  dark: Mat;
  belly: Mat;
  steel: Mat;
  white: Mat;
  bolt: Mat;
}

/** The usual material set for one robot. */
export function robotMats(plate: string, shade: string, dark: string, belly: string): RobotMats {
  return {
    plate: mat(plate),
    shade: mat(shade),
    dark: mat(dark),
    belly: mat(belly),
    steel: mat('#d8dce0'),
    white: mat('#ffffff'),
    bolt: mat('#f0d060'),
  };
}

export function grp(p: T.Object3D, x = 0, y = 0, z = 0): T.Group {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}

export function put<M extends T.Material>(p: T.Object3D, geo: T.BufferGeometry, m: M, x = 0, y = 0, z = 0): T.Mesh<T.BufferGeometry, M> {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  p.add(o);
  return o;
}

/** A box with rounded edges; `r` is the corner radius. */
export const rbox = (p: T.Object3D, w: number, h: number, d: number, r: number, m: T.Material, x = 0, y = 0, z = 0) =>
  put(p, new RoundedBoxGeometry(w, h, d, r >= 0.5 ? 3 : r >= 0.2 ? 2 : 1, r), m, x, y, z);

/** A plain box, for small flat details. */
export const box = (p: T.Object3D, w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0) =>
  put(p, new T.BoxGeometry(w, h, d), m, x, y, z);

/** A cylinder lying along z (a wheel or axle seen from the side). */
export function cyl(p: T.Object3D, r: number, l: number, m: T.Material, x: number, y: number, z: number, seg = 16) {
  const o = put(p, new T.CylinderGeometry(r, r, l, seg), m, x, y, z);
  o.rotation.x = Math.PI / 2;
  return o;
}

/** A round, chunky cone pointing up: a spike, tooth, claw or horn. */
export function cone(p: T.Object3D, r: number, h: number, m: T.Material, x: number, y: number, z: number, rz = 0, rx = 0) {
  const o = put(p, new T.ConeGeometry(r, h, 8), m, x, y, z);
  o.rotation.z = rz;
  o.rotation.x = rx;
  return o;
}

export function ball(p: T.Object3D, r: number, m: T.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
  const o = put(p, r < 0.16 ? new T.SphereGeometry(r, 8, 5) : r < 0.45 ? new T.SphereGeometry(r, 10, 7) : new T.SphereGeometry(r, 14, 9), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/** A pill from point a to point b in the xy plane: a limb. */
export function limb(p: T.Object3D, a: [number, number], b: [number, number], r: number, m: T.Material, z = 0) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const o = put(p, new T.CapsuleGeometry(r, Math.hypot(dx, dy), 2, 8), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
  o.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  return o;
}

/** A flat round spot facing +z of its parent: an eye, a bolt head. */
export const disc = (p: T.Object3D, r: number, m: T.Material, x = 0, y = 0, z = 0) => put(p, new T.CircleGeometry(r, 20), m, x, y, z);

/** A flat arc facing +z, from angle a to angle b: a smile, a shut eye. */
export function arc(p: T.Object3D, r: number, thick: number, a: number, b: number, m: T.Material, x = 0, y = 0, z = 0) {
  const o = put(p, new T.RingGeometry(r - thick / 2, r + thick / 2, 14, 1, a, b - a), m, x, y, z);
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
        // Rounded boxes carry no index; the rest do. Merging needs them alike.
        const geo: T.BufferGeometry = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        return geo.applyMatrix4(c.matrix);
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
      g.add(one);
    }
  }
}
