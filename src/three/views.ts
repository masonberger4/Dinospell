import * as T from 'three';
import { clamp01, ease, span } from './kit';
import { bip, MODELS, type Fx, type Mood, type Rig } from './models';
import { environment, mount, type View } from './stage';
export { webglOk } from './stage';

// The 3D scenes: Bip on his own (home, lessons, shop) and the battle arena.

export type Action = 'enter' | 'lunge' | 'hurt' | 'wobble' | 'cheer' | 'spin' | 'roar' | 'zap' | 'defeat';

const DUR: Record<Action, number> = {
  enter: 1.6,
  lunge: 0.75,
  hurt: 0.7,
  wobble: 0.9,
  cheer: 1.1,
  spin: 0.9,
  roar: 1.0,
  zap: 0.8,
  defeat: 3.2,
};

/** A model on stage: its idle motion plus one action at a time. */
export class Actor {
  private act: { name: Action; start: number; resolve: () => void } | null = null;
  private now = 0;
  gone = false;
  private scale: number;
  rig: Rig;
  private base: T.Vector3;
  private ry: number;
  /** +1 faces +x (Bip), -1 faces -x (opponents). */
  private dir: 1 | -1;
  constructor(rig: Rig, base: T.Vector3, ry: number, dir: 1 | -1) {
    this.rig = rig;
    this.base = base;
    this.ry = ry;
    this.dir = dir;
    this.scale = rig.root.scale.x;
  }

  play(name: Action): Promise<void> {
    this.act?.resolve();
    this.gone = false;
    return new Promise((resolve) => (this.act = { name, start: this.now, resolve }));
  }

  update(t: number) {
    this.now = t;
    const r = this.rig.root;
    const fx: Fx = { jaw: 0, walk: 0, arms: 0, head: 0 };
    r.position.copy(this.base);
    r.rotation.set(0, this.ry, 0);
    r.scale.setScalar(this.scale);
    for (const m of this.rig.flash) m.emissiveIntensity = 0;
    const d = this.dir;
    if (this.act) {
      const p = clamp01((t - this.act.start) / DUR[this.act.name]);
      const s = Math.sin(Math.PI * p);
      switch (this.act.name) {
        case 'enter':
          r.position.x -= d * 8 * (1 - ease(p));
          r.position.y += Math.abs(Math.sin(p * Math.PI * 6)) * 0.1 * (1 - p);
          fx.walk = p * 3;
          break;
        case 'lunge':
          r.position.x += d * s * 2.6;
          r.rotation.z = -d * 0.15 * s;
          fx.jaw = s;
          break;
        case 'hurt':
          r.position.x -= d * s * 0.6;
          r.rotation.z = d * 0.2 * s;
          this.glow(1 - p);
          break;
        case 'wobble':
          r.rotation.z = Math.sin(p * Math.PI * 5) * 0.25 * (1 - p);
          r.rotation.x = Math.sin(p * Math.PI * 4) * 0.1 * (1 - p);
          r.position.y += s * 0.2;
          break;
        case 'cheer':
          r.position.y += Math.abs(Math.sin(p * Math.PI * 2)) * 0.7;
          fx.arms = 1;
          fx.jaw = s * 0.6;
          break;
        case 'spin':
          r.rotation.y += Math.PI * 2 * ease(p);
          r.position.y += s * 0.6;
          r.position.x += d * s * 1.2;
          break;
        case 'roar':
          fx.jaw = Math.min(1, s * 1.6);
          fx.head = d * 0.3 * s;
          r.scale.setScalar(this.scale * (1 + 0.08 * s));
          break;
        case 'zap':
          fx.head = d * 0.15 * s;
          fx.jaw = s;
          r.rotation.z = d * 0.06 * s;
          break;
        case 'defeat': {
          // Sparks and a shake, a wave goodbye, then it rolls away.
          const shake = span(p, 0, 0.3);
          if (shake < 1) {
            r.position.x += Math.sin(t * 60) * 0.06;
            this.glow(0.6 * (1 - shake));
          }
          const wave = span(p, 0.3, 0.6);
          fx.head = Math.sin(wave * Math.PI * 4) * 0.25;
          fx.jaw = Math.sin(wave * Math.PI) * 0.5;
          const away = ease(span(p, 0.6, 1));
          r.rotation.y += d * away * 1.2;
          r.position.x -= d * away * 10;
          fx.walk = span(p, 0.6, 1) * 4;
          if (p >= 1) this.gone = true;
          break;
        }
      }
      if (p >= 1) {
        const done = this.act.resolve;
        this.act = null;
        done();
      }
    }
    r.visible = !this.gone;
    this.rig.idle(t, fx);
  }

