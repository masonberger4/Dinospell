import { useContext, useEffect, useRef, useState } from 'react';
import { WornContext } from '../wornContext';
import type { Mood } from '../three/models';
import type { BipHandle } from '../three/views';
import { BipFlat } from './BipFlat';

export type { Mood };

/** The 3D code loads on its own, after the first screen is up. */
export const load3d = () => import('../three/views');

/** Bip in 3D. Falls back to the flat drawing where the device has no WebGL. */
/** With `fill`, CSS sizes Bip (the 3D stage follows its box); otherwise `size` is its width in px. */
export function Bip({ mood = 'happy', size = 220, fill = false, band = false }: { mood?: Mood; size?: number; fill?: boolean; band?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const handle = useRef<BipHandle | null>(null);
  const moodNow = useRef(mood);
  const [flat, setFlat] = useState(false);
  const worn = useContext(WornContext);
  const wornNow = JSON.stringify(worn);

  useEffect(() => {
    let live = true;
    load3d()
      .then((v) => {
        if (!live || !el.current) return;
        if (!v.webglOk()) return setFlat(true);
        handle.current = v.showBip(el.current, moodNow.current, JSON.parse(wornNow), band);
      })
      .catch(() => live && setFlat(true));
    return () => {
      live = false;
      handle.current?.unmount();
      handle.current = null;
    };
  // Wearing something new builds a new Bip and lets the old one go.
  }, [wornNow, band]);

  useEffect(() => {
    moodNow.current = mood;
    handle.current?.setMood(mood);
  }, [mood]);

  if (flat) return <BipFlat mood={mood} size={size} fill={fill} band={band} />;
  return <div ref={el} className={fill ? 'bip3d bip-fill' : 'bip3d'}
      style={fill ? undefined : { width: size, height: (size * 240) / 260 }} role="img" aria-label="Bip the robot dinosaur" />;
}
