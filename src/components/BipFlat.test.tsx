// Intent: DINO-71's plan: the flat Bip draws paint fills, galaxy specks and hats, and bursts 8 trail shapes when he cheers.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PAINTS, type Worn } from '../outfits';
import { WornContext } from '../wornContext';
import { BipFlat } from './BipFlat';
import type { Mood } from '../three/models';

const draw = (worn: Worn, mood: Mood = 'happy', band = false) =>
  renderToStaticMarkup(
    <WornContext.Provider value={worn}>
      <BipFlat mood={mood} band={band} />
    </WornContext.Provider>,
  );

describe('flat Bip', () => {
  it('is plain teal with nothing worn', () => {
    const svg = draw({});
    expect(svg).toContain(PAINTS.teal.plate);
    expect(svg).not.toContain('trail-bit');
  });

  it('is filled with the worn paint', () => {
    const svg = draw({ paint: 'paint:orange' });
    expect(svg).toContain(PAINTS.orange.plate);
    expect(svg).not.toContain(PAINTS.teal.plate);
  });

  it('draws galaxy specks only for galaxy paint', () => {
    expect(draw({ paint: 'paint:galaxy' })).toContain('#ffe14d');
    expect(draw({ paint: 'paint:blue' })).not.toContain('#ffe14d');
  });

  it('draws a hat and gives the picture room for it', () => {
    const plain = draw({});
    const hatted = draw({ hat: 'hat:wizard' });
    expect(hatted).toContain('#5b3fc9');
    expect(plain).toContain('viewBox="0 0 260 240"');
    expect(hatted).not.toContain('viewBox="0 0 260 240"');
  });

  it('bursts 8 trail shapes when he cheers, and not when he is happy', () => {
    expect(draw({ trail: 'trail:hearts' }, 'cheer').match(/trail-bit/g)).toHaveLength(8);
    expect(draw({ trail: 'trail:hearts' }, 'happy')).not.toContain('trail-bit');
  });

  it('wears the worn headband only when the shop asks to show it', () => {
    expect(draw({ band: 'band:gold' }, 'happy', true)).toContain('#ffc23a');
    expect(draw({ band: 'band:gold' })).not.toContain('#ffc23a');
  });
});