  private glow(k: number) {
    for (const m of this.rig.flash) {
      m.emissive.set('#fff1c4');
      m.emissiveIntensity = 0.28 * k;
    }
  }

  /** A point on the model, in world space. */
  point(local: T.Vector3): T.Vector3 {
    return this.rig.root.localToWorld(local.clone());
  }
}

/** Lights, soft floor shadow and a shared setup for every scene. */
export function baseScene(): { scene: T.Scene; key: T.DirectionalLight; floor: T.Mesh } {
  const scene = new T.Scene();
  scene.environment = environment();
  scene.environmentIntensity = 0.8;
  scene.add(new T.HemisphereLight('#ffffff', '#6a6a6a', 1.2));
  const key = new T.DirectionalLight('#ffffff', 2.6);
  key.position.set(-5, 9, 6);
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new T.DirectionalLight('#bfd8ff', 1.4);
  rim.position.set(6, 5, -6);
  scene.add(rim);
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return { scene, key, floor };
}

/** A soft dark spot under a model, used when real shadows are off. */
let blobTex: T.Texture | null = null;
export function blob(size: number): T.Mesh {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobTex = new T.CanvasTexture(c);
  }
  const m = new T.Mesh(new T.PlaneGeometry(size, size * 0.6), new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

export function shadows(key: T.DirectionalLight, floor: T.Mesh, blobs: T.Mesh[], on: boolean) {
  key.castShadow = on;
  floor.visible = on;
  blobs.forEach((b) => (b.visible = !on));
}

export function disposeScene(scene: T.Scene) {
  scene.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

// ------------------------------------------------------------------ Bip alone
export interface BipHandle {
  setMood(m: Mood): void;
  play(a: Action): Promise<void>;
  unmount(): void;
}

export function showBip(el: HTMLElement, mood: Mood): BipHandle {
  const { scene, key, floor } = baseScene();
  const rig = bip();
  scene.add(rig.root);
  const b = blob(2.6);
  scene.add(b);
  const actor = new Actor(rig, new T.Vector3(0, 0, 0), Math.PI - 0.6, 1);
  rig.mood!(mood);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0.2, 2.3, 6.6);
  camera.lookAt(0, 1.5, 0);
  const view: View = {
    scene,
    camera,
    update: (t) => actor.update(t),
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, [b], on),
    dispose: () => disposeScene(scene),
  };
  const off = mount(el, view);
  return { setMood: (m) => rig.mood!(m), play: (a) => actor.play(a), unmount: off };
}

// ---------------------------------------------------------------- the arena
export type Kind = keyof typeof MODELS;
export type Move = 'zap' | 'spin' | 'roar' | 'team';

export interface ArenaHandle {
  setMood(m: Mood): void;
  intro(): Promise<void>;
  attack(move: Move): Promise<void>;
  /** The opponent bumps Bip. With the shield up, the bump bounces off. */
  bump(shield: boolean): Promise<void>;
  defeat(): Promise<void>;
  cheer(): Promise<void>;
  setShield(on: boolean): void;
  unmount(): void;
}

interface Effect {
  start: number;
  dur: number;
  obj: T.Object3D;
  step(p: number): void;
}

const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

