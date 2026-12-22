import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The test page for letters in a 3D scene (preview/letters/index.html): Bip, a bench, and
// answer letters you can tap, drawn as 3D eggs, crates, sand blocks or stones. Not part of the game.
//   look at it:   npx vite -c preview/letters/vite.config.ts
//   build it:     npx vite build -c preview/letters/vite.config.ts
//   measure it:   npm run check:letters
// Add to the address: ?shape=egg|crate|block|stone  &place=meadow|beach|snow|canyon|cave
//   &round=0..3  &flat (no 3D: the backup)  &paint (draw the letters in the 3D picture at rest too)
export default defineConfig({
  root: 'preview/letters',
  base: './',
  plugins: [react()],
  build: { outDir: '../../dist-preview/letters', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  define: { __AUDIO_VERSIONS__: JSON.stringify({ sounds: {}, voice: {}, words: {} }) },
})
