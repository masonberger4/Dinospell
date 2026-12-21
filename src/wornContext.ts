import { createContext } from 'react';
import type { Worn } from './outfits';

/** What Bip wears now. Wherever Bip is drawn, in 3D or flat, he reads it from here. */
export const WornContext = createContext<Worn>({});
