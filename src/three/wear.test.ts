// Intent: DINO-71's plan: every hat builds with Bip's antenna bulb above the hat, at most three materials per hat.
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { PAINTS } from '../outfits';
import { bip } from './models';
import { HATS } from './wear';

describe.each(HATS)('%s hat', (id) => {
  const rig = bip({ hat: `hat:${id}` });
  rig.root.updateMatrixWorld(true);
  const hat = rig.parts!.head.children.find((c) => c.name.startsWith('hat:'))!;
  const top = new T.Box3().setFromObject(hat).max.y;

  it("is on Bip's head, above its top", () => {
    expect(hat).toBeDefined();
    expect(top).toBeGreaterThan(rig.parts!.head.getWorldPosition(new T.Vector3()).y + 0.4);
  });

  it('has the antenna bulb above its highest point', () => {
    const bulb = rig.parts!.antenna.localToWorld(new T.Vector3(0, 0.5, 0)).y;
    expect(bulb).toBeGreaterThan(top);
  });

  it('uses at most three materials', () => {
    const mats = new Set<T.Material>();
    hat.traverse((o) => o instanceof T.Mesh && mats.add(o.material as T.Material));
    expect(mats.size).toBeLessThanOrEqual(3);
  });
});

describe('paint', () => {
  it('colors the body with the worn paint', () => {
    const rig = bip({ paint: 'paint:orange' });
    expect(rig.flash.map((m) => m.color.getHexString())).toContain(PAINTS.orange.plate.slice(1));
  });
});