function skyTexture(): T.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#7fc8f0');
  grad.addColorStop(0.55, '#cfeefa');
  grad.addColorStop(1, '#f3fff9');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function showArena(el: HTMLElement, kind: Kind, entered: boolean): ArenaHandle {
  const { scene, key, floor } = baseScene();
  scene.background = skyTexture();
  scene.fog = new T.Fog('#e6f7f8', 22, 60);
  // Ground, distant hills and a battle pad under each fighter.
  const ground = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshStandardMaterial({ color: '#a8d98f', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  scene.add(ground);
  const hillMat = new T.MeshStandardMaterial({ color: '#5f9f55', roughness: 1 });
  for (const [x, z, r] of [
    [-16, -30, 7],
    [-3, -34, 9],
    [12, -29, 6],
    [24, -36, 10],
    [-30, -35, 9],
  ]) {
    const h = new T.Mesh(new T.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    h.position.set(x, -0.5, z);
    h.scale.y = 0.45;
    scene.add(h);
  }
  const padMat = new T.MeshStandardMaterial({ color: '#d9cdb1', roughness: 0.9 });
  const rimMat = new T.MeshStandardMaterial({ color: '#8b9aa3', metalness: 0.6, roughness: 0.35 });
  const BIP_AT = new T.Vector3(-2.9, 0, 1.6);
  const OPP_AT = new T.Vector3(2.7, 0, -1.4);
  for (const [at, r] of [
    [BIP_AT, 1.9],
    [OPP_AT, 2.7],
  ] as const) {
    const pad = new T.Mesh(new T.CylinderGeometry(r, r, 0.1, 40), padMat);
    pad.position.set(at.x, 0.04, at.z);
    pad.receiveShadow = true;
    const ring = new T.Mesh(new T.TorusGeometry(r, 0.07, 8, 48), rimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(at.x, 0.1, at.z);
    scene.add(pad, ring);
  }
  floor.position.y = 0.1;

  const bipRig = bip();
  bipRig.root.scale.setScalar(0.9);
  const oppRig = MODELS[kind]();
  scene.add(bipRig.root, oppRig.root);
  const blobs = [blob(2.4), blob(4.6)];
  blobs[0].position.set(BIP_AT.x, 0.12, BIP_AT.z);
  blobs[1].position.set(OPP_AT.x, 0.12, OPP_AT.z);
  scene.add(...blobs);
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.45, 1);
  const O = new Actor(oppRig, OPP_AT, 0.55, -1);
  if (!entered) O.gone = true;

  // Bip's shield: a glowing bubble.
  const shield = new T.Mesh(
    new T.SphereGeometry(1.6, 24, 16),
    new T.MeshStandardMaterial({ color: '#7cffcb', emissive: '#2fffc0', emissiveIntensity: 0.5, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shield.position.set(BIP_AT.x, 1.2, BIP_AT.z);
  shield.visible = false;
  scene.add(shield);

  const camera = new T.PerspectiveCamera(36, 2, 0.1, 120);
  const look = new T.Vector3(0, 1.5, 0);

  let now = 0;
  const effects: Effect[] = [];
  const fx = (dur: number, obj: T.Object3D, step: (p: number) => void) => {
    scene.add(obj);
    effects.push({ start: now, dur, obj, step });
  };

  const glowMat = (color: string, opacity = 0.9) =>
    new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });

  /** A beam of light from a to b. */
  const beam = (a: T.Vector3, b: T.Vector3, color: string, width: number, dur: number) => {
    const len = a.distanceTo(b);
    const m = new T.Mesh(new T.CylinderGeometry(width, width, len, 12, 1, true), glowMat(color));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const core = new T.Mesh(new T.CylinderGeometry(width * 0.4, width * 0.4, len, 8, 1, true), glowMat('#ffffff'));
    m.add(core);
    fx(dur, m, (p) => {
      const k = Math.sin(Math.PI * Math.min(1, p * 1.4));
      m.scale.set(k + 0.05, 1, k + 0.05);
      (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - p * 0.6);
    });
  };

  /** A ring of energy that grows and fades, flying from a to b. */
  const ring = (a: T.Vector3, b: T.Vector3, color: string, dur: number) => {
    const m = new T.Mesh(new T.TorusGeometry(0.4, 0.08, 8, 32), glowMat(color));
    m.lookAt(b.clone().sub(a));
    fx(dur, m, (p) => {
      m.position.lerpVectors(a, b, ease(p));
      m.scale.setScalar(1 + p * 2.2);
      (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - p);
    });
  };

  /** Bits of light bursting out of a point. */
  const sparks = (at: T.Vector3, color: string, n = 18, speed = 4) => {
    const g = new T.Group();
    const mat = glowMat(color, 1);
    const geo = new T.BoxGeometry(0.12, 0.12, 0.12);
    const vel: T.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      g.add(new T.Mesh(geo, mat));
      vel.push(new T.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random())));
    }
    g.position.copy(at);
    fx(0.8, g, (p) => {
      const tt = p * 0.8;
      g.children.forEach((c, i) => {
        c.position.copy(vel[i]).multiplyScalar(tt).add(new T.Vector3(0, -4.9 * tt * tt, 0));
        c.rotation.set(tt * 9, tt * 7, 0);
        c.scale.setScalar(1 - p);
      });
      mat.opacity = 1 - p;
    });
  };

  /** A flat ring on the ground around a point: Tail Spin's whoosh. */
  const swirl = (at: T.Vector3, color: string) => {
    const m = new T.Mesh(new T.TorusGeometry(1.1, 0.06, 6, 40), glowMat(color, 0.8));
    m.rotation.x = Math.PI / 2;
    m.position.set(at.x, 0.8, at.z);
    fx(0.9, m, (p) => {
      m.scale.setScalar(1 + p);
      m.position.y = 0.8 + p * 0.6;
      (m.material as T.MeshBasicMaterial).opacity = 0.8 * (1 - p);
    });
  };

  const view: View = {
    scene,
    camera,
    update(t) {
      now = t;
      B.update(t);
      O.update(t);
      shield.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        const p = clamp01((t - e.start) / e.dur);
        e.step(p);
        if (p >= 1) {
          scene.remove(e.obj);
          e.obj.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.geometry.dispose();
              (o.material as T.Material).dispose();
            }
          });
          effects.splice(i, 1);
        }
      }
    },
    resize(w, h) {
      camera.aspect = w / h;
      // Keep both fighters in view on a narrow screen.
      const halfW = 6.6;
      const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const dist = Math.max(10, halfW / tanH);
      camera.position.set(0, 2.2 + dist * 0.2, dist);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, blobs, on),
    dispose() {
      disposeScene(scene);
      (scene.background as T.Texture).dispose();
    },
  };
  const off = mount(el, view);

  const oppChest = () => O.point(oppRig.chest);
  const bipMouth = () => B.point(bipRig.mouth);

  return {
    setMood: (m) => bipRig.mood!(m),
    async intro() {
      await O.play('enter');
    },
    async attack(move) {
      if (move === 'zap' || move === 'team') {
        const team = move === 'team';
        const p = B.play('zap');
        await wait(0.2);
        beam(bipMouth(), oppChest(), team ? '#ffd84d' : '#38e8ff', team ? 0.12 : 0.22, 0.55);
        await wait(0.3);
        sparks(oppChest(), team ? '#ffd84d' : '#9ff5ff', team ? 10 : 20);
        O.play('hurt');
        await p;
      } else if (move === 'spin') {
        const p = B.play('spin');
        swirl(BIP_AT, '#7cffcb');
        await wait(0.45);
        const tgt = oppChest();
        ring(bipMouth(), tgt, '#7cffcb', 0.4);
        await wait(0.35);
        sparks(tgt, '#b6ffe6', 20);
        O.play('hurt');
        await p;
      } else {
        const p = B.play('roar');
        const tgt = oppChest();
        for (let i = 0; i < 3; i++) {
          ring(bipMouth(), tgt, '#ffb000', 0.6);
          await wait(0.15);
        }
        await wait(0.3);
        sparks(tgt, '#ffd07a', 22);
        O.play('hurt');
        await p;
      }
      await wait(0.35);
    },
    async bump(shieldUp) {
      O.play('lunge');
      await wait(0.32);
      if (shieldUp) {
        sparks(new T.Vector3(BIP_AT.x + 1.2, 1.3, BIP_AT.z), '#7cffcb', 10, 2.5);
        await wait(0.45);
      } else {
        await B.play('wobble');
      }
    },
    async defeat() {
      sparks(oppChest(), '#ffe27a', 26, 5);
      await O.play('defeat');
    },
    async cheer() {
      await B.play('cheer');
    },
    setShield(on) {
      shield.visible = on;
    },
    unmount: off,
  };
}
